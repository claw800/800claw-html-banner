import type { PosterLayout } from '../types'
import {
  bulletsBlock,
  ctaBlock,
  esc,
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
 * Podium: the product stands on a plinth. Title above, price and CTA below the
 * plinth. This is the standard e-commerce hero solution, so the plinth is drawn
 * with theme tokens rather than an image, and the product keeps its aspect.
 */
export const podium: PosterLayout = {
  id: 'podium',
  family: 'commerce',
  label: '产品台座',
  useFor: '电商主图、单品促销、新品发布',
  slots: ['eyebrow', 'title', 'subtitle', 'bullets', 'price', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 16, maxLines: 1 },
    title: { maxChars: 16, maxLines: 2 },
    subtitle: { maxChars: 28, maxLines: 1 },
    bullets: { maxChars: 30, maxLines: 3 },
    price: { maxChars: 12, maxLines: 1 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 24, maxLines: 1 },
  },
  needs: { images: 1, price: true },
  images: [
    { slot: 'product', role: 'product', label: '产品图', required: true },
    { slot: 'logo', role: 'logo', label: '品牌 logo', required: false },
  ],
  classes: ['square', 'portrait'],
  density: 'normal',
  css: `
.L-podium { display: grid; grid-template-rows: auto auto 1fr auto; padding: var(--pad); gap: calc(var(--gap) * 0.7); }
.L-podium .pd-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-podium .pd-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-podium .pd-head { display: grid; gap: calc(var(--gap) * 0.3); text-align: center; justify-items: center; }
.L-podium .pd-head .t-title { text-wrap: balance; }
.L-podium .pd-stage { position: relative; display: grid; align-content: end; justify-items: center; min-height: 0; padding-bottom: calc(var(--fs-body) * 1.5); }
.L-podium .pd-product {
  width: 74%;
  height: 100%;
  max-height: 100%;
  z-index: 1;
  filter: drop-shadow(0 calc(var(--fs-body) * 0.5) calc(var(--fs-body) * 0.9)
    color-mix(in srgb, var(--ink) 22%, transparent));
}
.L-podium .pd-plinth {
  position: absolute;
  left: 50%;
  bottom: calc(var(--fs-body) * 0.95);
  translate: -50% 0;
  width: 82%;
  height: calc(var(--fs-body) * 1.5);
  border-radius: 50%;
  background: var(--accent-soft);
  box-shadow: inset 0 calc(var(--fs-body) * -0.18) 0 color-mix(in srgb, var(--accent) 22%, transparent);
  z-index: 0;
}
.L-podium .pd-plinth::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: calc(var(--fs-body) * -0.55);
  translate: -50% 0;
  width: 62%;
  height: calc(var(--fs-body) * 0.7);
  border-radius: 50%;
  background: color-mix(in srgb, var(--ink) 12%, transparent);
  filter: blur(calc(var(--fs-body) * 0.18));
}
.L-podium .pd-foot { display: grid; gap: calc(var(--gap) * 0.5); }
.L-podium .pd-priceRow { display: flex; align-items: baseline; justify-content: space-between; gap: var(--gap); }
.L-podium .price { font-size: var(--fs-title); }
.L-podium .pd-bullets { display: flex; justify-content: center; }
.L-podium .pd-bullets .bullets { grid-auto-flow: column; gap: calc(var(--fs-body) * 0.9); }
.L-podium .pd-end { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'pd-logo'))
    const price = priceBlock(ctx, 'pd-price')
    return `<div class="pd-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="pd-head">
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? subtitleBlock(ctx, 1) : ''}
</div>
<div class="pd-stage">
<div class="pd-plinth"></div>
${imageSlot(ctx, 'product', { role: 'product', className: 'pd-product', contain: true, placeholder: '产品图' })}
</div>
<div class="pd-foot">
<div class="pd-bullets">${bulletsBlock(ctx, 3)}</div>
<div class="pd-priceRow">${price || `<span class="t-label">${esc('价格')}</span>`}${ctaBlock(ctx)}</div>
<div class="pd-end">${footerBlock(ctx)}</div>
</div>`
  },
}
