import type { Frame, RatioClass, TypeScale } from '../poster/types'

/**
 * Type scale per ratio class, resolved to px for a concrete frame.
 *
 * The reference axis is the crux. There are three regimes:
 *
 * 1. Tall and square canvases (square/portrait/tall/xtall) are read at their
 *    width, so the width is the reference. A 1080x4320 long image must keep the
 *    same body size as a 1080x1080 post, which width-relative scaling gives.
 * 2. Wide canvases (landscape/wide/xwide) are height-constrained. Scaling off
 *    width alone would put 150px titles on a 1080-tall hero, so they reference
 *    the geometric mean, clamped to at most 1.6x the short side. That lands a
 *    900x383 cover near 18px body and a 1920x1080 hero near 35px - both correct
 *    for how each is actually viewed.
 * 3. Banners (short side under 200px) are pure height budgets: the height is the
 *    only thing that matters, and a 728x90 unit genuinely wants ~12px body.
 *
 * Vertical banners (160x600) are column-constrained, so they reference the width.
 */
interface ClassScale {
  body: number
  label: number
  title: number
  eyebrow: number
  pad: number
}

const SCALES: Record<RatioClass, ClassScale> = {
  square: { body: 3.4, label: 2.4, title: 7.2, eyebrow: 2.0, pad: 6.0 },
  portrait: { body: 3.4, label: 2.4, title: 7.0, eyebrow: 2.0, pad: 6.0 },
  tall: { body: 3.4, label: 2.3, title: 6.6, eyebrow: 1.9, pad: 6.0 },
  xtall: { body: 3.4, label: 2.2, title: 6.0, eyebrow: 1.8, pad: 5.5 },
  landscape: { body: 3.0, label: 2.2, title: 6.4, eyebrow: 1.8, pad: 5.4 },
  wide: { body: 2.4, label: 1.8, title: 5.6, eyebrow: 1.5, pad: 4.6 },
  xwide: { body: 2.3, label: 1.7, title: 5.2, eyebrow: 1.4, pad: 4.4 },
  strip: { body: 13, label: 9.5, title: 24, eyebrow: 7.5, pad: 6.5 },
}

/** Vertical banners are column-constrained, so they reference the width. */
const VERTICAL_STRIP: ClassScale = {
  body: 8,
  label: 6,
  title: 18,
  eyebrow: 5,
  pad: 6,
}

/** Absolute floors. Below these the poster is unreadable at any zoom. */
export const MIN_BODY_PX = 9
export const MIN_LABEL_PX = 7

const WIDE_CLASSES: RatioClass[] = ['landscape', 'wide', 'xwide']
const WIDE_MEAN_CAP = 1.6

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

/** Reference axis in px for a frame, per the regime table above. */
export function referenceAxis(frame: Frame): number {
  const { w, h, ratioClass, isHorizontal } = frame
  if (ratioClass === 'strip') {
    return isHorizontal ? h : w
  }
  if (WIDE_CLASSES.includes(ratioClass)) {
    const short = Math.min(w, h)
    const mean = Math.sqrt(w * h)
    return Math.min(Math.max(mean, short), short * WIDE_MEAN_CAP)
  }
  return w
}

export function typeScale(frame: Frame): TypeScale {
  const { ratioClass, isHorizontal } = frame
  const scale = ratioClass === 'strip' && !isHorizontal ? VERTICAL_STRIP : SCALES[ratioClass]
  const base = referenceAxis(frame)
  const pct = (v: number) => (base * v) / 100

  const body = Math.max(MIN_BODY_PX, round1(pct(scale.body)))
  const label = Math.max(MIN_LABEL_PX, round1(pct(scale.label)))

  return {
    body,
    label,
    sub: round1(body * 1.18),
    eyebrow: Math.max(label, round1(pct(scale.eyebrow))),
    title: round1(pct(scale.title)),
    cta: round1(body * 1.05),
    num: round1(pct(scale.title) * 1.25),
    pad: Math.max(4, round1(pct(scale.pad))),
    gap: Math.max(2, round1(pct(scale.pad) * 0.45)),
  }
}

/** True when a frame is too small for anything but the compact layouts. */
export function isTinyFrame(frame: Frame): boolean {
  return Math.min(frame.w, frame.h) < 120 || frame.w * frame.h < 60_000
}

/**
 * Minimum body size for a frame, used by the fit checker and the UI warning.
 * Proportional scaling means big canvases want big type; this is the floor at
 * the frame's own scale.
 */
export function bodyFloor(frame: Frame): number {
  const t = typeScale(frame)
  return Math.max(MIN_BODY_PX, t.body)
}
