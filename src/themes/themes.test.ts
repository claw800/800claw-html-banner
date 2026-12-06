import { describe, expect, it } from 'vitest'
import { THEMES, defaultThemes, extendedThemes, findTheme } from '../themes'
import { MIN_CONTRAST_BODY, validateTheme, themeBadge } from '../themes/validate'
import { contrastRatio } from '../themes/color'
import { BRAND_PRESET_COLORS, deriveBrandTheme, enforceBrandContrast } from '../themes/brand'

describe('theme inventory', () => {
  it('ships 20 themes: 5 default + 15 extended', () => {
    expect(THEMES).toHaveLength(20)
    expect(defaultThemes()).toHaveLength(5)
    expect(extendedThemes()).toHaveLength(15)
  })

  it('orders by the teaching-scene order, not the alphabet', () => {
    const ids = THEMES.map((t) => t.id)
    expect(ids.slice(0, 5)).toEqual(['warm', 'plain', 'fresh', 'cute', 'tech'])
    expect(ids.at(-1)).toBe('govformal')
  })

  it('keeps `warm` as the default theme', () => {
    expect(findTheme('warm').id).toBe('warm')
    expect(findTheme('does-not-exist').id).toBe('warm')
  })

  it('has unique ids and labels', () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(20)
    expect(new Set(THEMES.map((t) => t.label['zh-CN'])).size).toBe(20)
  })
})

describe('theme validation', () => {
  it('passes all 20 shipped themes', () => {
    for (const theme of THEMES) {
      expect(validateTheme(theme), theme.id).toEqual([])
    }
  })

  it('keeps every body contrast at or above AA', () => {
    for (const theme of THEMES) {
      const ratio = contrastRatio(theme.tokens.ink, theme.tokens.paper)
      expect(ratio, `${theme.id} body`).toBeGreaterThanOrEqual(MIN_CONTRAST_BODY)
    }
  })

  it('keeps every on-accent contrast at or above 3:1', () => {
    for (const theme of THEMES) {
      const ratio = contrastRatio(theme.tokens.accent_on, theme.tokens.accent)
      expect(ratio, `${theme.id} on-accent`).toBeGreaterThanOrEqual(3)
    }
  })

  it('rejects a theme whose body contrast fails', () => {
    const broken = {
      ...THEMES[0]!,
      id: 'broken',
      tokens: { ...THEMES[0]!.tokens, ink: '#FEFEFE', paper: '#FFFFFF' },
    }
    const problems = validateTheme(broken)
    expect(problems.some((p) => p.field === 'tokens.ink')).toBe(true)
  })

  it('rejects an 800 display weight as banner-ad heavy', () => {
    const heavy = {
      ...THEMES[0]!,
      id: 'heavy',
      type: { ...THEMES[0]!.type, display_weight: 800 },
    }
    const problems = validateTheme(heavy)
    expect(problems.some((p) => p.field === 'type.display_weight')).toBe(true)
  })

  it('rejects an unregistered decor capability', () => {
    const unknown = { ...THEMES[0]!, id: 'unknown', decor: ['not-a-decor'] }
    expect(validateTheme(unknown).some((p) => p.field === 'decor')).toBe(true)
  })

  it('exposes a badge matching the validation result', () => {
    for (const theme of THEMES) {
      const badge = themeBadge(theme)
      expect(badge.bodyOk, theme.id).toBe(true)
      expect(badge.onAccentOk, theme.id).toBe(true)
    }
  })
})

describe('brand derivation', () => {
  it('derives an AA-passing theme from every preset brand colour', () => {
    for (const color of BRAND_PRESET_COLORS) {
      for (const family of ['light', 'dark', 'serif'] as const) {
        const theme = enforceBrandContrast(deriveBrandTheme({ color, family }))
        const problems = validateTheme(theme)
        expect(problems, `${color} / ${family}`).toEqual([])
      }
    }
  })

  it('does not use the raw brand colour as the accent', () => {
    // A saturated logo orange on white fails AA for small text, so the accent
    // must be pulled into a legible range rather than copied verbatim.
    const theme = deriveBrandTheme({ color: '#FF6A00', family: 'light' })
    expect(theme.tokens.accent.toUpperCase()).not.toBe('#FF6A00')
    expect(contrastRatio(theme.tokens.ink, theme.tokens.paper)).toBeGreaterThanOrEqual(4.5)
  })

  it('produces a dark paper for the dark family', () => {
    const light = deriveBrandTheme({ color: '#1E5AC4', family: 'light' })
    const dark = deriveBrandTheme({ color: '#1E5AC4', family: 'dark' })
    const lum = (hex: string) => {
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16))
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    }
    expect(lum(light.tokens.paper)).toBeGreaterThan(lum(dark.tokens.paper))
  })

  it('recovers from a near-grey source colour', () => {
    const theme = enforceBrandContrast(deriveBrandTheme({ color: '#808080', family: 'light' }))
    expect(validateTheme(theme)).toEqual([])
  })
})
