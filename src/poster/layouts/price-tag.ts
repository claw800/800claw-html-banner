import type { PosterLayout } from '../types'
import {
  bulletsBlock,
  ctaBlock,
  eyebrowBlock,
  footerBlock,
  has,
  imageSlot,
  logoSlot,
  optionalSlot,
  priceBlock,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Price tag: text column on the left, product picture on the right, price badge
 * straddling the seam between them.
 *
 * The earlier version floated the picture as an absolutely positioned block in the
 * bottom-right corner and let the text column run to 68%. Those two numbers
 * overlapped by 14%, so the headline sat on top of the photo, and the badge looked
 * like a sticker dropped in the corner rather than a price label.
 *
 * A real two-column grid fixes the overlap by construction, and putting the badge
 * on the column boundary gives it a job: it marks where text ends and product
 * begins.
 */
export const priceTag: PosterLayout = {
  id: 'price-tag',
  family: 'commerce',
  label: '价格角标',
  useFor: '促销、限时价，价格是主角之一',
  slots: ['eyebrow', 'title', 'subtitle', 'bullets', 'price', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 16, maxLines: 1 },
    title: { maxChars: 18, maxLines: 2 },
    subtitle: { maxChars: 28, maxLines: 1 },
    bullets: { maxChars: 36, maxLines: 3 },
    price: { maxChars: 12, maxLines: 1 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 24, maxLines: 1 },
  },
  needs: { images: 0, price: true },
  images: [
    { slot: 'product', role: 'product', label: '产品图（可选）', required: false },
    { slot: 'logo', role: 'logo', label: '品牌 logo', required: false },
  ],
  classes: ['square', 'portrait', 'tall', 'wide', 'strip'],
  density: 'normal',
  // The text column owns slightly more than half, so a grown headline still has
  // room to wrap into two lines without touching the badge.
  growTitle: true,
  titleLineHeight: 1.06,
  css: `
.L-price-tag .pt-grid {
  display: grid;
  height: 100%;
  /* Text 54 / picture 46. The text side is the wider one because the headline and
     the support copy both live there; the picture only has to read as a product
     shot, not carry the message. */
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  gap: calc(var(--gap) * 0.85) calc(var(--gap) * 1.1);
  padding: var(--pad);
  align-items: stretch;
}

.L-price-tag .pt-top {
  grid-column: 1 / -1;
  grid-row: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--gap);
}
.L-price-tag .pt-logo { width: calc(var(--fs-body) * 2.8); height: calc(var(--fs-body) * 0.95); }

.L-price-tag .pt-main {
  grid-column: 1;
  grid-row: 2;
  display: grid;
  align-content: center;
  gap: calc(var(--gap) * 0.5);
  min-width: 0;
  min-height: 0;
}

/* The picture cell owns one row only, so the badge anchored inside it cannot
   stretch the grid. Its position: relative is what the badge measures against. */
.L-price-tag .pt-media {
  grid-column: 2;
  grid-row: 2;
  position: relative;
  display: block;
  min-width: 0;
  min-height: 0;
}
.L-price-tag .pt-frame {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 0;
  border-radius: var(--radius);
  overflow: hidden;
}
.L-price-tag .pt-frame .img-slot { width: 100%; height: 100%; }

.L-price-tag .pt-foot {
  grid-column: 1;
  grid-row: 3;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--gap);
  min-width: 0;
}

/* The badge hangs off the picture's bottom-left corner, crossing into the text
   column. Anchoring it in the picture cell keeps the grid from growing to fit it,
   and the translate is what puts it on the seam. */
.L-price-tag .pt-tag {
  position: absolute;
  left: 0;
  bottom: 0;
  z-index: 2;
  translate: calc(var(--fs-body) * -1.4) calc(var(--fs-body) * 0.6);
  display: grid;
  gap: calc(var(--fs-body) * 0.2);
  justify-items: start;
  padding: calc(var(--fs-body) * 0.55) calc(var(--fs-body) * 0.95) calc(var(--fs-body) * 0.5)
    calc(var(--fs-body) * 1.15);
  background: var(--accent);
  color: var(--accent-on);
  border-radius: calc(var(--radius) * 0.5) var(--radius) var(--radius) calc(var(--radius) * 0.5);
  box-shadow: 0 calc(var(--fs-body) * 0.2) calc(var(--fs-body) * 0.5)
    color-mix(in srgb, var(--ink) 18%, transparent);
  /* Notched left edge, the shape of a hang tag. */
  clip-path: polygon(7% 0, 100% 0, 100% 100%, 7% 100%, 0 50%);
}

/* Price is sized from body type, not from the headline: the headline can grow to
   2.4x, and a badge that scaled with it would swallow the picture. */
.L-price-tag .pt-tag .price {
  color: var(--c-price, var(--accent-on));
  font-size: calc(var(--fs-body) * 3.1);
  font-weight: var(--num-weight);
  line-height: 1;
}
/* The badge inverts the page: its text sits on the accent fill, so the currency
   prefix defaults to the on-accent colour rather than the page accent. */
.L-price-tag .pt-tag .price__currency {
  color: var(--c-priceCurrency, var(--accent-on));
  font-size: calc(var(--fs-body) * 1.7);
  margin-right: 0.02em;
}
.L-price-tag .pt-tag .price__was {
  color: var(--c-priceWas, color-mix(in srgb, var(--accent-on) 74%, transparent));
  font-size: calc(var(--fs-body) * 1.05);
}
.L-price-tag .pt-tag .price__unit {
  color: var(--c-priceUnit, color-mix(in srgb, var(--accent-on) 88%, transparent));
  font-size: calc(var(--fs-body) * 0.95);
}
.L-price-tag .pt-tagNote {
  font-size: calc(var(--fs-body) * 0.8);
  color: var(--c-date, color-mix(in srgb, var(--accent-on) 88%, transparent));
  letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums;
}

/* No product picture: the picture column is dropped and the badge becomes an inline
   price row at the foot, so nothing hangs over empty space. */
.L-price-tag .pt-grid.is-solo { grid-template-columns: minmax(0, 1fr); }
.L-price-tag .pt-grid.is-solo .pt-main { grid-row: 2; }
.L-price-tag .pt-grid.is-solo .pt-foot { grid-row: 3; }
.L-price-tag .pt-grid.is-solo .pt-media {
  grid-column: 1;
  grid-row: 4;
  display: block;
  height: auto;
}
.L-price-tag .pt-grid.is-solo .pt-tag {
  position: static;
  translate: none;
  justify-self: start;
  clip-path: none;
  box-shadow: none;
}

/* Vertical canvases stack: text above, picture as a band below. A side-by-side
   split would leave the headline too narrow to be a headline. */
.L-price-tag .pt-grid.is-v {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto auto;
}
.L-price-tag .pt-grid.is-v .pt-main { grid-row: 2; align-content: start; }
.L-price-tag .pt-grid.is-v .pt-media { grid-column: 1; grid-row: 3; min-height: 0; height: 34%; }
.L-price-tag .pt-grid.is-v .pt-foot { grid-row: 4; }
.L-price-tag .pt-grid.is-v .pt-tag {
  left: auto;
  right: 0;
  translate: calc(var(--fs-body) * -0.6) calc(var(--fs-body) * -0.4);
}

/* Banners: one row, no picture, badge pinned right. */
.L-price-tag .pt-grid.is-strip {
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: 1fr;
  align-items: center;
}
.L-price-tag .pt-grid.is-strip .pt-top { display: none; }
.L-price-tag .pt-grid.is-strip .pt-main { grid-column: 1; grid-row: 1; align-content: center; }
.L-price-tag .pt-grid.is-strip .pt-foot { display: none; }
/* The picture cell stays in the grid but collapses to zero, and the badge inside it
   becomes a static block that the second column sizes. */
.L-price-tag .pt-grid.is-strip .pt-media {
  grid-column: 2;
  grid-row: 1;
  display: block;
  width: auto;
  height: auto;
  align-self: center;
}
.L-price-tag .pt-grid.is-strip .pt-frame { display: none; }
.L-price-tag .pt-grid.is-strip .pt-tag {
  position: static;
  translate: none;
  justify-self: end;
  clip-path: none;
  box-shadow: none;
  padding: calc(var(--fs-body) * 0.5) calc(var(--fs-body) * 0.9);
}
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'pt-logo'))
    const hasProduct = Boolean(ctx.assets.product)
    const media = optionalSlot(ctx, 'product', () =>
      imageSlot(ctx, 'product', { className: 'pt-frame', placeholder: '产品图' }),
    )
    const tag = priceBlock(ctx)
    // A side-by-side split needs width. On a vertical canvas the headline would be
    // squeezed into a narrow column, so the grid stacks instead. Square counts as
    // wide enough: 1:1 has plenty of horizontal room for two columns.
    const { ratioClass, isHorizontal } = ctx.frame
    const stacks = !isHorizontal && ratioClass !== 'square'
    const modifiers = [
      hasProduct ? '' : 'is-solo',
      ratioClass === 'strip' ? 'is-strip' : '',
      stacks ? 'is-v' : '',
    ].filter(Boolean)
    const gridClass = ['pt-grid', ...modifiers].join(' ')
    const badge = `<div class="pt-tag">${tag}${
      has(ctx.copy, 'date') ? `<span class="pt-tagNote">${ctx.copy.date}</span>` : ''
    }</div>`

    // The badge lives inside the picture cell so it can anchor to that corner and
    // translate across the seam. On a banner the picture cell is hidden and the
    // badge is repositioned into flow by the `is-strip` rules, so it is emitted in
    // both branches rather than duplicated.
    return `<div class="${gridClass}">
<div class="pt-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="pt-main">
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? subtitleBlock(ctx, 1) : ''}
${bulletsBlock(ctx, 3)}
</div>
<div class="pt-media">${media}${badge}</div>
<div class="pt-foot">${ctaBlock(ctx)}${footerBlock(ctx)}</div>
</div>`
  },
}
