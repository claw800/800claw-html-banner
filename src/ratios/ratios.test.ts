import { describe, expect, it } from 'vitest'
import { classify, presetClass, ratioLabel } from '../ratios/classify'
import { RATIO_PRESETS, DEFAULT_FAVORITES, DEFAULT_RATIO_ID, findPreset } from '../ratios/presets'

describe('preset inventory', () => {
  it('ships 65 presets', () => {
    expect(RATIO_PRESETS).toHaveLength(65)
  })

  it('has unique ids', () => {
    const ids = RATIO_PRESETS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('defaults to the WeChat 2x cover canvas', () => {
    const preset = findPreset(DEFAULT_RATIO_ID)
    expect(preset).toBeDefined()
    expect(preset?.w).toBe(1080)
    expect(preset?.h).toBe(459)
  })

  it('pins the two WeChat shortcuts before the 3:4 Xiaohongshu canvas', () => {
    expect(DEFAULT_FAVORITES.slice(0, 3)).toEqual(['wc235', 'wc21', 'xhs34'])
  })

  it('keeps the 7 pinned shortcuts resolvable', () => {
    // The right rail shows a short list plus a 更多 button, so this stays small.
    expect(DEFAULT_FAVORITES).toHaveLength(7)
    for (const id of DEFAULT_FAVORITES) {
      expect(findPreset(id), `missing favorite ${id}`).toBeDefined()
    }
  })

  it('includes both WeChat cover sizes at 2.35:1', () => {
    const wc900 = findPreset('wc900')
    const wc235 = findPreset('wc235')
    expect(wc900 && wc235).toBeTruthy()
    expect(wc900!.w / wc900!.h).toBeCloseTo(2.35, 2)
    expect(wc235!.w / wc235!.h).toBeCloseTo(2.35, 2)
  })

  it('marks print presets with an exact 300dpi export size', () => {
    for (const preset of RATIO_PRESETS.filter((p) => p.group === 'print')) {
      expect(preset.exportSize, preset.id).toBeDefined()
      // Print sizes must be exact printer pixels, not a rounded multiplier.
      expect(preset.exportSize!.w % 1, preset.id).toBe(0)
      expect(preset.exportSize!.h % 1, preset.id).toBe(0)
    }
    // A4 at 300dpi is exactly 2480x3508.
    expect(findPreset('a4p')!.exportSize).toEqual({ w: 2480, h: 3508 })
  })

  it('gives every preset a note and a sane size', () => {
    for (const p of RATIO_PRESETS) {
      expect(p.note.trim().length, p.id).toBeGreaterThan(1)
      expect(p.label.trim().length, p.id).toBeGreaterThan(1)
      expect(p.w, p.id).toBeGreaterThan(40)
      expect(p.h, p.id).toBeGreaterThan(40)
    }
  })
})

describe('classify', () => {
  it.each([
    [1080, 1080, 'square'],
    [800, 800, 'square'],
    [1200, 1200, 'square'],
    [300, 250, 'square'],
    [336, 280, 'square'],
    [1080, 1440, 'portrait'],
    [1080, 1350, 'portrait'],
    [794, 1123, 'tall'],
    [1080, 1260, 'portrait'],
    [750, 1000, 'portrait'],
    [1000, 1500, 'tall'],
    [800, 1200, 'tall'],
    [374, 794, 'xtall'],
    [1080, 1920, 'xtall'],
    [1080, 2340, 'xtall'],
    [1080, 4320, 'xtall'],
    [1440, 1080, 'landscape'],
    [1146, 717, 'landscape'],
    [1620, 1080, 'landscape'],
    [1920, 1080, 'wide'],
    [900, 383, 'wide'],
    [1080, 459, 'wide'],
    [1200, 600, 'wide'],
    [2160, 1080, 'wide'],
    [2560, 1080, 'wide'],
    [2520, 1080, 'wide'],
    [1640, 624, 'xwide'],
  ])('%ix%i -> %s', (w, h, expected) => {
    expect(classify(w, h)).toBe(expected)
  })

  it('treats short and wide canvases as strips', () => {
    expect(classify(728, 90)).toBe('strip')
    expect(classify(970, 250)).toBe('strip')
    expect(classify(320, 50)).toBe('strip')
    expect(classify(468, 60)).toBe('strip')
    expect(classify(1920, 480)).toBe('strip')
    expect(classify(1920, 600)).toBe('strip')
    expect(classify(1600, 400)).toBe('strip')
    expect(classify(1500, 500)).toBe('strip')
  })

  it('treats a narrow skyscraper as a narrow column, not a strip', () => {
    // 160x600 has a small short side but is not a horizontal band; folding it
    // into `strip` is what once collapsed it to 5px type. All three are narrow
    // columns, so none of them may be classified as a banner.
    for (const [w, h] of [
      [160, 600],
      [120, 600],
      [300, 600],
    ]) {
      expect(classify(w, h), `${w}x${h}`).not.toBe('strip')
    }
    expect(classify(160, 600)).toBe('xtall')
    expect(classify(300, 600)).toBe('xtall')
  })

  it('keeps 16:10 and 21:9 in adjacent classes, not the same one', () => {
    // A 16:10 video cover is landscape; a 21:9 ultra-wide hero is wide.
    expect(classify(1146, 717)).toBe('landscape')
    expect(classify(2560, 1080)).toBe('wide')
    expect(classify(2560, 1080)).not.toBe(classify(1146, 717))
  })

  it('is stable for every shipped preset', () => {
    for (const p of RATIO_PRESETS) {
      expect(presetClass(p), p.id).toBe(classify(p.w, p.h))
    }
  })
})

describe('ratioLabel', () => {
  it.each([
    [1080, 1440, '3:4'],
    [1080, 1080, '1:1'],
    [1920, 1080, '16:9'],
    [1080, 1920, '9:16'],
    [900, 383, '2.35:1'],
  ])('%ix%i -> %s', (w, h, expected) => {
    expect(ratioLabel(w, h)).toBe(expected)
  })
})
