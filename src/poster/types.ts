/** Ratio families a layout is designed for. Derived from width/height. */
export type RatioClass =
  | 'square'
  | 'portrait'
  | 'tall'
  | 'xtall'
  | 'landscape'
  | 'wide'
  | 'xwide'
  | 'strip'

export type RatioGroup = 'social' | 'commerce' | 'web' | 'print' | 'universal'

/** A built-in canvas preset. Adding a canvas means adding one row here. */
export interface RatioPreset {
  id: string
  label: string
  group: RatioGroup
  w: number
  h: number
  note: string
  /**
   * Exact print pixel size at 300dpi. Print presets are authored at 96dpi CSS px
   * (A4 = 794x1123) because that is what the browser lays out; the real output is
   * stored here rather than derived, since 794 * 3.125 rounds to 2481x3509 while
   * A4 at 300dpi is exactly 2480x3508.
   */
  exportSize?: { w: number; h: number }
}

export type SlotId =
  | 'eyebrow'
  | 'title'
  | 'subtitle'
  | 'body'
  | 'bullets'
  | 'data'
  | 'cta'
  | 'footer'
  | 'price'
  | 'date'

export interface CopyModel {
  eyebrow: string
  title: string
  subtitle: string
  body: string
  bullets: string[]
  data: { value: string; label: string }[]
  cta: string
  footer: string
  price: { currency: string; value: string; unit: string; was: string }
  date: string
}

export type AssetRole = 'logo' | 'ip' | 'product' | 'background'

/**
 * A text colour slot a poster can address independently.
 *
 * These are roles, not tokens: a layout may point a role at a different theme
 * token (a full-bleed layout paints its title in `paper`), and the user may
 * override any role with an arbitrary colour.
 */
export type ColorRole =
  | 'eyebrow'
  | 'title'
  | 'titleAccent'
  | 'subtitle'
  | 'body'
  | 'cta'
  | 'footer'
  | 'bullets'
  | 'data'
  | 'price'
  | 'priceCurrency'
  | 'priceWas'
  | 'priceUnit'
  | 'date'

export const COLOR_ROLES: ColorRole[] = [
  'eyebrow',
  'title',
  'titleAccent',
  'subtitle',
  'body',
  'cta',
  'footer',
  'bullets',
  'data',
  'price',
  'priceCurrency',
  'priceWas',
  'priceUnit',
  'date',
]

/** Which theme token each role falls back to when nothing overrides it. */
export const DEFAULT_ROLE_TOKEN: Record<ColorRole, keyof ThemeTokens> = {
  eyebrow: 'muted',
  title: 'ink',
  titleAccent: 'accent',
  subtitle: 'ink',
  body: 'muted',
  cta: 'accent_on',
  footer: 'muted',
  bullets: 'ink',
  data: 'ink',
  price: 'accent',
  priceCurrency: 'accent',
  priceWas: 'muted',
  priceUnit: 'accent',
  date: 'muted',
}

export interface BrandAsset {
  id: string
  role: AssetRole
  name: string
  dataUrl: string
  w: number
  h: number
  hasAlpha: boolean
}

/** Assignment of brand assets to a layout's named image slots. */
export type AssetMap = Record<string, string>

export interface ImageSlot {
  /** Slot key used in markup and in AssetMap. */
  slot: string
  role: AssetRole
  label: string
  required: boolean
}

export interface ThemeTokens {
  paper: string
  ink: string
  muted: string
  accent: string
  accent_soft: string
  accent_on: string
  line: string
  radius: string
  rule: 'solid' | 'dashed' | 'hairline'
  header_style: string
}

export interface ThemeType {
  body_pt: number
  headline_pt: number
  poster_headline_px: number
  line_height: number
  display_weight: number
  num_weight: number
  /** Positive tracking (em) applied to display type. */
  title_tracking?: number
}

export type ImageTreatment = 'none' | 'duotone' | 'vignette' | 'paper'

export interface Theme {
  id: string
  tier: 'default' | 'extended'
  order: number
  group?: 'industry' | 'visual'
  label: { 'zh-CN': string; en: string }
  note: string
  use_for: string
  fonts: { display: string; body: string }
  tokens: ThemeTokens
  decor: string[]
  type: ThemeType
  image_treatment?: ImageTreatment
}

export type Family = 'text' | 'image' | 'data' | 'commerce' | 'typographic'

export interface Limit {
  maxChars: number
  maxLines: number
}

export interface Needs {
  images?: 0 | 1 | 2 | 'many'
  data?: number
  price?: boolean
}

export interface Frame {
  presetId: string
  w: number
  h: number
  ratioClass: RatioClass
  isHorizontal: boolean
}

/** Per-class type scale, in px, resolved for a concrete frame. */
export interface TypeScale {
  body: number
  label: number
  sub: number
  eyebrow: number
  title: number
  cta: number
  num: number
  pad: number
  gap: number
}

export interface RenderCtx {
  copy: CopyModel
  theme: Theme
  /** slot -> asset id */
  assets: AssetMap
  assetById: (id: string) => BrandAsset | undefined
  frame: Frame
  type: TypeScale
  /** When true, optional empty image wells are rendered so they can be clicked. */
  showSlots?: boolean
  /**
   * Escape and mark up accent spans in display copy. `[AI]` becomes a span
   * painted with the theme accent, so one heading can mix two colours without a
   * rich-text editor. Always used for the title; layouts may use it elsewhere.
   */
  accentMarkup: (text: string) => string
}

export interface PosterLayout {
  id: string
  family: Family
  label: string
  useFor: string
  slots: SlotId[]
  limits: Partial<Record<SlotId, Limit>>
  needs: Needs
  images: ImageSlot[]
  classes: RatioClass[]
  density: 'airy' | 'normal' | 'dense'
  /**
   * Allow the headline to grow past its base size until it fills the space it
   * has. Only text-led layouts opt in: an image-led poster is composed around the
   * picture, so a runaway headline would fight it.
   */
  growTitle?: boolean
  /**
   * Headline line-height. Reference covers set display type near 1.0-1.05, much
   * tighter than the 1.08 used for body-adjacent headings.
   */
  titleLineHeight?: number
  /**
   * Layout-specific text colours, by role. Wins over the theme default, and loses
   * to an explicit user override. Declaring colours here instead of writing
   * `color:` overrides in the layout CSS is what keeps them overridable: a CSS
   * rule would outrank an inline custom property.
   */
  textColors?: Partial<Record<ColorRole, keyof ThemeTokens>>
  css: string
  render(ctx: RenderCtx): string
}
