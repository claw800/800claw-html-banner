import type { Frame, PosterLayout } from '../poster/types'
import type { AppState } from './state'
import { unavailableReason } from '../poster/registry'
import { has } from '../poster/primitives'

/**
 * Score layouts against the current copy and canvas. The score is deliberately
 * explainable: each term is a reason a human would give, and the UI shows the
 * top three together with that reason.
 */
export function recommend(
  state: AppState,
  frame: Frame,
  imageCount: number,
  hasPrice: boolean,
  layouts: PosterLayout[],
): string[] {
  const copy = state.copy
  const titleLen = copy.title.trim().length
  const bodyLen = copy.body.trim().length
  const bulletCount = copy.bullets.filter((b) => b.trim()).length
  const dataCount = copy.data.filter((d) => d.value.trim() || d.label.trim()).length
  const isBanner = frame.ratioClass === 'strip'
  const isWide = frame.ratioClass === 'wide' || frame.ratioClass === 'xwide'

  const scored: { id: string; score: number }[] = []

  for (const layout of layouts) {
    // Only the canvas shape rules a layout out. A missing image lowers the score
    // instead of hiding the layout: the user picks the structure first, then fills
    // the wells it provides.
    if (unavailableReason(layout, frame.ratioClass)) continue

    let score = 0
    // Fit of the class: layouts that explicitly claim this class score base.
    score += 10

    if (layout.id === state.layoutId) score += 1.5

    // Copy-shape fit.
    if (layout.slots.includes('data') && dataCount >= 3) score += 6
    if (layout.slots.includes('data') && dataCount === 0) score -= 6
    if (layout.slots.includes('bullets') && bulletCount >= 3) score += 4
    if (layout.slots.includes('bullets') && bulletCount === 0) score -= 4
    if (layout.slots.includes('body') && bodyLen >= 90) score += 4
    if (layout.slots.includes('body') && bodyLen < 30) score -= 3
    if (layout.needs.images && imageCount > 0) score += 5
    if (layout.needs.price && hasPrice) score += 6
    if (layout.slots.includes('price') && !hasPrice) score -= 2
    if (layout.slots.includes('date') && copy.date.trim()) score += 3

    // Canvas-shape fit: a 30-character title does not fit a 728x90 banner, and a
    // hero statement has no business in a 1:4 strip.
    if (isBanner && layout.density === 'airy') score -= 5
    if (isBanner && layout.id === 'stack') score += 4
    if (isWide && layout.family === 'typographic') score += 2
    if (frame.ratioClass === 'square' && layout.family === 'commerce') score += 2
    if (frame.ratioClass === 'portrait' && layout.family === 'image') score += 2

    // Title length: long titles prefer stacked or editorial structures.
    if (titleLen > 18 && ['stack', 'editorial', 'manifest'].includes(layout.id)) score += 3
    if (titleLen <= 10 && ['hero-center', 'quote', 'frame'].includes(layout.id)) score += 3

    // Penalise layouts whose optional slots are all empty: they will render with
    // conspicuous holes.
    const filled = layout.slots.filter((s) => has(copy, s as keyof typeof copy)).length
    score += filled * 0.6

    scored.push({ id: layout.id, score })
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, 3).map((s) => s.id)
}
