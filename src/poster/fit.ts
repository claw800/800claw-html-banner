import type { Frame } from '../poster/types'
import { frameVars } from '../poster/render'

/**
 * Resolve the auto-fit multiplier for a rendered poster.
 *
 * Twenty layouts times eight ratio classes is 160 shapes, and no hand-tuned type
 * scale survives all of them. Instead of authoring 160 variants, each layout is
 * authored once at a comfortable size and this pass adapts it.
 *
 * The order of remedies matters and mirrors how a designer would work: first try
 * a small type reduction, then remove optional content, and only then shrink
 * further. Shrinking type ahead of dropping decoration is what produces 6px text
 * on a banner - unreadable, but technically "fitting".
 */
export interface FitResult {
  /** Multiplier applied to every type and spacing value. 1 = authored size. */
  fit: number
  /**
   * Extra multiplier applied to the headline only, and only upward. 1 = authored
   * size. Present so the UI can report "标题放大 170%".
   */
  grow: number
  /** True when content still overflows even after dropping optional groups. */
  overflow: boolean
  /** Fraction of canvas height covered by content, 0..1. */
  coverage: number
  /** Longest unbroken empty band as a fraction of height, 0..1. */
  emptyBand: number
  /** How many optional slot groups were hidden to make the copy fit. */
  dropped: number
}

/**
 * Type-reduction steps tried before any content is dropped. Mild only: past this
 * the answer is fewer elements, not smaller text.
 */
const FIT_STEPS = [1, 0.94, 0.88, 0.82, 0.76, 0.7]

/**
 * Headline growth steps, searched *before* any shrinking.
 *
 * Without this the headline is frozen at `referenceAxis x fixed percentage`
 * regardless of how much room is left, which is why text-led covers read as
 * under-filled. Growing first answers the real question - "how large can this
 * headline be before it no longer fits?" - and only then does the shrink pass
 * guarantee nothing spills.
 */
const GROW_STEPS = [1, 1.15, 1.3, 1.5, 1.7, 1.95, 2.2, 2.4]

/** Never render text smaller than this fraction of the authored scale. */
export const MIN_FIT = 0.7

function measure(poster: HTMLElement): { overflowY: number; overflowX: number } {
  // A few px of subpixel rounding should not count as an overflow.
  return {
    overflowY: poster.scrollHeight - poster.clientHeight,
    overflowX: poster.scrollWidth - poster.clientWidth,
  }
}

function needsShrink(poster: HTMLElement): boolean {
  const { overflowY, overflowX } = measure(poster)
  if (overflowY > 1 || overflowX > 1) return true
  // A child box that ends past the poster's inner edge also counts: transforms
  // and absolute children can escape scrollHeight.
  const pr = poster.getBoundingClientRect()
  const scale = poster.clientHeight / (pr.height || 1)
  for (const el of poster.querySelectorAll('*')) {
    if (el.classList.contains('poster-edge')) continue
    const r = el.getBoundingClientRect()
    if (!r.height) continue
    if (r.height >= pr.height * 0.98) continue
    if ((r.bottom - pr.top) * scale > poster.clientHeight + 2) return true
    if ((r.right - pr.left) * scale > poster.clientWidth + 2) return true
  }
  return false
}

function coverageOf(poster: HTMLElement, frame: Frame): { coverage: number; emptyBand: number } {
  const pr = poster.getBoundingClientRect()
  if (!pr.height) return { coverage: 0, emptyBand: 1 }
  const scale = frame.h / pr.height
  const intervals: [number, number][] = []

  const walk = (node: Element): void => {
    for (const child of node.children) {
      const el = child as HTMLElement
      if (el.classList.contains('img-slot--empty')) continue
      if (el.classList.contains('poster-edge')) continue
      const r = el.getBoundingClientRect()
      if (!r.height) continue
      if (r.height >= pr.height * 0.98) continue
      const top = Math.max(0, (r.top - pr.top) * scale)
      const bottom = Math.min(frame.h, (r.bottom - pr.top) * scale)
      if (bottom > top) intervals.push([top, bottom])
      if (!el.matches('p, span, h1, h2, li, img, hr')) walk(el)
    }
  }
  walk(poster)
  if (!intervals.length) return { coverage: 0, emptyBand: 1 }

  intervals.sort((a, b) => a[0] - b[0])
  let band = intervals[0]![0]
  let cursor = intervals[0]![1]
  let covered = 0
  for (const [top, bottom] of intervals) {
    if (top > cursor) {
      band = Math.max(band, top - cursor)
      covered += bottom - top
      cursor = bottom
    } else {
      covered += Math.max(0, bottom - cursor)
      cursor = Math.max(cursor, bottom)
    }
  }
  band = Math.max(band, frame.h - cursor)
  return {
    coverage: Math.min(1, covered / frame.h),
    emptyBand: band / frame.h,
  }
}

function applyFit(poster: HTMLElement, frame: Frame, fit: number, grow = 1): void {
  const base = poster.style.cssText
  // Replace only the variable block that frameVars owns.
  const stripped = base.replace(/--fs-body:[^;]+;/g, '')
  const withoutVars = stripped
    .replace(/--fs-[a-z]+:[^;]+;/g, '')
    .replace(/--pad:[^;]+;/g, '')
    .replace(/--gap:[^;]+;/g, '')
    .replace(/--fit:[^;]+;/g, '')
    .replace(/--grow:[^;]+;/g, '')
  poster.style.cssText = `${withoutVars};${frameVars(frame, fit, grow)}`
}

/**
 * Optional slot groups that may be dropped when a canvas is too small to hold
 * the full composition. Order matters: the last thing to go is the title, the
 * first is supporting prose. This ladder is what makes a 728x90 banner work
 * without authoring a separate banner layout.
 */
const DEGRADE_ORDER = [
  '.t-body',
  '.bullets',
  '.sign',
  '.t-eyebrow',
  '.data-row',
  '.t-cta',
  '.t-sub',
  '.price',
] as const

/** Drop one optional group and report whether anything was actually removed. */
function degradeOnce(poster: HTMLElement): boolean {
  for (const selector of DEGRADE_ORDER) {
    const nodes = Array.from(poster.querySelectorAll<HTMLElement>(selector)).filter(
      (el) => !el.dataset.degraded,
    )
    if (!nodes.length) continue
    for (const el of nodes) {
      el.style.display = 'none'
      el.dataset.degraded = 'true'
    }
    return true
  }
  return false
}

/**
 * Find the largest headline growth that fits, or 1 when the layout does not opt
 * in or nothing can grow.
 *
 * The scan is upward and monotonic in practice: past the ceiling each extra step
 * only adds height. The first step that overflows therefore ends the search.
 *
 * Wrapping is expected and allowed here. A long headline that grows until it
 * takes three lines is the desired outcome - the reference covers are two lines
 * of very large type, not one small line. What must not happen is the headline
 * pushing *other* content out of the canvas, which `needsShrink` reports as a
 * real overflow.
 */
function findGrow(poster: HTMLElement, frame: Frame, growTitle: boolean): number {
  if (!growTitle) return 1
  let best = 1
  for (const step of GROW_STEPS) {
    applyFit(poster, frame, 1, step)
    void poster.offsetHeight
    if (needsShrink(poster)) break
    best = step
  }
  // Leave the DOM at the winning step rather than wherever the scan stopped: the
  // last probe was an overflowing one, and callers measure again afterwards.
  applyFit(poster, frame, 1, best)
  void poster.offsetHeight
  return best
}

/**
 * Refine the growth once the shrink pass has settled on a `fit`.
 *
 * `findGrow` measures at `fit = 1`, which is the right question only while the
 * whole composition fits. If shrinking later reduces `fit`, every type value
 * shrinks too - so the headline may now afford a larger `grow` than the earlier
 * probe allowed. Re-scanning at the final `fit` is what stops a wrapped headline
 * from ending up needlessly small.
 */
function refineGrow(poster: HTMLElement, frame: Frame, fit: number, growTitle: boolean): number {
  if (!growTitle) return 1
  let best = 1
  for (const step of GROW_STEPS) {
    applyFit(poster, frame, fit, step)
    void poster.offsetHeight
    if (needsShrink(poster)) break
    best = step
  }
  applyFit(poster, frame, fit, best)
  void poster.offsetHeight
  return best
}

/**
 * Grow the headline as far as it can go while keeping the rest of the
 * composition intact.
 *
 * When a bigger headline forces the block to wrap past the canvas, the previous
 * implementation simply stopped - which is why a title that wrapped also looked
 * smaller. Here the growth is retried after letting the layout shed its optional
 * groups (prose, bullets, eyebrow), so a cover can trade supporting copy for a
 * genuinely large headline instead of shrinking the headline to keep the copy.
 */
function findGrowWithRelief(poster: HTMLElement, frame: Frame, growTitle: boolean): number {
  if (!growTitle) return 1
  // Growth never trades content away. Dropping copy to buy a larger headline
  // produces a poster that lost information to gain type size, and it made the
  // intact case worse (the shrink pass then had less room, not more). The headline
  // grows into whatever space the composition already leaves.
  return findGrow(poster, frame, growTitle)
}

/** How many optional groups the growth pass already removed. */
function countDegraded(poster: HTMLElement): number {
  return poster.querySelectorAll<HTMLElement>('[data-degraded]').length
}

export function autoFit(poster: HTMLElement, frame: Frame, growTitle = false): FitResult {
  // Reset any previous degradation so this is idempotent.
  for (const el of poster.querySelectorAll<HTMLElement>('[data-degraded]')) {
    el.style.display = ''
    delete el.dataset.degraded
  }

  // Phase 1: let the headline fill the room it has. Only text-led layouts opt in,
  // so an image-led poster behaves exactly as before.
  let grow = findGrowWithRelief(poster, frame, growTitle)
  let dropped = countDegraded(poster)

  applyFit(poster, frame, 1, grow)
  void poster.offsetHeight

  if (!needsShrink(poster)) {
    const m = coverageOf(poster, frame)
    return {
      fit: 1,
      grow,
      overflow: false,
      coverage: m.coverage,
      emptyBand: m.emptyBand,
      dropped,
    }
  }

  // Phase 2: shrink at the chosen growth. Walk down: try each type step at the
  // current content level, and if none holds, drop one optional group and start
  // again from the top step.
  let extraDrops = 0
  let fit = 0

  for (;;) {
    for (const step of FIT_STEPS) {
      applyFit(poster, frame, step, grow)
      void poster.offsetHeight
      if (!needsShrink(poster)) {
        fit = step
        break
      }
    }
    if (fit) break
    if (!degradeOnce(poster)) break
    extraDrops += 1
  }

  if (!fit) {
    // Even a title-only composition does not fit: the copy is genuinely too long
    // for this canvas. Report it so the UI can say so instead of lying.
    applyFit(poster, frame, MIN_FIT, 1)
    void poster.offsetHeight
    const m = coverageOf(poster, frame)
    return {
      fit: MIN_FIT,
      grow: 1,
      overflow: true,
      coverage: m.coverage,
      emptyBand: m.emptyBand,
      dropped: dropped + extraDrops,
    }
  }

  // Phase 3: at the settled `fit`, the headline may afford more growth than the
  // phase-1 probe allowed (it measured at fit = 1). Re-scan and keep whichever is
  // larger, then re-apply so the DOM matches the reported numbers.
  const refined = refineGrow(poster, frame, fit, growTitle)
  if (refined > grow) grow = refined
  applyFit(poster, frame, fit, grow)
  void poster.offsetHeight

  const m = coverageOf(poster, frame)
  return {
    fit,
    grow,
    overflow: false,
    coverage: m.coverage,
    emptyBand: m.emptyBand,
    dropped: dropped + extraDrops,
  }
}

/** Re-apply a known fit without searching (used by the contact sheet). */
export function setFit(poster: HTMLElement, frame: Frame, fit: number, grow = 1): void {
  applyFit(poster, frame, fit, grow)
  void poster.offsetHeight
}
