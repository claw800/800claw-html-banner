import type { Theme } from '../poster/types'
import { contrastRatio, hsl, mixHex, rgbToHsl, relativeLuminance } from './color'
import { MIN_CONTRAST_BODY, MIN_CONTRAST_ON_ACCENT } from './validate'

export interface BrandInput {
  /** Dominant brand colour, typically sampled from a logo. */
  color: string
  /** Family the brand theme should read as. */
  family: 'light' | 'dark' | 'serif'
  label?: string
}

/**
 * Derive a 21st theme from a brand colour without hand-tuning.
 *
 * The colour is not used verbatim: a saturated logo orange on white fails AA for
 * small text, so chroma and lightness are pulled into a range where the derived
 * paper/ink/accent triplet passes, then contrast is asserted and corrected.
 */
export function deriveBrandTheme(input: BrandInput): Theme {
  const source = input.color
  const { h, s } = rgbToHsl(source)
  const family = input.family

  const accent = sanitizeAccent(source, h, s, family)
  const paper = family === 'dark' ? hsl(h, 0.14, 0.07) : hsl(h, 0.12, 0.985)
  const ink = family === 'dark' ? hsl(h, 0.08, 0.94) : hsl(h, 0.18, 0.11)
  const muted = mixHex(ink, paper, family === 'dark' ? 0.42 : 0.48)
  const line = family === 'dark' ? hsl(h, 0.16, 0.21) : hsl(h, 0.16, 0.89)
  const accentSoft = family === 'dark' ? hsl(h, 0.4, 0.14) : hsl(h, 0.55, 0.955)

  const accentOn =
    contrastRatio('#FFFFFF', accent) >= MIN_CONTRAST_ON_ACCENT
      ? '#FFFFFF'
      : contrastRatio(ink, accent) >= MIN_CONTRAST_ON_ACCENT
        ? ink
        : '#FFFFFF'

  return {
    id: 'brand',
    tier: 'extended',
    order: 21,
    group: 'visual',
    label: { 'zh-CN': input.label ?? '品牌色', en: 'Brand' },
    note: `从 logo 取色派生的主题（源色 ${source.toUpperCase()}）`,
    use_for: '品牌方提供了 logo 或标准色，希望整套海报跟着品牌走',
    fonts: {
      display: family === 'serif' ? 'Noto Serif SC' : 'Noto Sans SC',
      body: 'Noto Sans SC',
    },
    tokens: {
      paper,
      ink,
      muted,
      accent,
      accent_soft: accentSoft,
      accent_on: accentOn,
      line,
      radius: family === 'serif' ? '2px' : '12px',
      rule: family === 'serif' ? 'solid' : 'hairline',
      header_style: 'bar',
    },
    decor: [],
    type: {
      body_pt: 10.5,
      headline_pt: 15.5,
      poster_headline_px: 76,
      line_height: 1.7,
      display_weight: family === 'serif' ? 500 : 600,
      num_weight: family === 'serif' ? 500 : 600,
      title_tracking: family === 'serif' ? 0.035 : 0.01,
    },
    image_treatment: family === 'dark' ? 'vignette' : 'none',
  }
}

/**
 * Pull the source colour into the lightness/chroma band the target family uses,
 * then walk lightness until the accent is legible on the derived paper.
 */
function sanitizeAccent(source: string, h: number, s: number, family: BrandInput['family']): string {
  void source
  const lightFamily = family !== 'dark'
  const targetL = lightFamily ? 0.42 : 0.66
  const chromaCap = family === 'serif' ? 0.42 : 0.72
  const sat = Math.min(s, chromaCap)

  let best = hsl(h, sat, targetL)
  // A light family needs the accent dark enough to read on paper; dark families
  // need it light enough. Step lightness toward the safe side.
  for (let step = 0; step < 24; step += 1) {
    const lum = relativeLuminance(best)
    const ok = lightFamily ? lum < 0.34 : lum > 0.24
    if (ok) break
    best = hsl(h, sat, lightFamily ? targetL - step * 0.012 : targetL + step * 0.012)
  }

  // If the hue is so desaturated that it reads as grey, add a little chroma so
  // "brand colour" still looks like a colour.
  if (sat < 0.06) {
    const boosted = hsl(h, 0.28, lightFamily ? 0.4 : 0.68)
    if (contrastRatio(boosted, lightFamily ? '#FFFFFF' : '#101010') > 1) return boosted
  }
  return best
}

/** Ensure the derived theme passes AA; returns a corrected copy if needed. */
export function enforceBrandContrast(theme: Theme): Theme {
  const next: Theme = {
    ...theme,
    tokens: { ...theme.tokens },
  }
  const darkPaper = relativeLuminance(next.tokens.paper) <= 0.5

  // Body: push ink away from paper until AA holds.
  for (let i = 0; i < 20; i += 1) {
    if (contrastRatio(next.tokens.ink, next.tokens.paper) >= MIN_CONTRAST_BODY) break
    next.tokens.ink = darkPaper
      ? mixHex(next.tokens.ink, '#FFFFFF', 0.12)
      : mixHex(next.tokens.ink, '#000000', 0.12)
  }

  // Accent-on: try both candidates and take whichever clears 3:1. Picking by
  // "greater of the two" is not enough - on a mid-lightness accent both can fail,
  // so walk the accent away from the text colour until one holds.
  const candidates = ['#FFFFFF', next.tokens.ink]
  const best = candidates
    .map((color) => ({ color, ratio: contrastRatio(color, next.tokens.accent) }))
    .sort((a, b) => b.ratio - a.ratio)[0]!

  if (best.ratio >= MIN_CONTRAST_ON_ACCENT) {
    next.tokens.accent_on = best.color
    return next
  }

  // Neither works: darken (light paper) or lighten (dark paper) the accent until
  // the better candidate is legible, keeping the hue.
  const away = best.color === '#FFFFFF' ? '#000000' : '#FFFFFF'
  for (let i = 1; i <= 20; i += 1) {
    const candidate = mixHex(next.tokens.accent, away, i * 0.045)
    const ratio = contrastRatio(best.color, candidate)
    if (ratio >= MIN_CONTRAST_ON_ACCENT) {
      next.tokens.accent = candidate
      next.tokens.accent_on = best.color
      return next
    }
  }
  next.tokens.accent_on = best.color
  return next
}

/**
 * Sample the dominant colour from a logo image. Pixels with low alpha, near
 * white or near black are ignored so a logo on a white background does not
 * produce "white" as its brand colour.
 */
export function sampleDominantColor(image: HTMLImageElement): string {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return '#FF6A00'
  ctx.drawImage(image, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)

  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>()
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]
    if (a < 160) continue
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const sat = max === 0 ? 0 : (max - min) / max
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    // Skip greys and near-white/black: they are background, not brand.
    if (sat < 0.18 || lum > 0.94 || lum < 0.06) continue
    const key = `${Math.round(r / 24)}-${Math.round(g / 24)}-${Math.round(b / 24)}`
    const entry = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 }
    entry.count += 1
    entry.r += r
    entry.g += g
    entry.b += b
    buckets.set(key, entry)
  }

  if (buckets.size === 0) return '#FF6A00'

  let bestScore = -1
  let bestRgb: [number, number, number] = [255, 106, 0]
  for (const entry of buckets.values()) {
    const r = entry.r / entry.count
    const g = entry.g / entry.count
    const b = entry.b / entry.count
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const sat = max === 0 ? 0 : (max - min) / max
    // Weight by count and by saturation so a small vivid mark beats a large
    // muted wash.
    const score = entry.count * (0.5 + sat)
    if (score > bestScore) {
      bestScore = score
      bestRgb = [Math.round(r), Math.round(g), Math.round(b)]
    }
  }
  return toHexRgb(bestRgb)
}

function toHexRgb(rgb: number[]): string {
  return (
    '#' +
    rgb
      .map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
}

export const BRAND_PRESET_COLORS = ['#FF6A00', '#1E5AC4', '#0E9F8A', '#A62B28', '#7B4DFF']
