import { describe, expect, it } from 'vitest'
import { renderPoster } from './render'
import { findLayout } from './registry'
import { findTheme } from '../themes'
import { defaultState, frameOf, mergeEdgeFrame, type EdgeFrame } from '../app/state'

function render(edgeFrame?: EdgeFrame) {
  const state = defaultState()
  return renderPoster({
    layout: findLayout(state.layoutId),
    theme: findTheme(state.themeId),
    copy: state.copy,
    frame: frameOf(state),
    assets: {},
    assetById: () => undefined,
    edgeFrame,
  })
}

describe('poster edge frame', () => {
  it('draws nothing while the stroke is off', () => {
    expect(render().html).not.toContain('poster-edge')
    expect(render({ ...defaultState().edgeFrame, enabled: false }).html).not.toContain('poster-edge')
  })

  it('draws the inset, thickness, radius, and color', () => {
    const { html } = render({
      enabled: true,
      inset: 10,
      thickness: 4,
      radius: 20,
      color: '#112233',
    })
    expect(html).toContain('class="poster-edge"')
    expect(html).toContain('--edge-inset:10px')
    expect(html).toContain('--edge-thickness:4px')
    expect(html).toContain('--edge-radius:20px')
    expect(html).toContain('--edge-color:#112233')
  })

  it('keeps an older document off and clamps a partial save', () => {
    expect(mergeEdgeFrame(undefined)).toEqual(defaultState().edgeFrame)
    expect(mergeEdgeFrame({ enabled: true, inset: 99, thickness: 0, color: 'red' })).toEqual({
      enabled: true,
      inset: 40,
      thickness: 1,
      radius: 16,
      color: '#FFFFFF',
    })
  })
})
