import { describe, expect, it } from 'vitest'
import { defaultState } from './state'
import {
  applyPosterTool,
  capturePoster,
  foldChatDelta,
  readChatStream,
  restorePosterPatch,
  runPosterTurn,
  createStreamAcc,
  toolCallsOf,
} from './copilot'
import type { BrandAsset } from '../poster/types'

function sse(chunks: string[]): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
  return new Response(stream, { headers: { 'content-type': 'text/event-stream' } })
}

describe('applyPosterTool', () => {
  it('rejects an unknown layout and names a real one', () => {
    const result = applyPosterTool(defaultState(), 'update_poster', '{"layoutId":"no-such"}', {
      brandAvailable: false,
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toContain('hero-center')
  })

  it('rejects an unknown theme and canvas', () => {
    const theme = applyPosterTool(defaultState(), 'update_poster', '{"themeId":"no-such"}', {
      brandAvailable: false,
    })
    const canvas = applyPosterTool(defaultState(), 'update_poster', '{"ratioId":"no-such"}', {
      brandAvailable: false,
    })
    expect(theme.ok).toBe(false)
    expect(canvas.ok).toBe(false)
    if (!theme.ok) expect(theme.error).toContain('warm')
    if (!canvas.ok) expect(canvas.error).toContain('画幅')
  })

  it('rejects a layout the target canvas cannot use', () => {
    const result = applyPosterTool(defaultState(), 'update_poster', '{"layoutId":"podium"}', {
      brandAvailable: false,
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toContain('podium')
    expect(result.error).toContain('hero-center')
  })

  it('applies copy, a fitting layout, and the stroke together', () => {
    const state = defaultState()
    state.colorOverrides = { title: '#112233' }
    const result = applyPosterTool(
      state,
      'update_poster',
      JSON.stringify({
        copy: { title: '新标题' },
        layoutId: 'hero-center',
        themeId: 'plain',
        ratioId: 'sq1080',
        edgeFrame: { enabled: true, inset: 99, thickness: 0, color: '#112233' },
      }),
      { brandAvailable: false },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.patch.copy?.title).toBe('新标题')
    expect(result.patch.copy?.subtitle).toBe(state.copy.subtitle)
    expect(result.patch.layoutId).toBe('hero-center')
    expect(result.patch.themeId).toBe('plain')
    expect(result.patch.colorOverrides).toEqual({})
    expect(result.patch.ratioId).toBe('sq1080')
    expect(result.patch.customSize).toBeNull()
    expect(result.patch.edgeFrame).toMatchObject({
      enabled: true,
      inset: 40,
      thickness: 1,
      color: '#112233',
    })
    expect(result.patch.leftCollapsed).toBeUndefined()
  })

  it('rejects a stroke color that is not hex', () => {
    const result = applyPosterTool(
      defaultState(),
      'update_poster',
      '{"edgeFrame":{"enabled":true,"color":"red"}}',
      { brandAvailable: false },
    )
    expect(result.ok).toBe(false)
  })
})

describe('poster snapshot', () => {
  it('restores poster fields and leaves chrome alone', () => {
    const state = defaultState()
    state.copy = { ...state.copy, title: '改前' }
    state.leftCollapsed = false
    const snap = capturePoster(state)
    state.copy = { ...state.copy, title: '改后' }
    const patch = restorePosterPatch(snap)
    expect(patch.copy?.title).toBe('改前')
    expect(patch.leftCollapsed).toBeUndefined()
    expect(patch.zoom).toBeUndefined()
  })
})

describe('readChatStream', () => {
  it('joins split tool-call arguments and text', async () => {
    const response = sse([
      'data: {"choices":[{"delta":{"content":"好"}}]}\n',
      'data: {"choices":[{"delta":{"content":"的","tool_calls":[{"index":0,"id":"c1","function":{"name":"update_poster","arguments":""}}]}}]}\n\n',
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\\"copy\\":"}}]}}]}\n',
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\\"title\\":\\"Hi\\"}}"}}]}}]}\n\n',
      'data: [DONE]\n',
    ])
    const seen: string[] = []
    const result = await readChatStream(response, (text) => seen.push(text))
    expect(result.content).toBe('好的')
    expect(result.toolCalls).toEqual([
      { id: 'c1', name: 'update_poster', arguments: '{"copy":{"title":"Hi"}}' },
    ])
    expect(seen.at(-1)).toBe('好的')
  })

  it('reads a non-stream message the same way', () => {
    const acc = createStreamAcc()
    foldChatDelta(acc, {
      choices: [
        {
          message: {
            content: '完成',
            tool_calls: [{ id: 'c2', function: { name: 'update_poster', arguments: '{}' } }],
          },
        },
      ],
    })
    expect(acc.content).toBe('完成')
    expect(toolCallsOf(acc)[0]?.name).toBe('update_poster')
  })
})

describe('runPosterTurn', () => {
  it('applies a tool call through the callback and then shows the reply', async () => {
    const state = defaultState()
    const applied: Partial<typeof state>[] = []
    const notes: string[] = []
    let calls = 0
    const fetchImpl: typeof fetch = async (_url, init) => {
      calls += 1
      const body = JSON.parse(String(init?.body)) as { messages: { role: string; content: string | null }[] }
      if (calls === 1) {
        expect(body.messages.some((item) => item.role === 'system' && item.content?.includes('画幅'))).toBe(true)
        const payload = {
          choices: [
            {
              message: {
                content: '',
                tool_calls: [
                  {
                    id: 'c1',
                    function: { name: 'update_poster', arguments: '{"copy":{"title":"助手标题"}}' },
                  },
                ],
              },
            },
          ],
        }
        return new Response(JSON.stringify(payload), {
          headers: { 'content-type': 'application/json' },
        })
      }
      expect(body.messages.some((item) => item.role === 'tool' && item.content?.includes('标题'))).toBe(true)
      return new Response(JSON.stringify({ choices: [{ message: { content: '已把标题改好。' } }] }), {
        headers: { 'content-type': 'application/json' },
      })
    }
    const assets: BrandAsset[] = [
      { id: 'a1', role: 'background', name: '封面.png', dataUrl: 'data:image/png;base64,xx', w: 10, h: 10, hasAlpha: false },
    ]
    state.assets = { hero: 'a1' }
    const result = await runPosterTurn({
      url: 'https://example.test/banner-copilot',
      token: 'customer-token',
      history: [],
      userText: '标题改成助手标题',
      state: () => state,
      assets,
      brandAvailable: false,
      apply: (patch) => {
        applied.push(patch)
        if (patch.copy) state.copy = patch.copy
      },
      onText: () => {},
      onNote: (note) => notes.push(note),
      fetchImpl,
    })
    expect(applied[0]?.copy?.title).toBe('助手标题')
    expect(notes[0]).toContain('标题')
    expect(result.assistant).toBe('已把标题改好。')
    expect(result.changed).toBe(true)
    expect(calls).toBe(2)
  })
})
