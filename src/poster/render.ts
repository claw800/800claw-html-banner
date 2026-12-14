import type { BrandAsset, ColorRole, Frame, PosterLayout, RenderCtx, Theme } from './types'
import { COLOR_ROLES, DEFAULT_ROLE_TOKEN } from './types'
import { typeScale } from '../ratios/typography'
import { mixHex, maxSafeRatio } from '../themes/color'
import { accentMarkup } from './primitives'
import { mergeEdgeFrame, type EdgeFrame } from '../app/state'

const GRADIENT_MIN_BODY_CONTRAST = 5.2
const GRADIENT_MIN_ON_ACCENT_CONTRAST = 4.5
const GRADIENT_USABLE = 0.9

export function gradientStops(theme: Theme): {
  bgFrom: string
  bgMid: string
  bgTo: string
  actionFrom: string
  actionTo: string
} {
  const { paper, accent, ink, accent_on: accentOn } = theme.tokens
  const bgRatio = maxSafeRatio(paper, accent, ink, GRADIENT_MIN_BODY_CONTRAST) * GRADIENT_USABLE
  const actionRatio = maxSafeRatio(accent, ink, accentOn, GRADIENT_MIN_ON_ACCENT_CONTRAST) * 0.62
  return {
    bgFrom: mixHex(paper, accent, bgRatio * 0.1),
    bgMid: mixHex(paper, accent, bgRatio * 0.34),
    bgTo: mixHex(paper, accent, bgRatio * 0.82),
    actionFrom: accent,
    actionTo: mixHex(accent, ink, actionRatio),
  }
}

/** Theme tokens resolved to CSS custom properties. */
export function themeVars(theme: Theme): string {
  const grad = gradientStops(theme)
  const tracking = theme.type.title_tracking ?? 0
  // Font families are quoted with single quotes, not double: this string is
  // written into a `style="..."` attribute by the review sheet, and an inner
  // double quote would terminate the attribute there.
  const family = (name: string, fallback: string) =>
    `'${name}','Noto Sans SC','HarmonyOS Sans SC','Microsoft YaHei',${fallback}`
  return [
    `--paper:${theme.tokens.paper}`,
    `--ink:${theme.tokens.ink}`,
    `--muted:${theme.tokens.muted}`,
    `--accent:${theme.tokens.accent}`,
    `--accent-soft:${theme.tokens.accent_soft}`,
    `--accent-on:${theme.tokens.accent_on}`,
    `--line:${theme.tokens.line}`,
    `--radius:${theme.tokens.radius}`,
    `--font-display:${family(theme.fonts.display, 'sans-serif')}`,
    `--font-body:${family(theme.fonts.body, 'sans-serif')}`,
    `--lh:${theme.type.line_height}`,
    `--display-weight:${theme.type.display_weight}`,
    `--num-weight:${theme.type.num_weight}`,
    `--title-tracking:${tracking}em`,
    `--grad-bg-from:${grad.bgFrom}`,
    `--grad-bg-mid:${grad.bgMid}`,
    `--grad-bg-to:${grad.bgTo}`,
    `--grad-action-from:${grad.actionFrom}`,
    `--grad-action-to:${grad.actionTo}`,
  ].join(';')
}

/**
 * Frame size variables.
 *
 * `fit` is the auto-fit multiplier: every type and spacing value is scaled by it
 * so a crowded layout on a small canvas shrinks proportionally instead of
 * spilling past the edge. Layouts therefore never hand-tune for canvases; the
 * runtime resolves the one number that matters. 1 = authored size.
 *
 * `grow` scales only the headline, and only upward. A text-led poster is meant to
 * be carried by its title, so when the canvas has room the headline expands into
 * it instead of leaving a dead band. The two multipliers compose: `grow` is
 * searched first (fill the space), then `fit` shrinks the whole composition if it
 * still does not fit.
 *
 * The read floors are applied *after* the multiplier. Scaling first and flooring
 * after is what keeps a 320x50 banner legible: the answer there is fewer elements
 * (autoFit drops them), never 5px text.
 */
export function frameVars(frame: Frame, fit = 1, grow = 1): string {
  const t = typeScale(frame)
  const f = Math.max(0.7, Math.min(1.35, fit))
  const g = Math.max(1, Math.min(2.4, grow))
  const px = (n: number) => `${Math.round(n * f * 10) / 10}px`
  const typePx = (n: number, floor: number) =>
    `${Math.round(Math.max(floor, n * f) * 10) / 10}px`
  // The headline takes both multipliers; everything else takes `fit` only.
  const titlePx = Math.round(t.title * f * g * 10) / 10
  const numPx = Math.round(t.num * f * g * 10) / 10
  return [
    `--fs-body:${typePx(t.body, 9)}`,
    `--fs-label:${typePx(t.label, 7)}`,
    `--fs-sub:${typePx(t.sub, 10)}`,
    `--fs-eyebrow:${typePx(t.eyebrow, 7)}`,
    `--fs-title:${titlePx}px`,
    `--fs-cta:${typePx(t.cta, 9)}`,
    `--fs-num:${numPx}px`,
    `--pad:${px(t.pad)}`,
    `--gap:${px(t.gap)}`,
    `--fit:${f}`,
    `--grow:${g}`,
    `--w:${frame.w}px`,
    `--h:${frame.h}px`,
  ].join(';')
}

/** Ratio-class modifier classes a layout may branch on. */
export function classModifiers(frame: Frame): string {
  const parts = [frame.ratioClass, frame.isHorizontal ? 'h' : 'v']
  if (frame.ratioClass === 'strip') parts.push('strip')
  return parts
    .filter((p, i, arr) => arr.indexOf(p) === i)
    .map((p) => `is-${p}`)
    .join(' ')
}

/** Headline line-height, resolved per layout with a safe default. */
export function titleLineHeightVar(layout: PosterLayout): string {
  return `--title-lh:${layout.titleLineHeight ?? 1.08}`
}

/**
 * Resolve every text colour role to a concrete hex value.
 *
 * Three layers, later wins:
 *   1. the theme token the role defaults to (`title -> ink`)
 *   2. a layout override (`duotone` paints its title in `paper`)
 *   3. an explicit user override from the colour picker
 *
 * Keeping this out of CSS is what makes user overrides possible at all: a layout
 * rule like `.t-title { color: var(--paper) }` would outrank an inline custom
 * property, so the precedence has to be decided here and emitted as variables.
 */
export function resolveTextColors(
  theme: Theme,
  layout: PosterLayout,
  overrides: Partial<Record<ColorRole, string>> = {},
): Record<ColorRole, string> {
  const out = {} as Record<ColorRole, string>
  for (const role of COLOR_ROLES) {
    const user = overrides[role]
    if (user) {
      out[role] = user
      continue
    }
    const layoutToken = layout.textColors?.[role]
    const token = layoutToken ?? DEFAULT_ROLE_TOKEN[role]
    out[role] = theme.tokens[token]
  }
  return out
}

/** Text colour roles as CSS custom properties. */
export function textColorVars(colors: Record<ColorRole, string>): string {
  return COLOR_ROLES.map((role) => `--c-${role}:${colors[role]}`).join(';')
}

export interface RenderInput {
  layout: PosterLayout
  theme: Theme
  copy: import('./types').CopyModel
  frame: Frame
  assets: Record<string, string>
  assetById: (id: string) => BrandAsset | undefined
  /** Extra decor classes from the theme plus per-layout needs. */
  extraClasses?: string
  /** Render optional empty image wells so they are clickable in the editor. */
  showSlots?: boolean
  /** Per-role colour overrides from the picker. Absent role = follow theme. */
  colorOverrides?: Partial<Record<ColorRole, string>>
  /** Inset stroke. Absent or disabled draws nothing. */
  edgeFrame?: EdgeFrame
}

/**
 * Compose a full poster body. Returns inner HTML only - the frame element and
 * its variable block are owned by the preview/export host so both paths render
 * byte-identical markup.
 */
export function renderPoster(input: RenderInput): { html: string; classes: string } {
  const ctx: RenderCtx = {
    copy: input.copy,
    theme: input.theme,
    assets: input.assets,
    assetById: input.assetById,
    frame: input.frame,
    type: typeScale(input.frame),
    showSlots: input.showSlots ?? false,
    accentMarkup,
  }
  const body = input.layout.render(ctx)
  const decor = input.theme.decor.map((d) => `has-${d}`).join(' ')
  // A layout whose required picture is unbound needs an empty-state hook on the
  // root: the styles that hide the scrim live outside the layout's own subtree
  // scope. Derived here so every caller gets it without passing a flag.
  const needsImage = (input.layout.needs.images ?? 0) !== 0 || input.layout.images.some((i) => i.required)
  const unbound = needsImage && !input.layout.images.some((i) => input.assets[i.slot])
  const classes = [
    'poster',
    `L-${input.layout.id}`,
    classModifiers(input.frame),
    decor,
    unbound ? 'is-empty' : '',
    input.extraClasses ?? '',
  ]
    .filter(Boolean)
    .join(' ')
  return { html: body + edgeOverlay(input.edgeFrame), classes }
}

/** One overlay node, or nothing when the stroke is off. */
function edgeOverlay(edge: EdgeFrame | undefined): string {
  const frame = mergeEdgeFrame(edge)
  if (!frame.enabled) return ''
  const style = [
    `--edge-inset:${frame.inset}px`,
    `--edge-thickness:${frame.thickness}px`,
    `--edge-radius:${frame.radius}px`,
    `--edge-color:${frame.color}`,
  ].join(';')
  return `<div class="poster-edge" style="${style}" aria-hidden="true"></div>`
}
