import type { BrandAsset, CopyModel, RenderCtx } from './types'

export function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function nl2br(value: string): string {
  return esc(value).replace(/\r?\n/g, '<br>')
}

/**
 * Render display copy with accent spans.
 *
 * `[AI]` in the source becomes `<span class="t-accent">AI</span>`, letting one
 * heading mix the ink colour with the theme accent - the pattern every reference
 * cover uses ("让人人都能把[AI]用起来"). Square brackets are the marker because
 * Chinese display copy rarely needs them literally.
 *
 * Escaping happens first so the markup cannot be injected, then the escaped text
 * is split on the marker. An unclosed `[` stays literal rather than swallowing
 * the rest of the heading.
 */
export function accentMarkup(value: string): string {
  const escaped = esc(value)
  return escaped.replace(/\[([^\][]*)\]/g, (_match, inner: string) => {
    if (!inner.trim()) return _match
    return `<span class="t-accent">${inner}</span>`
  })
}

/** Strip accent markers so character counters measure the words a reader sees. */
export function stripAccentMarkers(value: string): string {
  return value.replace(/[[\]]/g, '')
}

/** Accent markup plus soft line breaks, for multi-line headings. */
export function accentNl2br(value: string): string {
  return accentMarkup(value).replace(/\r?\n/g, '<br>')
}

export function has(copy: CopyModel, key: keyof CopyModel): boolean {
  const v = copy[key]
  if (Array.isArray(v)) return v.length > 0
  if (typeof v === 'string') return v.trim().length > 0
  if (v && typeof v === 'object') return Object.values(v).some((x) => String(x).trim().length > 0)
  return false
}

export function hasPrice(copy: CopyModel): boolean {
  // Same tolerance as `priceBlock`: the record may come from a saved or imported
  // project that predates the currency field.
  return typeof copy.price?.value === 'string' && copy.price.value.trim().length > 0
}

/** Clamp by character count without breaking the string mid-word. */
export function clampChars(value: string, max: number): string {
  if (value.length <= max) return value
  return value.slice(0, Math.max(0, max - 1)).trimEnd() + '…'
}

/**
 * Image well. Renders a bound asset or a labelled placeholder, so an empty slot
 * is visibly empty rather than silently collapsing the composition.
 */
export function imageSlot(
  ctx: RenderCtx,
  slot: string,
  opts: {
    role?: BrandAsset['role']
    className?: string
    placeholder: string
    contain?: boolean
    /** A CSS declaration list, e.g. `width:100%`. Never markup. */
    style?: string
  },
): string {
  const id = ctx.assets[slot]
  const asset = id ? ctx.assetById(id) : undefined
  const classes = [
    'img-slot',
    opts.role ? `img-slot--${opts.role}` : '',
    opts.contain ? 'img-slot--contain' : '',
    asset ? '' : 'img-slot--empty',
    opts.className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  // Guard against markup being passed as a style. Every logo call site once passed
  // `'class="fb-logo"'` here, which produced `style="class="fb-logo""`. The browser
  // truncated it at the first quote and left `style="class="`, so the class never
  // applied and the well fell back to a normal grid child - a full-width band across
  // the bottom of the canvas. It shipped in 21 layouts because the failure is silent
  // in every check that does not render, and it is invisible in exports, which do
  // not render optional wells at all.
  if (opts.style && /=/.test(opts.style) && /[<"]/.test(opts.style)) {
    throw new Error(
      `imageSlot("${slot}"): style looks like markup (${opts.style}). Pass a class name in \`className\`, or a declaration list here.`,
    )
  }

  const style = opts.style ? ` style="${opts.style}"` : ''
  if (!asset) {
    return `<div class="${classes}" data-slot="${esc(slot)}" data-bound="false" data-placeholder="${esc(
      opts.placeholder,
    )}"${style}></div>`
  }
  return `<div class="${classes}" data-slot="${esc(slot)}" data-bound="true"${style}><img src="${asset.dataUrl}" alt="${esc(
    asset.name,
  )}" /></div>`
}

/**
 * Slot visibility helper for optional image wells.
 *
 * Every layout used to write `ctx.assets.logo ? logoSlot(...) : ''`, which means
 * an unfilled optional slot vanished from the poster entirely - leaving the user
 * with no clickable target and the "需要 1 张图片" warning with nowhere to act.
 *
 * Optional slots now always render a placeholder so there is always an entry
 * point. Logos are the exception: a "LOGO" box in every header is visual noise on
 * a finished poster, so a logo well only appears once bound, unless slot outlines
 * are switched on.
 */
export function optionalSlot(
  ctx: RenderCtx,
  slot: string,
  render: () => string,
  opts: { alwaysEmpty?: boolean } = {},
): string {
  const bound = Boolean(ctx.assets[slot])
  if (bound) return render()
  if (opts.alwaysEmpty || ctx.showSlots) return render()
  return ''
}

/** Logo well: always contain, never crop a mark. */
export function logoSlot(
  ctx: RenderCtx,
  slot: string,
  placeholder = 'LOGO',
  className = '',
): string {
  return imageSlot(ctx, slot, { role: 'logo', placeholder, contain: true, className })
}

export function titleBlock(ctx: RenderCtx, className = 't-title'): string {
  const { copy } = ctx
  if (!has(copy, 'title')) return ''
  return `<h1 class="${className}">${ctx.accentMarkup(copy.title).replace(/\r?\n/g, '<br>')}</h1>`
}

export function eyebrowBlock(ctx: RenderCtx): string {
  if (!has(ctx.copy, 'eyebrow')) return ''
  return `<div class="t-eyebrow">${esc(ctx.copy.eyebrow)}</div>`
}

export function subtitleBlock(ctx: RenderCtx, maxLines = 2): string {
  if (!has(ctx.copy, 'subtitle')) return ''
  return `<p class="t-sub clamp-${maxLines}">${nl2br(ctx.copy.subtitle)}</p>`
}

export function bodyBlock(ctx: RenderCtx, maxLines = 4): string {
  if (!has(ctx.copy, 'body')) return ''
  return `<p class="t-body clamp-${maxLines}">${nl2br(ctx.copy.body)}</p>`
}

export function ctaBlock(ctx: RenderCtx, ghost = false): string {
  if (!has(ctx.copy, 'cta')) return ''
  return `<span class="t-cta${ghost ? ' t-cta--ghost' : ''}">${esc(ctx.copy.cta)}</span>`
}

export function footerBlock(ctx: RenderCtx): string {
  if (!has(ctx.copy, 'footer')) return ''
  return `<div class="sign">${esc(ctx.copy.footer)}</div>`
}

/**
 * Normalise a possibly-incomplete price record.
 *
 * `restore()` migrates saved state, but a poster can also arrive through an
 * imported project JSON or a preset, so the renderer cannot assume the record is
 * complete. Reading through this keeps a missing field from becoming `undefined`
 * and crashing a `.trim()` further down.
 */
function readPrice(price: Partial<CopyModel['price']> | undefined): CopyModel['price'] {
  return {
    currency: typeof price?.currency === 'string' ? price.currency : '¥',
    value: typeof price?.value === 'string' ? price.value : '',
    unit: typeof price?.unit === 'string' ? price.unit : '',
    was: typeof price?.was === 'string' ? price.was : '',
  }
}

export function priceBlock(ctx: RenderCtx, cls = ''): string {
  const price = readPrice(ctx.copy.price)
  if (!price.value.trim()) return ''
  // The symbol is its own slot: it is edited separately and has its own colour, so
  // a user can sell in USD without touching the number, and can tint the symbol
  // differently from the figure when the theme calls for it.
  const currency = price.currency.trim()
    ? `<span class="price__currency">${esc(price.currency)}</span>`
    : ''
  const was = price.was.trim()
    ? `<span class="price__was">${esc(price.was)}</span>`
    : ''
  const unit = price.unit.trim() ? `<span class="price__unit">${esc(price.unit)}</span>` : ''
  return `<div class="price ${cls}">${was}${currency}<span class="price__value">${esc(
    price.value,
  )}</span>${unit}</div>`
}

export function bulletsBlock(ctx: RenderCtx, limit = 5): string {
  const items = ctx.copy.bullets.filter((b) => b.trim()).slice(0, limit)
  if (!items.length) return ''
  return `<ul class="bullets">${items.map((b) => `<li><span>${esc(b)}</span></li>`).join('')}</ul>`
}

export function dataRows(ctx: RenderCtx, limit = 4): string {
  const rows = ctx.copy.data.filter((d) => d.value.trim() || d.label.trim()).slice(0, limit)
  if (!rows.length) return ''
  return rows
    .map(
      (d) =>
        `<div class="data-row"><span class="data-row__value">${esc(
          d.value,
        )}</span><span class="t-label">${esc(d.label)}</span></div>`,
    )
    .join('')
}

export interface DataItem {
  value: string
  label: string
  /** Trailing token after the label, e.g. "次" or "%". Empty when absent. */
  unit: string
}

/**
 * Splits a data entry into value / label / unit. A value like "12 次" or "3.5%"
 * yields a separate unit so layouts can style it smaller without the user
 * having to fill a fourth field.
 */
export function dataItems(ctx: RenderCtx, limit = 4): DataItem[] {
  return ctx.copy.data
    .filter((d) => d.value.trim() || d.label.trim())
    .slice(0, limit)
    .map((d) => {
      const raw = d.value.trim()
      const match = raw.match(/^(.*?)\s*([%‰次天条人分元个件道题页台步千万元]+)$/)
      if (match && match[1]) {
        return { value: match[1], label: d.label, unit: match[2] }
      }
      return { value: raw, label: d.label, unit: '' }
    })
}

/** Thin rule; `dashed` follows the theme's rule token. */
export function rule(ctx: RenderCtx, extra = ''): string {
  const dashed = ctx.theme.tokens.rule === 'dashed' ? ' hair--dashed' : ''
  return `<hr class="hair${dashed}${extra ? ' ' + extra : ''}" />`
}

/** Corner label used by magazine-ish layouts. */
export function issueLine(text: string): string {
  if (!text.trim()) return ''
  return `<div class="t-label">${esc(text)}</div>`
}
