import type { PosterLayout } from '../types'
import {
  bulletsBlock,
  esc,
  eyebrowBlock,
  footerBlock,
  has,
  logoSlot,
  optionalSlot,
  priceBlock,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Coupon: the whole canvas is one ticket. A dashed tear line with two punched
 * semicircles separates the offer side from the entitlement side. Notches are
 * drawn as paper-coloured circles so they read as holes in the card.
 */
export const coupon: PosterLayout = {
  id: 'coupon',
  family: 'commerce',
  label: '票券撕口',
  useFor: '优惠券、邀请函、入场券',
  slots: ['eyebrow', 'title', 'subtitle', 'bullets', 'price', 'cta', 'footer', 'date'],
  limits: {
    eyebrow: { maxChars: 16, maxLines: 1 },
    title: { maxChars: 18, maxLines: 2 },
    subtitle: { maxChars: 30, maxLines: 2 },
    bullets: { maxChars: 40, maxLines: 3 },
    price: { maxChars: 12, maxLines: 1 },
    date: { maxChars: 20, maxLines: 1 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 24, maxLines: 1 },
  },
  needs: { images: 0 },
  images: [{ slot: 'logo', role: 'logo', label: '品牌 logo', required: false }],
  classes: ['square', 'landscape', 'wide', 'xwide'],
  density: 'normal',
  // The stub on the right is a fixed-width entitlement column; the headline still
  // owns the main half of the ticket.
  growTitle: true,
  css: `
.L-coupon { padding: calc(var(--pad) * 0.7); }
.L-coupon .cn-card {
  position: relative;
  height: 100%;
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0;
  background: var(--accent-soft);
  border-radius: var(--radius);
  overflow: hidden;
}
.L-coupon .cn-main { display: grid; grid-template-rows: auto 1fr auto; padding: calc(var(--pad) * 0.8); gap: calc(var(--gap) * 0.6); }
.L-coupon .cn-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-coupon .cn-logo { width: calc(var(--fs-body) * 2.8); height: calc(var(--fs-body) * 0.95); }
.L-coupon .cn-mid { display: grid; align-content: center; gap: calc(var(--gap) * 0.42); }
.L-coupon .cn-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
/* Tear line: dashed rule plus two punched notches. */
.L-coupon .cn-tear {
  position: relative;
  width: 0;
  border-left: max(1px, calc(var(--fs-body) * 0.05)) dashed color-mix(in srgb, var(--accent) 55%, transparent);
}
.L-coupon .cn-tear::before,
.L-coupon .cn-tear::after {
  content: '';
  position: absolute;
  left: 50%;
  translate: -50% 0;
  width: calc(var(--fs-body) * 1.5);
  height: calc(var(--fs-body) * 1.5);
  border-radius: 50%;
  background: var(--paper);
}
.L-coupon .cn-tear::before { top: calc(var(--fs-body) * -0.75); }
.L-coupon .cn-tear::after { bottom: calc(var(--fs-body) * -0.75); }
/* Stub: the entitlement half. */
.L-coupon .cn-stub {
  display: grid;
  align-content: center;
  justify-items: center;
  gap: calc(var(--fs-body) * 0.3);
  padding: calc(var(--pad) * 0.7);
  min-width: 26%;
  text-align: center;
}
.L-coupon .cn-stub .price { font-size: calc(var(--fs-title) * 0.78); color: var(--c-price, var(--accent)); }
.L-coupon .cn-stub .price__currency { color: var(--c-priceCurrency, currentColor); }
.L-coupon .cn-stub .price__was { color: var(--c-priceWas, var(--muted)); }
.L-coupon .cn-stub .price__unit { color: var(--c-priceUnit, currentColor); }
.L-coupon .cn-stub .t-cta { font-size: var(--fs-label); padding: calc(var(--fs-label) * 0.6) calc(var(--fs-label) * 1.1); }
.L-coupon .cn-date {
  font-size: var(--fs-label);
  color: var(--c-date, color-mix(in srgb, var(--accent) 78%, var(--ink)));
  letter-spacing: 0.06em;
  font-variant-numeric: tabular-nums;
}
.L-coupon .cn-bullets .bullets > li::before { border-radius: 0; }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'cn-logo'))
    const price = priceBlock(ctx)
    return `<div class="cn-card">
<div class="cn-main">
<div class="cn-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="cn-mid">
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? subtitleBlock(ctx, 2) : ''}
<div class="cn-bullets">${bulletsBlock(ctx, 3)}</div>
</div>
<div class="cn-foot">${footerBlock(ctx)}</div>
</div>
<div class="cn-tear"></div>
<div class="cn-stub">
${price || `<span class="t-label">${esc('权益')}</span>`}
${has(ctx.copy, 'date') ? `<span class="cn-date">${esc(ctx.copy.date)}</span>` : ''}
${has(ctx.copy, 'cta') ? `<span class="t-cta">${esc(ctx.copy.cta)}</span>` : ''}
</div>
</div>`
  },
}
