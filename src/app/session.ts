/**
 * Customer login for the poster editor.
 *
 * The editor keeps working with local documents when nobody is signed in.
 * A signed-in session is the same customer account as 800claw-admin-api:
 * `customer-auth-login` returns an access token (about 2 hours) and a rotating
 * refresh token (about 30 days). Refresh is single-flight in this tab, and
 * takes a Web Lock when the browser has one so two tabs do not rotate the
 * same refresh token at once. A rejected refresh drops back to local mode.
 */

export const DEFAULT_API_BASE = 'https://adminapi.ai.koooyooo.com/functions/v1'

export const SESSION_STORAGE_KEY = 'banner.session.v1'

/** Refresh this long before the access token actually expires. */
const ACCESS_SKEW_MS = 60_000

const DEFAULT_ACCESS_TTL_SEC = 7200

const REFRESH_LOCK = 'banner-session-refresh'

export const LOGIN_MESSAGES = {
  INVALID_PAYLOAD: '请填写手机号和密码',
  UNAUTHORIZED: '手机号或密码错误',
  ACCOUNT_LOCKED: '账号已锁定，稍后再试',
  RATE_LIMITED: '请求过于频繁',
  NETWORK: '网络异常，请稍后再试',
  UNKNOWN: '登录失败，请稍后再试',
} as const

export type LoginCode = keyof typeof LOGIN_MESSAGES

export class LoginError extends Error {
  readonly code: LoginCode

  constructor(code: LoginCode, message: string = LOGIN_MESSAGES[code]) {
    super(message)
    this.name = 'LoginError'
    this.code = code
  }
}

export type CustomerProfile = {
  id: string
  phone: string
  name: string
}

export type SessionRecord = {
  accessToken: string
  refreshToken: string
  /** Epoch milliseconds when the access token expires. */
  accessExpiresAt: number
  /** Epoch milliseconds when the refresh token expires. 0 when the server omitted it. */
  refreshExpiresAt: number
  customer: CustomerProfile
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export type SessionDeps = {
  baseUrl?: string
  storage: StorageLike
  fetch?: typeof fetch
  now?: () => number
  locks?: LockManager | null
}

type Listener = (session: SessionRecord | null) => void

export type BannerSession = {
  read: () => SessionRecord | null
  login: (phone: string, password: string) => Promise<SessionRecord>
  logout: () => Promise<void>
  /** A usable access token, refreshing first when it is inside the skew window. */
  accessToken: () => Promise<string | null>
  /** Renew an expired access token. Null means stay on local storage for this attempt. */
  refresh: () => Promise<SessionRecord | null>
  clear: () => void
  subscribe: (listener: Listener) => () => void
}

export function accountLabel(customer: CustomerProfile): string {
  const digits = customer.phone.replace(/\D/g, '')
  if (digits.length >= 7) return `${digits.slice(0, 3)}****${digits.slice(-4)}`
  const name = customer.name.trim()
  return name || '已登录'
}

export function messageForLoginFailure(status: number, code: string): LoginError {
  if (code === 'INVALID_PAYLOAD' || status === 400) return new LoginError('INVALID_PAYLOAD')
  if (code === 'UNAUTHORIZED' || status === 401) return new LoginError('UNAUTHORIZED')
  if (code === 'ACCOUNT_LOCKED' || status === 423) return new LoginError('ACCOUNT_LOCKED')
  if (code === 'RATE_LIMITED' || status === 429) return new LoginError('RATE_LIMITED')
  return new LoginError('UNKNOWN')
}

export function createSession(deps: SessionDeps): BannerSession {
  const baseUrl = (deps.baseUrl?.trim() || DEFAULT_API_BASE).replace(/\/+$/, '')
  const storage = deps.storage
  const fetchImpl = deps.fetch ?? globalThis.fetch.bind(globalThis)
  const now = deps.now ?? Date.now
  const locks = deps.locks ?? null
  const listeners = new Set<Listener>()
  let refreshing: Promise<SessionRecord | null> | null = null

  function endpoint(name: string): string {
    return `${baseUrl}/${name}`
  }

  function emit(session: SessionRecord | null): void {
    for (const listener of listeners) listener(session)
  }

  function read(): SessionRecord | null {
    const raw = storage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = parseStored(raw)
    if (!parsed) {
      storage.removeItem(SESSION_STORAGE_KEY)
      return null
    }
    return parsed
  }

  function write(session: SessionRecord): void {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
    emit(session)
  }

  function clear(): void {
    if (!storage.getItem(SESSION_STORAGE_KEY)) return
    storage.removeItem(SESSION_STORAGE_KEY)
    emit(null)
  }

  async function refreshOnce(): Promise<SessionRecord | null> {
    const run = async (): Promise<SessionRecord | null> => {
      const current = read()
      if (!current) return null
      if (current.refreshExpiresAt > 0 && current.refreshExpiresAt <= now()) {
        clear()
        return null
      }
      if (!accessNeedsRefresh(current, now())) return current

      const used = current.refreshToken
      let response: Response
      try {
        response = await fetchImpl(endpoint('customer-auth-refresh'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ refresh_token: used }),
        })
      } catch {
        // A network miss is not a logout. The next call can try again.
        return null
      }

      if (response.status === 401 || response.status === 403) {
        const latest = read()
        // Another tab already rotated the refresh token. Keep its session.
        if (latest && latest.refreshToken !== used) {
          return accessNeedsRefresh(latest, now()) ? null : latest
        }
        clear()
        return null
      }
      if (!response.ok) return null

      const json: unknown = await response.json().catch(() => null)
      const next = parseIssued(json, current.customer, now())
      if (!next) return null
      write(next)
      return next
    }

    if (locks) return locks.request(REFRESH_LOCK, run)
    return run()
  }

  function refresh(): Promise<SessionRecord | null> {
    if (refreshing) return refreshing
    refreshing = refreshOnce().finally(() => {
      refreshing = null
    })
    return refreshing
  }

  async function accessToken(): Promise<string | null> {
    const current = read()
    if (!current) return null
    if (!accessNeedsRefresh(current, now())) return current.accessToken
    const next = await refresh()
    return next?.accessToken ?? null
  }

  async function login(phone: string, password: string): Promise<SessionRecord> {
    const trimmedPhone = phone.trim()
    if (!trimmedPhone || password === '') throw new LoginError('INVALID_PAYLOAD')

    let response: Response
    try {
      response = await fetchImpl(endpoint('customer-auth-login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ phone: trimmedPhone, password }),
      })
    } catch {
      throw new LoginError('NETWORK')
    }

    const json: unknown = await response.json().catch(() => null)
    if (!response.ok || !isRecord(json) || json.success !== true) {
      const code = isRecord(json) && typeof json.code === 'string' ? json.code : ''
      throw messageForLoginFailure(response.status, code)
    }

    const customer = parseCustomer(json.customer, trimmedPhone)
    const session = parseIssued(json, customer, now())
    if (!session) throw new LoginError('UNKNOWN')
    write(session)
    return session
  }

  async function logout(): Promise<void> {
    const token = await accessToken()
    clear()
    if (!token) return
    try {
      await fetchImpl(endpoint('customer-auth-logout'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
    } catch {
      // Local session is already gone. A failed revoke only shortens server-side expiry.
    }
  }

  return {
    read,
    login,
    logout,
    accessToken,
    refresh,
    clear,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

let browser: BannerSession | null = null

/** The page's session. Created on first use so tests can build their own client. */
export function browserSession(): BannerSession {
  if (!browser) {
    const fromEnv = import.meta.env.VITE_ADMIN_API_BASE
    browser = createSession({
      baseUrl: typeof fromEnv === 'string' ? fromEnv : undefined,
      storage: localStorage,
      locks: typeof navigator !== 'undefined' ? navigator.locks : null,
    })
  }
  return browser
}

export function accessNeedsRefresh(session: SessionRecord, nowMs: number): boolean {
  return session.accessExpiresAt <= nowMs + ACCESS_SKEW_MS
}

function parseStored(raw: string): SessionRecord | null {
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(json)) return null
  const accessToken = stringField(json, 'accessToken')
  const refreshToken = stringField(json, 'refreshToken')
  const accessExpiresAt = numberField(json, 'accessExpiresAt')
  const refreshExpiresAt = numberField(json, 'refreshExpiresAt')
  const customer = isRecord(json.customer) ? parseCustomer(json.customer, '') : null
  if (!accessToken || !refreshToken || accessExpiresAt === null || !customer) return null
  return {
    accessToken,
    refreshToken,
    accessExpiresAt,
    refreshExpiresAt: refreshExpiresAt ?? 0,
    customer,
  }
}

function parseIssued(
  json: unknown,
  customer: CustomerProfile | null,
  nowMs: number,
): SessionRecord | null {
  if (!isRecord(json) || !isRecord(json.session) || !customer) return null
  const accessToken = stringField(json.session, 'access_token')
  const refreshToken = stringField(json.session, 'refresh_token')
  if (!accessToken || !refreshToken) return null
  const expiresIn = numberField(json.session, 'expires_in')
  const ttlSec = expiresIn && expiresIn > 0 ? expiresIn : DEFAULT_ACCESS_TTL_SEC
  const refreshAtRaw = stringField(json.session, 'refresh_expires_at')
  const refreshExpiresAt = refreshAtRaw ? Date.parse(refreshAtRaw) : 0
  return {
    accessToken,
    refreshToken,
    accessExpiresAt: nowMs + ttlSec * 1000,
    refreshExpiresAt: Number.isFinite(refreshExpiresAt) ? refreshExpiresAt : 0,
    customer,
  }
}

function parseCustomer(value: unknown, fallbackPhone: string): CustomerProfile | null {
  const phone = isRecord(value) ? stringField(value, 'phone') || fallbackPhone : fallbackPhone
  if (!phone.trim()) return null
  return {
    id: isRecord(value) ? stringField(value, 'id') : '',
    phone: phone.trim(),
    name: isRecord(value) ? stringField(value, 'name') : '',
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function stringField(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  return typeof value === 'string' ? value : ''
}

function numberField(record: Record<string, unknown>, key: string): number | null {
  const value = record[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}
