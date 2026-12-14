import { cloneCopy } from './sample'
import { frameOf, mergeEdgeFrame } from './state'
import type { AppState, EdgeFrame } from './state'
import { LAYOUTS, findLayout, unavailableReason } from '../poster/registry'
import type { BrandAsset, CopyModel } from '../poster/types'
import { classify } from '../ratios/classify'
import { RATIO_PRESETS, findPreset } from '../ratios/presets'
import { THEMES } from '../themes'

/** How many model calls one user message may spend, including tool follow-ups. */
export const MAX_COPILOT_STEPS = 4

const TOOL_NAME = 'update_poster'

const COPY_LIMITS = {
  eyebrow: 40,
  title: 80,
  subtitle: 120,
  body: 500,
  cta: 24,
  footer: 80,
  date: 40,
} as const

const COPY_LABELS: Record<keyof typeof COPY_LIMITS, string> = {
  eyebrow: '眉题',
  title: '标题',
  subtitle: '副标题',
  body: '正文',
  cta: '按钮',
  footer: '页脚',
  date: '日期',
}

export const POSTER_TOOLS = [
  {
    type: 'function',
    function: {
      name: TOOL_NAME,
      description:
        'Change the open poster. Omit any field you are not changing. Unknown layout, theme, or canvas ids are rejected.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          copy: {
            type: 'object',
            additionalProperties: false,
            properties: {
              eyebrow: { type: 'string' },
              title: { type: 'string' },
              subtitle: { type: 'string' },
              body: { type: 'string' },
              bullets: { type: 'array', items: { type: 'string' } },
              data: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    value: { type: 'string' },
                    label: { type: 'string' },
                  },
                  required: ['value', 'label'],
                },
              },
              cta: { type: 'string' },
              footer: { type: 'string' },
              price: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  currency: { type: 'string' },
                  value: { type: 'string' },
                  unit: { type: 'string' },
                  was: { type: 'string' },
                },
              },
              date: { type: 'string' },
            },
          },
          layoutId: { type: 'string' },
          themeId: { type: 'string' },
          ratioId: { type: 'string' },
          edgeFrame: {
            type: 'object',
            additionalProperties: false,
            properties: {
              enabled: { type: 'boolean' },
              inset: { type: 'number' },
              thickness: { type: 'number' },
              radius: { type: 'number' },
              color: { type: 'string' },
            },
          },
        },
      },
    },
  },
] as const

export type ApplyResult =
  | { ok: true; patch: Partial<AppState>; note: string }
  | { ok: false; error: string }

export type PosterSnapshot = {
  ratioId: string
  customSize: { w: number; h: number } | null
  layoutId: string
  themeId: string
  brandTheme: boolean
  copy: CopyModel
  colorOverrides: AppState['colorOverrides']
  presetId: string | null
  edgeFrame: EdgeFrame
}

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_call_id?: string
  tool_calls?: {
    id: string
    type: 'function'
    function: { name: string; arguments: string }
  }[]
}

export type ToolCall = { id: string; name: string; arguments: string }

type StreamAcc = {
  content: string
  calls: Map<number, { id: string; name: string; arguments: string }>
}

/** Poster fields a turn is allowed to put back. Editor chrome is not included. */
export function capturePoster(state: AppState): PosterSnapshot {
  return {
    ratioId: state.ratioId,
    customSize: state.customSize ? { ...state.customSize } : null,
    layoutId: state.layoutId,
    themeId: state.themeId,
    brandTheme: state.brandTheme,
    copy: cloneCopy(state.copy),
    colorOverrides: { ...state.colorOverrides },
    presetId: state.presetId,
    edgeFrame: { ...state.edgeFrame },
  }
}

export function restorePosterPatch(snap: PosterSnapshot): Partial<AppState> {
  return {
    ratioId: snap.ratioId,
    customSize: snap.customSize ? { ...snap.customSize } : null,
    layoutId: snap.layoutId,
    themeId: snap.themeId,
    brandTheme: snap.brandTheme,
    copy: cloneCopy(snap.copy),
    colorOverrides: { ...snap.colorOverrides },
    presetId: snap.presetId,
    edgeFrame: { ...snap.edgeFrame },
  }
}

export function summarizePoster(state: AppState, assets: BrandAsset[]): string {
  const frame = frameOf(state)
  const layout = findLayout(state.layoutId)
  const theme = THEMES.find((item) => item.id === state.themeId)
  const themeLabel = state.themeId === 'brand' ? '品牌' : (theme?.label['zh-CN'] ?? state.themeId)
  const preset = findPreset(state.ratioId)
  const edge = state.edgeFrame
  const edgeText = edge.enabled
    ? `开 边距${edge.inset} 粗细${edge.thickness} 圆角${edge.radius} ${edge.color}`
    : '关'
  const names = new Map(assets.map((asset) => [asset.id, asset.name]))
  const slots = layout.images.map((img) => {
    const id = state.assets[img.slot]
    const name = id ? (names.get(id) ?? '已丢失') : '未放置'
    return `${img.slot} ${img.label}：${name}`
  })
  return [
    `画幅 ${state.ratioId} ${preset?.label ?? ''} ${frame.w}x${frame.h} ${frame.ratioClass}`,
    `版式 ${layout.id} ${layout.label}`,
    `主题 ${state.themeId} ${themeLabel}`,
    `描边 ${edgeText}`,
    `文案 ${JSON.stringify(state.copy)}`,
    slots.length ? `图片 ${slots.join('；')}` : '图片 无',
  ].join('\n')
}

export function systemPrompt(state: AppState, assets: BrandAsset[], brandAvailable: boolean): string {
  const themes = THEMES.map((theme) => `${theme.id} ${theme.label['zh-CN']}`)
  if (brandAvailable) themes.push('brand 品牌')
  return [
    '你是海报编辑助手。用户正在编辑一张海报。你只能通过 update_poster 修改文案、版式、主题、画幅和描边。',
    '不要编写 HTML 或 CSS。不要声称已经上传或生成图片。图片需要用户自己上传。',
    '一次调用里可以同时改多个字段。省略不改的字段。版式必须适用于目标画幅。',
    '改完用一句中文说明你改了什么。',
    '',
    '当前海报：',
    summarizePoster(state, assets),
    '',
    '版式（id 名称 适用画幅 用途）：',
    LAYOUTS.map((layout) => `${layout.id} ${layout.label} ${layout.classes.join('/')} ${layout.useFor}`).join(
      '\n',
    ),
    '',
    '主题：',
    themes.join('\n'),
    '',
    '画幅：',
    RATIO_PRESETS.map((preset) => `${preset.id} ${preset.label} ${preset.w}x${preset.h}`).join('\n'),
  ].join('\n')
}

export function applyPosterTool(
  state: AppState,
  name: string,
  rawArgs: string,
  options: { brandAvailable: boolean },
): ApplyResult {
  if (name !== TOOL_NAME) return { ok: false, error: '只能通过 update_poster 修改海报' }
  let parsed: unknown
  try {
    parsed = rawArgs.trim() ? JSON.parse(rawArgs) : {}
  } catch {
    return { ok: false, error: '参数不是 JSON' }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '参数不是 JSON' }
  }
  const args = parsed as Record<string, unknown>
  const patch: Partial<AppState> = {}
  const notes: string[] = []

  let ratioClass = frameOf(state).ratioClass
  if ('ratioId' in args && args.ratioId !== undefined) {
    if (typeof args.ratioId !== 'string') return { ok: false, error: '未知画幅。请使用系统说明里的画幅 id。' }
    const preset = findPreset(args.ratioId)
    if (!preset) return { ok: false, error: '未知画幅。请使用系统说明里的画幅 id。' }
    ratioClass = classify(preset.w, preset.h)
    patch.ratioId = preset.id
    patch.customSize = null
    notes.push(`画幅 ${preset.label}`)
  }

  let layoutId = state.layoutId
  if ('layoutId' in args && args.layoutId !== undefined) {
    if (typeof args.layoutId !== 'string') {
      return { ok: false, error: `未知版式。可用版式：${LAYOUTS.map((layout) => layout.id).join('、')}` }
    }
    const layout = LAYOUTS.find((item) => item.id === args.layoutId)
    if (!layout) {
      return { ok: false, error: `未知版式。可用版式：${LAYOUTS.map((item) => item.id).join('、')}` }
    }
    layoutId = layout.id
    patch.layoutId = layout.id
    notes.push(`版式 ${layout.label}`)
  }

  if (patch.layoutId !== undefined || patch.ratioId !== undefined) {
    const layout = LAYOUTS.find((item) => item.id === layoutId) ?? findLayout(layoutId)
    if (unavailableReason(layout, ratioClass)) {
      const allowed = LAYOUTS.filter((item) => item.classes.includes(ratioClass))
        .map((item) => `${item.id}（${item.label}）`)
        .join('、')
      return { ok: false, error: `版式 ${layout.id} 不适用于该画幅。可用版式：${allowed}` }
    }
  }

  if ('themeId' in args && args.themeId !== undefined) {
    if (typeof args.themeId !== 'string') return { ok: false, error: `未知主题。可用主题：${themeChoices(options.brandAvailable)}` }
    const known =
      THEMES.some((theme) => theme.id === args.themeId) ||
      (args.themeId === 'brand' && options.brandAvailable)
    if (!known) return { ok: false, error: `未知主题。可用主题：${themeChoices(options.brandAvailable)}` }
    patch.themeId = args.themeId
    patch.brandTheme = args.themeId === 'brand'
    if (args.themeId !== state.themeId) patch.colorOverrides = {}
    const label = args.themeId === 'brand' ? '品牌' : (THEMES.find((theme) => theme.id === args.themeId)?.label['zh-CN'] ?? args.themeId)
    notes.push(`主题 ${label}`)
  }

  if ('edgeFrame' in args && args.edgeFrame !== undefined) {
    const edge = readEdge(state.edgeFrame, args.edgeFrame)
    if ('error' in edge) return { ok: false, error: edge.error }
    patch.edgeFrame = edge.frame
    notes.push(
      edge.frame.enabled
        ? `描边 开 边距${edge.frame.inset} 粗细${edge.frame.thickness} 圆角${edge.frame.radius} ${edge.frame.color}`
        : '描边 关',
    )
  }

  if ('copy' in args && args.copy !== undefined) {
    const copy = readCopy(state.copy, args.copy)
    if ('error' in copy) return { ok: false, error: copy.error }
    if (copy.notes.length) {
      patch.copy = copy.copy
      notes.push(copy.notes.join('、'))
    }
  }

  if (!notes.length) return { ok: false, error: '没有可应用的修改' }
  return { ok: true, patch, note: `已更新：${notes.join('、')}` }
}

function themeChoices(brandAvailable: boolean): string {
  const ids = THEMES.map((theme) => theme.id)
  if (brandAvailable) ids.push('brand')
  return ids.join('、')
}

function readEdge(current: EdgeFrame, raw: unknown): { frame: EdgeFrame } | { error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: '描边参数不正确' }
  const src = raw as Record<string, unknown>
  const next: EdgeFrame = { ...current }
  if ('enabled' in src) {
    if (typeof src.enabled !== 'boolean') return { error: '描边开关需要是布尔值' }
    next.enabled = src.enabled
  }
  if ('color' in src) {
    if (typeof src.color !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(src.color.trim())) {
      return { error: '描边颜色需要 #RRGGBB' }
    }
    next.color = src.color.trim().toUpperCase()
  }
  for (const key of ['inset', 'thickness', 'radius'] as const) {
    if (!(key in src) || src[key] === undefined) continue
    const value = typeof src[key] === 'number' ? src[key] : Number(src[key])
    if (!Number.isFinite(value)) return { error: '描边尺寸不正确' }
    next[key] = value
  }
  return { frame: mergeEdgeFrame(next) }
}

function readCopy(
  current: CopyModel,
  raw: unknown,
): { copy: CopyModel; notes: string[] } | { error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: '文案参数不正确' }
  const src = raw as Record<string, unknown>
  const copy = cloneCopy(current)
  const notes: string[] = []
  for (const key of Object.keys(COPY_LIMITS) as (keyof typeof COPY_LIMITS)[]) {
    if (!(key in src) || src[key] === undefined) continue
    const text = readText(src[key], COPY_LIMITS[key], COPY_LABELS[key])
    if (typeof text !== 'string') return text
    copy[key] = text
    notes.push(COPY_LABELS[key])
  }
  if ('bullets' in src && src.bullets !== undefined) {
    if (!Array.isArray(src.bullets) || src.bullets.length > 8) return { error: '要点最多 8 条' }
    const bullets: string[] = []
    for (const item of src.bullets) {
      const text = readText(item, 80, '要点')
      if (typeof text !== 'string') return text
      bullets.push(text)
    }
    copy.bullets = bullets
    notes.push('要点')
  }
  if ('data' in src && src.data !== undefined) {
    if (!Array.isArray(src.data) || src.data.length > 6) return { error: '数据最多 6 项' }
    const data: { value: string; label: string }[] = []
    for (const item of src.data) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return { error: '数据项需要数值和名称' }
      const row = item as Record<string, unknown>
      const value = readText(row.value, 24, '数据')
      const label = readText(row.label, 24, '数据')
      if (typeof value !== 'string') return value
      if (typeof label !== 'string') return label
      data.push({ value, label })
    }
    copy.data = data
    notes.push('数据')
  }
  if ('price' in src && src.price !== undefined) {
    if (!src.price || typeof src.price !== 'object' || Array.isArray(src.price)) {
      return { error: '价格参数不正确' }
    }
    const price = { ...copy.price }
    const row = src.price as Record<string, unknown>
    for (const key of ['currency', 'value', 'unit', 'was'] as const) {
      if (!(key in row) || row[key] === undefined) continue
      const text = readText(row[key], 16, '价格')
      if (typeof text !== 'string') return text
      price[key] = text
    }
    copy.price = price
    notes.push('价格')
  }
  return { copy, notes }
}

function readText(raw: unknown, max: number, label: string): string | { error: string } {
  if (typeof raw !== 'string') return { error: `${label}需要是文字` }
  const text = raw.trim()
  if ([...text].length > max) return { error: `${label}请控制在 ${max} 字以内` }
  return text
}

export function createStreamAcc(): StreamAcc {
  return { content: '', calls: new Map() }
}

/** Fold one streamed chat-completions payload into the text and tool calls. */
export function foldChatDelta(acc: StreamAcc, payload: unknown): void {
  if (!payload || typeof payload !== 'object') return
  const choice = firstChoice(payload)
  if (!choice) return
  const delta = choice.delta ?? choice.message
  if (!delta || typeof delta !== 'object') return
  const content = (delta as { content?: unknown }).content
  if (typeof content === 'string') acc.content += content
  const calls = (delta as { tool_calls?: unknown }).tool_calls
  if (!Array.isArray(calls)) return
  calls.forEach((call, fallback) => absorbToolCall(acc, call, fallback))
}

function firstChoice(payload: object): { delta?: unknown; message?: unknown } | null {
  const choices = (payload as { choices?: unknown }).choices
  if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== 'object') return null
  return choices[0] as { delta?: unknown; message?: unknown }
}

function absorbToolCall(acc: StreamAcc, call: unknown, fallback: number): void {
  if (!call || typeof call !== 'object') return
  const record = call as { index?: unknown; id?: unknown; function?: unknown }
  const index = typeof record.index === 'number' ? record.index : fallback
  const current = acc.calls.get(index) ?? { id: '', name: '', arguments: '' }
  if (typeof record.id === 'string' && record.id) current.id = record.id
  if (record.function && typeof record.function === 'object') {
    const fn = record.function as { name?: unknown; arguments?: unknown }
    if (typeof fn.name === 'string' && fn.name) current.name = fn.name
    if (typeof fn.arguments === 'string') current.arguments += fn.arguments
  }
  acc.calls.set(index, current)
}

export function toolCallsOf(acc: StreamAcc): ToolCall[] {
  return [...acc.calls.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([index, call]) => ({
      id: call.id || `call_${index}`,
      name: call.name,
      arguments: call.arguments || '{}',
    }))
    .filter((call) => call.name)
}

export async function readChatStream(
  response: Response,
  onText?: (text: string) => void,
): Promise<{ content: string; toolCalls: ToolCall[] }> {
  const acc = createStreamAcc()
  const reader = response.body?.getReader()
  if (!reader) throw new Error('助手暂时不可用')
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    buffer += decoder.decode(value, { stream: !done })
    buffer = consumeSSE(buffer, (payload) => {
      const before = acc.content
      foldChatDelta(acc, payload)
      if (onText && acc.content !== before) onText(acc.content)
    })
    if (done) break
  }
  return { content: acc.content, toolCalls: toolCallsOf(acc) }
}

function consumeSSE(buffer: string, onPayload: (payload: unknown) => void): string {
  let rest = buffer
  while (true) {
    const nl = rest.indexOf('\n')
    if (nl < 0) break
    const line = rest.slice(0, nl).replace(/\r$/, '')
    rest = rest.slice(nl + 1)
    if (!line.startsWith('data:')) continue
    const data = line.slice(5).trim()
    if (!data || data === '[DONE]') continue
    try {
      onPayload(JSON.parse(data))
    } catch {
      // A partial or non-JSON line is not a poster edit. Skip it.
    }
  }
  return rest
}

export async function completeCopilot(opts: {
  url: string
  token: string
  messages: ChatMessage[]
  fetchImpl?: typeof fetch
  onText?: (text: string) => void
}): Promise<{ content: string; toolCalls: ToolCall[] }> {
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch.bind(globalThis)
  let response: Response
  try {
    response = await fetchImpl(opts.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opts.token}`,
      },
      body: JSON.stringify({
        messages: opts.messages,
        tools: POSTER_TOOLS,
        tool_choice: 'auto',
      }),
    })
  } catch {
    throw new Error('网络异常，请稍后再试')
  }
  if (!response.ok) {
    const json: unknown = await response.json().catch(() => null)
    const message =
      json && typeof json === 'object' && typeof (json as { error?: unknown }).error === 'string'
        ? (json as { error: string }).error
        : '助手暂时不可用'
    throw new Error(message)
  }
  const type = response.headers.get('content-type') ?? ''
  if (!type.includes('text/event-stream')) {
    const json: unknown = await response.json().catch(() => null)
    const acc = createStreamAcc()
    foldChatDelta(acc, json)
    return { content: acc.content, toolCalls: toolCallsOf(acc) }
  }
  return readChatStream(response, opts.onText)
}

export async function runPosterTurn(opts: {
  url: string
  token: string
  history: { role: 'user' | 'assistant'; content: string }[]
  userText: string
  state: () => AppState
  assets: BrandAsset[]
  brandAvailable: boolean
  apply: (patch: Partial<AppState>) => void
  onText: (text: string) => void
  onNote: (note: string) => void
  fetchImpl?: typeof fetch
}): Promise<{ assistant: string; changed: boolean }> {
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt(opts.state(), opts.assets, opts.brandAvailable) },
    ...opts.history.slice(-12).map((item) => ({ role: item.role, content: item.content })),
    { role: 'user', content: opts.userText },
  ]
  let changed = false
  let spoken = ''
  for (let step = 0; step < MAX_COPILOT_STEPS; step++) {
    const result = await completeCopilot({
      url: opts.url,
      token: opts.token,
      messages,
      fetchImpl: opts.fetchImpl,
      onText: (text) => opts.onText(joinSpoken(spoken, text)),
    })
    if (result.content) {
      spoken = joinSpoken(spoken, result.content)
      opts.onText(spoken)
    }
    if (!result.toolCalls.length) break
    messages.push({
      role: 'assistant',
      content: result.content || null,
      tool_calls: result.toolCalls.map((call) => ({
        id: call.id,
        type: 'function',
        function: { name: call.name, arguments: call.arguments },
      })),
    })
    for (const call of result.toolCalls) {
      const applied = applyPosterTool(opts.state(), call.name, call.arguments, {
        brandAvailable: opts.brandAvailable,
      })
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: applied.ok ? applied.note : applied.error,
      })
      opts.onNote(applied.ok ? applied.note : applied.error)
      if (!applied.ok) continue
      opts.apply(applied.patch)
      changed = true
    }
  }
  return { assistant: spoken, changed }
}

function joinSpoken(prev: string, next: string): string {
  if (!prev) return next
  if (!next || next === prev) return prev
  if (next.startsWith(prev)) return next
  return `${prev}\n${next}`
}
