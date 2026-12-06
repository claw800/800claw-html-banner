import type { Theme } from '../poster/types'
import { contrastRatio } from './color'

/** WCAG 2.1 AA: body text must reach 4.5:1 against the paper. */
export const MIN_CONTRAST_BODY = 4.5
/** Text drawn on an accent fill must reach 3:1. */
export const MIN_CONTRAST_ON_ACCENT = 3
/** Small meta labels are stricter than body because they are thin. */
export const MIN_CONTRAST_META = 5.5

export const REQUIRED_TOKENS = [
  'paper',
  'ink',
  'muted',
  'accent',
  'accent_soft',
  'accent_on',
  'line',
] as const

export const REQUIRED_TYPE = [
  'body_pt',
  'headline_pt',
  'poster_headline_px',
  'line_height',
  'display_weight',
  'num_weight',
] as const

/** "Larger is lighter": display weight above this reads like a banner ad. */
export const DISPLAY_WEIGHT_RANGE: [number, number] = [400, 700]

export const KNOWN_DECOR = new Set([
  'grid-bg',
  'glow-line',
  'paper-grain',
  'sticker',
  'dashed-rule',
  'tilt',
  'tape',
  'seal',
  'chevron',
  'neon-frame',
  'pixel-grid',
  'metal-sheen',
  'chalk-texture',
  'watercolor-wash',
  'halftone',
  'ribbon',
  'badge',
  'ticket-notch',
  'grid-paper',
])

export interface ThemeProblem {
  themeId: string
  field: string
  message: string
}

/** Returns problems; an empty array means the theme may ship. */
export function validateTheme(theme: Theme): ThemeProblem[] {
  const problems: ThemeProblem[] = []
  const push = (field: string, message: string) =>
    problems.push({ themeId: theme.id, field, message })

  for (const key of REQUIRED_TOKENS) {
    const value = theme.tokens?.[key]
    if (!value) push(`tokens.${key}`, `缺少 ${key}`)
  }
  for (const key of REQUIRED_TYPE) {
    if (theme.type?.[key] === undefined) push(`type.${key}`, `缺少 ${key}`)
  }
  if (problems.length) return problems

  const body = contrastRatio(theme.tokens.ink, theme.tokens.paper)
  if (body < MIN_CONTRAST_BODY) {
    push('tokens.ink', `正文对比度 ${body.toFixed(2)}:1 < ${MIN_CONTRAST_BODY}:1（ink vs paper）`)
  }
  const onAccent = contrastRatio(theme.tokens.accent_on, theme.tokens.accent)
  if (onAccent < MIN_CONTRAST_ON_ACCENT) {
    push(
      'tokens.accent_on',
      `accent_on 对比度 ${onAccent.toFixed(2)}:1 < ${MIN_CONTRAST_ON_ACCENT}:1`,
    )
  }

  for (const key of ['display_weight', 'num_weight'] as const) {
    const value = theme.type[key]
    if (!Number.isInteger(value)) {
      push(`type.${key}`, `必须是整数，收到 ${String(value)}`)
      continue
    }
    if (value < DISPLAY_WEIGHT_RANGE[0] || value > DISPLAY_WEIGHT_RANGE[1]) {
      push(
        `type.${key}`,
        `${value} 超出 ${DISPLAY_WEIGHT_RANGE[0]}–${DISPLAY_WEIGHT_RANGE[1]}（超过上限读成广告横幅）`,
      )
    }
  }

  for (const decor of theme.decor ?? []) {
    if (!KNOWN_DECOR.has(decor)) push('decor', `未知装饰 ${decor}`)
  }

  return problems
}

/** Contrast badge shown on every theme swatch. */
export function themeBadge(theme: Theme): {
  body: number
  onAccent: number
  bodyOk: boolean
  onAccentOk: boolean
} {
  const body = contrastRatio(theme.tokens.ink, theme.tokens.paper)
  const onAccent = contrastRatio(theme.tokens.accent_on, theme.tokens.accent)
  return {
    body,
    onAccent,
    bodyOk: body >= MIN_CONTRAST_BODY,
    onAccentOk: onAccent >= MIN_CONTRAST_ON_ACCENT,
  }
}
