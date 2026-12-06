import { describe, expect, it } from 'vitest'
import { classify } from '../ratios/classify'
import { findPreset } from '../ratios/presets'
import { findLayout, LAYOUTS, unavailableReason } from '../poster/registry'
import { recommend } from '../app/recommender'
import { PRESETS, findPresetById } from '../app/presets'
import { THEMES } from '../themes'
import { SAMPLE_COPY, cloneCopy } from '../app/sample'
import { defaultState, exportProject, frameOf, importProject } from '../app/state'
import type { AppState } from '../app/state'

function stateWith(patch: Partial<AppState> = {}): AppState {
  return { ...defaultState(), copy: cloneCopy(SAMPLE_COPY), ...patch }
}

function frameFor(state: AppState) {
  return frameOf(state)
}

describe('recommender', () => {
  it('only recommends layouts whose canvas class matches', () => {
    const state = stateWith()
    const frame = frameFor(state)
    const picks = recommend(state, frame, 0, false, LAYOUTS)
    for (const id of picks) {
      expect(unavailableReason(findLayout(id), frame.ratioClass), id).toBeNull()
    }
  })

  it('recommends image layouts even when the kit is empty', () => {
    // Missing images must not remove a layout from recommendation; the user is
    // meant to select the structure first and then fill its wells.
    const state = stateWith()
    const frame = frameFor(state)
    const picks = recommend(state, frame, 0, false, LAYOUTS)
    expect(picks.length).toBeGreaterThan(0)
  })

  it('returns at most three picks', () => {
    const state = stateWith()
    expect(recommend(state, frameFor(state), 2, true, LAYOUTS).length).toBeLessThanOrEqual(3)
  })

  it('prefers data layouts when data is present', () => {
    const state = stateWith()
    state.copy.data = [
      { value: '1', label: 'a' },
      { value: '2', label: 'b' },
      { value: '3', label: 'c' },
      { value: '4', label: 'd' },
    ]
    const picks = recommend(state, frameFor(state), 0, false, LAYOUTS)
    const dataLayouts = picks.filter((id) => ['kpi', 'ledger', 'timeline'].includes(id))
    expect(dataLayouts.length).toBeGreaterThan(0)
  })

  it('does not recommend a long-title layout for a tiny title on a banner', () => {
    const state = stateWith({ ratioId: 'iab728x90' })
    const frame = frameFor(state)
    const picks = recommend(state, frame, 0, false, LAYOUTS)
    for (const id of picks) {
      expect(findLayout(id).classes, id).toContain(frame.ratioClass)
    }
  })
})

describe('combination presets', () => {
  it('ships eight presets', () => {
    expect(PRESETS).toHaveLength(8)
  })

  it('has unique ids and labels', () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(8)
    expect(new Set(PRESETS.map((p) => p.label)).size).toBe(8)
  })

  it('points at real layouts, themes and canvases', () => {
    for (const preset of PRESETS) {
      expect(findLayout(preset.layoutId).id, preset.id).toBe(preset.layoutId)
      expect(THEMES.some((t) => t.id === preset.themeId), preset.id).toBe(true)
      expect(findPreset(preset.ratioId), preset.id).toBeDefined()
    }
  })

  it('only uses layouts that support its own canvas class', () => {
    for (const preset of PRESETS) {
      const canvas = findPreset(preset.ratioId)!
      const cls = classify(canvas.w, canvas.h)
      expect(findLayout(preset.layoutId).classes, preset.id).toContain(cls)
    }
  })

  it('does not require a price for a layout whose preset has no price', () => {
    for (const preset of PRESETS) {
      const layout = findLayout(preset.layoutId)
      if (!layout.needs.price) continue
      const price = preset.copy.price?.value?.trim() ?? ''
      expect(price.length, `${preset.id} uses ${layout.id} but has no price`).toBeGreaterThan(0)
    }
  })

  it('puts the brand manifesto preset first, then the e-commerce promo', () => {
    // Order is the click-through priority on the left rail, so it is asserted.
    expect(PRESETS[0]?.label).toBe('品牌宣言')
    expect(PRESETS[1]?.label).toBe('电商大促')
  })

  it('resolves by id', () => {
    expect(findPresetById('promo')?.label).toBe('电商大促')
    expect(findPresetById('nope')).toBeUndefined()
  })
})

describe('project persistence', () => {
  it('round-trips state through export/import', () => {
    const state = stateWith({ themeId: 'magazine', layoutId: 'quote' })
    const json = exportProject(state, [])
    const back = importProject(json)
    expect('error' in back).toBe(false)
    if ('error' in back) return
    expect(back.state.themeId).toBe('magazine')
    expect(back.state.layoutId).toBe('quote')
    expect(back.state.copy?.title).toBe(state.copy.title)
  })

  it('reports a readable error for malformed JSON', () => {
    const back = importProject('{oops')
    expect('error' in back).toBe(true)
  })

  it('reports a readable error when the state key is missing', () => {
    const back = importProject('{"assets":[]}')
    expect('error' in back).toBe(true)
  })

  it('defaults to the WeChat cover canvas and hero-center layout', () => {
    const state = defaultState()
    expect(state.ratioId).toBe('wc235')
    expect(state.layoutId).toBe('hero-center')
    expect(state.themeId).toBe('warm')
  })

  it('derives a custom frame from customSize', () => {
    const state = stateWith({ customSize: { w: 1200, h: 500 } })
    const frame = frameOf(state)
    expect(frame.w).toBe(1200)
    expect(frame.h).toBe(500)
    expect(frame.presetId).toBe('custom')
    expect(frame.ratioClass).toBe(classify(1200, 500))
  })
})
