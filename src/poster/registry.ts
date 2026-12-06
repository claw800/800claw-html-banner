import type { PosterLayout, RatioClass } from './types'
import { heroCenter } from './layouts/hero-center'
import { split } from './layouts/split'
import { stack } from './layouts/stack'
import { editorial } from './layouts/editorial'
import { coverHeadline } from './layouts/cover-headline'
import { fullbleed } from './layouts/fullbleed'
import { plainCenter, plainLeft, plainRight } from './layouts/plain'
import { windowLayout } from './layouts/window'
import { mosaic } from './layouts/mosaic'
import { duotone } from './layouts/duotone'
import { kpi } from './layouts/kpi'
import { ledger } from './layouts/ledger'
import { compare } from './layouts/compare'
import { timeline } from './layouts/timeline'
import { podium } from './layouts/podium'
import { priceTag } from './layouts/price-tag'
import { coupon } from './layouts/coupon'
import { eventLayout } from './layouts/event'
import { quote } from './layouts/quote'
import { manifest } from './layouts/manifest'
import { frame } from './layouts/frame'
import { series } from './layouts/series'

/**
 * Layout order is the order the right rail shows, grouped by family.
 *
 * The image-led family comes first because a picture-led poster is the fastest way
 * to something presentable: drop one photo and the composition is already complete.
 * Within it the order is fixed by how much the layout alters the photo - the three
 * plain variants leave it untouched, then the two treatments that paint over it,
 * then the two that put it in a box.
 */
export const LAYOUTS: PosterLayout[] = [
  // 图像主导: untouched photo first, then treatments, then framed pictures
  plainLeft,
  plainRight,
  plainCenter,
  fullbleed,
  duotone,
  mosaic,
  windowLayout,
  // 文字主导
  heroCenter,
  coverHeadline,
  split,
  stack,
  editorial,
  // 数字与证据
  kpi,
  ledger,
  compare,
  timeline,
  // 转化与电商
  podium,
  priceTag,
  coupon,
  eventLayout,
  // 版式语法
  quote,
  manifest,
  frame,
  series,
]

export const FAMILIES: {
  id: PosterLayout['family']
  label: string
  note: string
}[] = [
  { id: 'image', label: '图像主导', note: '需要照片，图说话' },
  { id: 'text', label: '文字主导', note: '无图也成立，最通用' },
  { id: 'data', label: '数字与证据', note: '参数、对比、时间线' },
  { id: 'commerce', label: '转化与电商', note: '台座、价签、票券、倒计时' },
  { id: 'typographic', label: '版式语法', note: '金句、宣言、画框、系列' },
]

export const DEFAULT_LAYOUT_ID = 'hero-center'

export function findLayout(id: string): PosterLayout {
  return LAYOUTS.find((l) => l.id === id) ?? (LAYOUTS[0] as PosterLayout)
}

export function layoutsFor(ratioClass: RatioClass): PosterLayout[] {
  return LAYOUTS.filter((l) => l.classes.includes(ratioClass))
}

/**
 * Hard block: a layout is only truly unavailable when the canvas shape does not
 * suit it. Any layout can be designed into any ratio it declares.
 */
export function unavailableReason(layout: PosterLayout, ratioClass: RatioClass): string | null {
  if (!layout.classes.includes(ratioClass)) {
    return `当前画幅（${ratioClass}）不在该版式的适用范围`
  }
  return null
}

/**
 * Soft hint: what the layout wants but does not have yet.
 *
 * This is deliberately NOT a block. Refusing to select a layout until an image
 * exists creates a deadlock - you need the layout's wells to place the image, and
 * you need the image to select the layout. The hint is shown next to the layout
 * instead, and the empty wells it renders are the entry point.
 */
export function layoutHint(
  layout: PosterLayout,
  imageCount: number,
  hasPriceValue: boolean,
): string | null {
  const need = layout.needs.images ?? 0
  if (need === 1 && imageCount < 1) return '还缺 1 张图片'
  if (need === 2 && imageCount < 2) return `还缺 ${need - imageCount} 张图片`
  if (need === 'many' && imageCount < 3) return '还缺 3 张以上图片'
  if (layout.needs.price && !hasPriceValue) return '还缺价格'
  return null
}

/** First layout id that works for this canvas, preferring the current one. */
export function nearestLayout(current: string, ratioClass: RatioClass): string {
  const cur = LAYOUTS.find((l) => l.id === current)
  if (cur && !unavailableReason(cur, ratioClass)) return cur.id
  const sameFamily = LAYOUTS.find(
    (l) => l.family === cur?.family && !unavailableReason(l, ratioClass),
  )
  if (sameFamily) return sameFamily.id
  const any = LAYOUTS.find((l) => !unavailableReason(l, ratioClass))
  return any?.id ?? DEFAULT_LAYOUT_ID
}
