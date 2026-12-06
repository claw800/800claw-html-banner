/** Colour helpers shared by theme validation and brand derivation. */

export function hexToRgb(value: string): [number, number, number] {
  const text = value.trim().replace(/^#/, '')
  const full =
    text.length === 3
      ? text
          .split('')
          .map((c) => c + c)
          .join('')
      : text
  if (full.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(full)) {
    throw new Error(`Not a hex colour: ${value}`)
  }
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ]
}

function channel(raw: number): number {
  const srgb = raw / 255
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(value: string): number {
  const [r, g, b] = hexToRgb(value).map(channel)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.1 contrast ratio, 1..21. */
export function contrastRatio(foreground: string, background: string): number {
  const fg = relativeLuminance(foreground)
  const bg = relativeLuminance(background)
  const lighter = Math.max(fg, bg)
  const darker = Math.min(fg, bg)
  return (lighter + 0.05) / (darker + 0.05)
}

export function toHex(rgb: [number, number, number]): string {
  return (
    '#' +
    rgb
      .map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
}

/** Mix `base` toward `tint` by ratio 0..1, approximating CSS color-mix. */
export function mixHex(base: string, tint: string, ratio: number): string {
  const r = Math.max(0, Math.min(1, ratio))
  const b = hexToRgb(base)
  const t = hexToRgb(tint)
  return toHex([
    b[0] + (t[0] - b[0]) * r,
    b[1] + (t[1] - b[1]) * r,
    b[2] + (t[2] - b[2]) * r,
  ] as [number, number, number])
}

export function rgbToHsl(value: string): { h: number; s: number; l: number } {
  const [r0, g0, b0] = hexToRgb(value).map((c) => c / 255)
  const max = Math.max(r0, g0, b0)
  const min = Math.min(r0, g0, b0)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l }
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === r0) h = ((g0 - b0) / d + (g0 < b0 ? 6 : 0)) / 6
  else if (max === g0) h = ((b0 - r0) / d + 2) / 6
  else h = ((r0 - g0) / d + 4) / 6
  return { h, s, l }
}

export function hsl(h: number, s: number, l: number): string {
  const hue2rgb = (p: number, q: number, t: number): number => {
    let tt = t
    if (tt < 0) tt += 1
    if (tt > 1) tt -= 1
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }
  if (s === 0) {
    const v = Math.round(l * 255)
    return toHex([v, v, v])
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return toHex([
    hue2rgb(p, q, h + 1 / 3) * 255,
    hue2rgb(p, q, h) * 255,
    hue2rgb(p, q, h - 1 / 3) * 255,
  ] as [number, number, number])
}

/**
 * Largest mix ratio that keeps `keepReadable` legible on the mixed result.
 * Gradient strength cannot be hardcoded: across 20 themes the light/dark
 * relationship between paper and accent flips, so one fixed ratio either
 * flattens the gradient or eats the body text.
 */
export function maxSafeRatio(
  base: string,
  tint: string,
  keepReadable: string,
  minContrast: number,
): number {
  const current = contrastRatio(keepReadable, base)
  const threshold = Math.min(minContrast, current)
  let lo = 0
  let hi = 1
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2
    if (contrastRatio(keepReadable, mixHex(base, tint, mid)) >= threshold) lo = mid
    else hi = mid
  }
  return lo
}

export function luminanceDelta(a: string, b: string): number {
  return Math.abs(relativeLuminance(a) - relativeLuminance(b))
}
