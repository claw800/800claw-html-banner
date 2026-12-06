import type { RatioClass } from '../poster/types'

/**
 * Eight ratio classes. Layouts author geometry against these, never against a
 * concrete canvas, so a new preset costs one data row and zero layout code.
 */
export const RATIO_CLASSES: RatioClass[] = [
  'square',
  'portrait',
  'tall',
  'xtall',
  'landscape',
  'wide',
  'xwide',
  'strip',
]

/**
 * Ratio thresholds, calibrated against the shipped presets rather than round
 * numbers. The cases the boundaries are built around:
 *
 * - 9:16 (0.5625) is a story: xtall. 2:3 (0.667) is a tall product card: tall.
 * - 3:4 (0.75) and 750x1000 (0.75) are portrait pages. A4 (0.71) is a tall page,
 *   which is also correct - it prints taller than a 3:4 card.
 * - 300x250 (1.20) is an IAB rectangle: square. 4:3 (1.333) is landscape.
 * - 1146x717 (1.60) is a 16:10 cover: landscape, not wide.
 * - 16:9 (1.778), 2:1, 21:9 (2.333) and both 2.35:1 WeChat covers share the
 *   `wide` band: they are the same shape in practice.
 * - 2.63:1 Facebook cover is xwide.
 */
export const BANNER_MAX_HEIGHT = 620
export const BANNER_MIN_RATIO = 2.45

export function classify(w: number, h: number): RatioClass {
  const ratio = w / h
  // A banner is a horizontal band: little height AND far wider than tall. The
  // height test matters because a 160x600 skyscraper must not land here - it is
  // a narrow column and reads like a portrait canvas, not a 728x90 unit.
  if (h <= BANNER_MAX_HEIGHT && ratio >= BANNER_MIN_RATIO) return 'strip'
  if (ratio < 0.58) return 'xtall'
  if (ratio < 0.72) return 'tall'
  if (ratio < 0.94) return 'portrait'
  if (ratio <= 1.3) return 'square'
  if (ratio <= 1.7) return 'landscape'
  if (ratio <= 2.45) return 'wide'
  return 'xwide'
}

export function isHorizontalFrame(w: number, h: number): boolean {
  return w > h
}

export function presetClass(preset: { w: number; h: number }): RatioClass {
  return classify(preset.w, preset.h)
}

/** Human-readable ratio, e.g. 1080x1440 -> "3:4". */
export function ratioLabel(w: number, h: number): string {
  const divisor = gcd(w, h)
  const rw = w / divisor
  const rh = h / divisor
  if (rw > 40 || rh > 40) {
    return `${(w / h).toFixed(2)}:1`
  }
  return `${rw}:${rh}`
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b)
}
