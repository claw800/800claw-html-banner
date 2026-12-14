import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LOGIN_MESSAGES,
  SESSION_STORAGE_KEY,
  LoginError,
  accountLabel,
  createSession,
  type SessionRecord,
} from './session'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
  }
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function issued(access: string, refresh: string, expiresIn = 7200) {
  return {
    success: true,
    session: {
      access_token: access,
      refresh_token: refresh,
      expires_in: expiresIn,
      refresh_expires_at: '2027-01-11T00:00:00.000Z',
      token_type: 'bearer',
    },
    customer: { id: 'cust-1', phone: '13800138000', name: '养虾匠' },
  }
}

const NOW = Date.parse('2026-12-12T00:00:00.000Z')

describe('account label', () => {
  it('masks an 11-digit phone', () => {
    expect(accountLabel({ id: '1', phone: '13800138000', name: '养虾匠' })).toBe('138****8000')
  })
})

describe('customer session', () => {
  let storage: ReturnType<typeof memoryStorage>
  let calls: { url: string; body: string; auth: string }[]

  beforeEach(() => {
    storage = memoryStorage()
    calls = []
  })

  function client(fetchImpl: typeof fetch) {
    return createSession({ storage, fetch: fetchImpl, now: () => NOW, locks: null })
  }

  it('stores both tokens after login', async () => {
    const session = client(async (input, init) => {
      calls.push({
        url: String(input),
        body: String(init?.body ?? ''),
        auth: '',
      })
      return jsonResponse(200, issued('access-1', 'refresh-1'))
    })

    const saved = await session.login(' 13800138000 ', 'secret')
    expect(saved.accessToken).toBe('access-1')
    expect(saved.refreshToken).toBe('refresh-1')
    expect(saved.customer.name).toBe('养虾匠')
    expect(saved.accessExpiresAt).toBe(NOW + 7200 * 1000)
    expect(calls[0]?.url).toBe(
      'https://adminapi.ai.koooyooo.com/functions/v1/customer-auth-login',
    )
    expect(JSON.parse(calls[0]?.body ?? '{}')).toEqual({
      phone: '13800138000',
      password: 'secret',
    })
    expect(session.read()?.refreshToken).toBe('refresh-1')
  })

  it('rejects an empty form before calling the server', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
    const session = client(fetchImpl)
    await expect(session.login('', '')).rejects.toMatchObject({
      code: 'INVALID_PAYLOAD',
      message: LOGIN_MESSAGES.INVALID_PAYLOAD,
    })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it.each([
    [400, 'INVALID_PAYLOAD', LOGIN_MESSAGES.INVALID_PAYLOAD],
    [401, 'UNAUTHORIZED', LOGIN_MESSAGES.UNAUTHORIZED],
    [423, 'ACCOUNT_LOCKED', LOGIN_MESSAGES.ACCOUNT_LOCKED],
    [429, 'RATE_LIMITED', LOGIN_MESSAGES.RATE_LIMITED],
  ] as const)('maps %s %s to its own message', async (status, code, message) => {
    const session = client(async () =>
      jsonResponse(status, { success: false, error: 'x', code }),
    )
    await expect(session.login('13800138000', 'secret')).rejects.toEqual(
      expect.objectContaining({ name: 'LoginError', code, message }),
    )
  })

  it('returns the stored access token while it is still fresh', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
    const session = client(fetchImpl)
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stored('access-1', 'refresh-1', NOW + 3_600_000)))
    await expect(session.accessToken()).resolves.toBe('access-1')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('coalesces concurrent refreshes into one request', async () => {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stored('old-access', 'refresh-1', NOW)))
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let hits = 0
    const session = client(async () => {
      hits += 1
      await gate
      return jsonResponse(200, issued('access-2', 'refresh-2'))
    })

    const first = session.refresh()
    const second = session.refresh()
    release()
    const [a, b] = await Promise.all([first, second])
    expect(hits).toBe(1)
    expect(a?.accessToken).toBe('access-2')
    expect(b?.refreshToken).toBe('refresh-2')
  })

  it('drops to local mode when refresh is rejected', async () => {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stored('old-access', 'refresh-1', NOW)))
    const session = client(async () =>
      jsonResponse(401, { success: false, code: 'UNAUTHORIZED' }),
    )
    await expect(session.refresh()).resolves.toBeNull()
    expect(session.read()).toBeNull()
  })

  it('keeps a session another tab already rotated', async () => {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stored('old-access', 'refresh-1', NOW)))
    const fresh = stored('access-2', 'refresh-2', NOW + 7200 * 1000)
    const session = client(async () => {
      storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(fresh))
      return jsonResponse(401, { success: false, code: 'UNAUTHORIZED' })
    })
    const next = await session.refresh()
    expect(next?.refreshToken).toBe('refresh-2')
    expect(session.read()?.accessToken).toBe('access-2')
  })

  it('keeps the stored session when refresh cannot reach the server', async () => {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stored('old-access', 'refresh-1', NOW)))
    const session = client(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(session.accessToken()).resolves.toBeNull()
    expect(session.read()?.refreshToken).toBe('refresh-1')
  })

  it('revokes the access token on logout and then forgets it', async () => {
    storage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify(stored('access-1', 'refresh-1', NOW + 3_600_000)),
    )
    const session = client(async (input, init) => {
      calls.push({
        url: String(input),
        body: '',
        auth: String((init?.headers as Record<string, string> | undefined)?.Authorization ?? ''),
      })
      return jsonResponse(200, { success: true, ok: true })
    })
    await session.logout()
    expect(session.read()).toBeNull()
    expect(calls[0]?.url).toContain('customer-auth-logout')
    expect(calls[0]?.auth).toBe('Bearer access-1')
  })

  it('throws LoginError for a network failure on login', async () => {
    const session = client(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(session.login('13800138000', 'secret')).rejects.toBeInstanceOf(LoginError)
  })
})

function stored(access: string, refresh: string, accessExpiresAt: number): SessionRecord {
  return {
    accessToken: access,
    refreshToken: refresh,
    accessExpiresAt,
    refreshExpiresAt: Date.parse('2027-01-11T00:00:00.000Z'),
    customer: { id: 'cust-1', phone: '13800138000', name: '养虾匠' },
  }
}
