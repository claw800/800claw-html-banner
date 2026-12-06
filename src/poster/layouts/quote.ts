import type { PosterLayout } from '../types'
import {
  bodyBlock,
  esc,
  footerBlock,
  has,
  logoSlot,
  optionalSlot,
  rule,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Quote: one statement, huge, with attribution underneath. The only layout
 * that deliberately allows a large empty band - the whitespace is the point -
 * so it carries three anchors (eyebrow, rule, attribution) to keep the void
 * from reading as missing content.
 */
export const quote: PosterLayout = {
  id: 'quote',
  family: 'typographic',
  label: '金句',
  useFor: '品牌主张、用户证言，一句话海报',
  slots: ['eyebrow', 'title', 'subtitle', 'body', 'footer'],
  limits: {
    eyebrow: { maxChars: 18, maxLines: 1 },
    title: { maxChars: 30, maxLines: 3 },
    subtitle: { maxChars: 34, maxLines: 2 },
    body: { maxChars: 50, maxLines: 2 },
    footer: { maxChars: 24, maxLines: 1 },
  },
  needs: { images: 0 },
  images: [{ slot: 'logo', role: 'logo', label: '品牌 logo', required: false }],
  classes: ['square', 'portrait', 'tall', 'landscape'],
  density: 'airy',
  css: `
.L-quote { display: grid; grid-template-rows: auto 1fr auto; padding: calc(var(--pad) * 1.15); gap: var(--gap); }
.L-quote .qt-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-quote .qt-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-quote .qt-mid { display: grid; align-content: center; gap: calc(var(--gap) * 0.7); }
.L-quote .qt-mark {
  font-family: var(--font-display);
  font-size: calc(var(--fs-title) * 1.5);
  line-height: 0.6;
  color: var(--accent);
  opacity: 0.5;
  user-select: none;
}
.L-quote .qt-said .t-title {
  font-size: calc(var(--fs-title) * 1.06);
  line-height: 1.22;
  font-weight: var(--display-weight);
  text-wrap: balance;
}
.L-quote .qt-attr { display: grid; gap: calc(var(--fs-body) * 0.3); }
.L-quote .qt-source { font-size: var(--fs-label); color: var(--muted); letter-spacing: 0.08em; }
.L-quote .qt-foot { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--gap); }
.L-quote .qt-footRight { display: grid; justify-items: end; gap: calc(var(--fs-body) * 0.3); }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'qt-logo'))
    return `<div class="qt-top">${ctx.copy.eyebrow ? `<div class="t-eyebrow">${esc(ctx.copy.eyebrow)}</div>` : '<span></span>'}${logo}</div>
<div class="qt-mid">
<div class="qt-mark">“</div>
<div class="qt-said">${titleBlock(ctx)}</div>
<div class="qt-attr">
${rule(ctx)}
${has(ctx.copy, 'subtitle') ? `<div class="qt-source">${esc(ctx.copy.subtitle)}</div>` : ''}
${bodyBlock(ctx, 2)}
</div>
</div>
<div class="qt-foot">${footerBlock(ctx)}${subtitleBlock(ctx, 1)}</div>`
  },
}
