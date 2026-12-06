import { describe, expect, it } from 'vitest'
import { COLOR_ROLES, DEFAULT_ROLE_TOKEN } from '../poster/types'
import type { ColorRole } from '../poster/types'
import { resolveTextColors, textColorVars } from '../poster/render'
import { findLayout } from '../poster/registry'
import { THEMES, findTheme } from '../themes'
import { contrastRatio } from '../themes/color'
import { themePalette } from '../app/color-picker'

/**
 * Per-role text colours.
 *
 * The interesting property is precedence: a user override must beat a layout's own
 * choice, which must beat the theme default. Getting this wrong is invisible in
 * unit tests but obvious on screen, so it is asserted directly.
 */
describe('resolveTextColors', () => {
  const theme = findTheme('warm')
  const layout = findLayout('hero-center')

  it('falls back to the theme token each role defaults to', () => {
    const colors = resolveTextColors(theme, layout, {})
    expect(colors.title).toBe(theme.tokens.ink)
    expect(colors.body).toBe(theme.tokens.muted)
    expect(colors.titleAccent).toBe(theme.tokens.accent)
    expect(colors.cta).toBe(theme.tokens.accent_on)
  })

  it('lets a layout point a role at a different token', () => {
    // `duotone` paints its title in the paper colour because the picture is behind.
    const duotone = findLayout('duotone')
    const colors = resolveTextColors(theme, duotone, {})
    expect(colors.title).toBe(theme.tokens.paper)
    expect(colors.cta).toBe(theme.tokens.ink)
    // Roles the layout does not mention keep their theme default.
    expect(colors.body).toBe(theme.tokens.muted)
  })

  it('lets a user override beat both the layout and the theme', () => {
    const duotone = findLayout('duotone')
    const colors = resolveTextColors(theme, duotone, { title: '#123456' })
    expect(colors.title).toBe('#123456')
  })

  it('treats an empty string as absent rather than as a colour', () => {
    const colors = resolveTextColors(theme, layout, { title: '' })
    expect(colors.title).toBe(theme.tokens.ink)
  })

  it('always returns every role', () => {
    const colors = resolveTextColors(theme, layout, {})
    for (const role of COLOR_ROLES) {
      expect(colors[role], role).toMatch(/^#[0-9A-Fa-f]{3,8}$/)
    }
  })

  it('maps every role to a real token', () => {
    for (const role of COLOR_ROLES) {
      const token = DEFAULT_ROLE_TOKEN[role]
      expect(theme.tokens[token], role).toBeDefined()
    }
  })
})

describe('textColorVars', () => {
  it('emits one custom property per role', () => {
    const colors = {} as Record<ColorRole, string>
    for (const role of COLOR_ROLES) colors[role] = '#000000'
    const css = textColorVars(colors)
    for (const role of COLOR_ROLES) {
      expect(css).toContain(`--c-${role}:#000000`)
    }
  })

  it('carries no trailing semicolon so it can be concatenated safely', () => {
    const colors = {} as Record<ColorRole, string>
    for (const role of COLOR_ROLES) colors[role] = '#fff'
    expect(textColorVars(colors).endsWith(';')).toBe(false)
  })
})

describe('layout textColors declarations', () => {
  it('declares paper-coloured type on every full-canvas picture layout', () => {
    for (const id of [
      'duotone',
      'fullbleed',
      'plain-left',
      'plain-right',
      'plain-center',
    ]) {
      const layout = findLayout(id)
      expect(layout.textColors?.title, id).toBe('paper')
      expect(layout.textColors?.subtitle, id).toBe('paper')
    }
  })

  it('keeps editorial body copy in ink', () => {
    expect(findLayout('editorial').textColors?.body).toBe('ink')
  })
})

describe('theme palette', () => {
  it('produces 6 steps x 7 columns', () => {
    const palette = themePalette(findTheme('warm'))
    expect(palette).toHaveLength(42)
  })

  it('keeps the readable-accent column at AA on every shipped theme', () => {
    // Five themes ship an accent below 4.5:1. The corrected column exists so a
    // brand-coloured headline is always available at a readable weight.
    for (const theme of THEMES) {
      const palette = themePalette(theme)
      const samples = palette.filter((p) => p.col === '强调2')
      // A tint near white of a saturated accent is expected to be weak; the base
      // and the shades are what the column guarantees.
      const strongEnough = samples.filter(
        (p) => contrastRatio(p.color, theme.tokens.paper) >= 4.5,
      )
      expect(strongEnough.length, `${theme.id} 强调2`).toBeGreaterThanOrEqual(3)
    }
  })

  it('always offers a near-maximum-contrast neutral', () => {
    for (const theme of THEMES) {
      const palette = themePalette(theme)
      const best = Math.max(
        ...palette.map((p) => contrastRatio(p.color, theme.tokens.paper)),
      )
      expect(best, theme.id).toBeGreaterThanOrEqual(10)
    }
  })

  it('steps are monotonically lighter then darker from the base', () => {
    const palette = themePalette(findTheme('warm'))
    const ink = palette.filter((p) => p.col === '墨')
    const byStep = new Map(ink.map((p) => [p.step, p.color]))
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    // Tints toward white are lighter than base, shades toward black are darker.
    expect(lum(byStep.get('tint 30')!)).toBeGreaterThan(lum(byStep.get('base')!))
    expect(lum(byStep.get('tint 60')!)).toBeGreaterThan(lum(byStep.get('tint 30')!))
    expect(lum(byStep.get('shade 25')!)).toBeLessThan(lum(byStep.get('base')!))
    expect(lum(byStep.get('shade 72')!)).toBeLessThan(lum(byStep.get('shade 50')!))
  })

  it('matches the theme: switching themes changes the palette', () => {
    const warm = themePalette(findTheme('warm')).find((p) => p.col === '墨')!.color
    const tech = themePalette(findTheme('tech')).find((p) => p.col === '墨')!.color
    expect(warm).not.toBe(tech)
  })
})

describe('recent colours', () => {
  it('caps the list at 20 entries', async () => {
    const { MAX_RECENT } = await import('../app/recent-colors')
    expect(MAX_RECENT).toBe(20)
  })
})
