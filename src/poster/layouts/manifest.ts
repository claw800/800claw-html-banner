import type { PosterLayout } from '../types'
import {
  ctaBlock,
  esc,
  eyebrowBlock,
  footerBlock,
  has,
  logoSlot,
  optionalSlot,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Manifest: a statement followed by a numbered list of principles. The numbers
 * are real ordinals of a real list, not decorative 01/02/03 stamps on unrelated
 * copy - that distinction is what keeps this from reading as a template.
 */
export const manifest: PosterLayout = {
  id: 'manifest',
  family: 'typographic',
  label: '宣言清单',
  useFor: '卖点清单、品牌原则、方法论',
  slots: ['eyebrow', 'title', 'subtitle', 'bullets', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 18, maxLines: 1 },
    title: { maxChars: 20, maxLines: 2 },
    subtitle: { maxChars: 32, maxLines: 2 },
    bullets: { maxChars: 44, maxLines: 5 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 24, maxLines: 1 },
  },
  needs: { images: 0 },
  images: [{ slot: 'logo', role: 'logo', label: '品牌 logo', required: false }],
  classes: ['square', 'portrait', 'tall', 'xtall'],
  density: 'dense',
  css: `
.L-manifest { display: grid; grid-template-rows: auto auto 1fr auto; padding: var(--pad); gap: calc(var(--gap) * 0.85); }
.L-manifest .mf-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-manifest .mf-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-manifest .mf-head { display: grid; gap: calc(var(--gap) * 0.38); }
.L-manifest .mf-head .t-title { max-width: 88%; text-wrap: balance; }
.L-manifest .mf-list { display: grid; align-content: center; gap: 0; min-height: 0; }
.L-manifest .mf-item {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: calc(var(--fs-body) * 0.9);
  align-items: baseline;
  padding: calc(var(--fs-body) * 0.62) 0;
  border-top: max(1px, calc(var(--fs-body) * 0.026)) solid var(--line);
}
.L-manifest .mf-item:last-child { border-bottom: max(1px, calc(var(--fs-body) * 0.026)) solid var(--line); }
.L-manifest .mf-ord {
  font-family: var(--font-display);
  font-weight: var(--num-weight);
  font-size: calc(var(--fs-body) * 0.86);
  color: var(--accent);
  font-variant-numeric: tabular-nums;
  min-width: 1.2em;
}
.L-manifest .mf-text {
  font-family: var(--font-display);
  font-size: calc(var(--fs-body) * 1.22);
  line-height: 1.34;
  color: var(--ink);
  font-weight: 500;
}
.L-manifest .mf-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'mf-logo'))
    const items = ctx.copy.bullets.filter((b) => b.trim())
    const list = items.length
      ? items
          .map(
            (b, i) =>
              `<div class="mf-item"><span class="mf-ord">${String(i + 1).padStart(2, '0')}</span><span class="mf-text">${esc(
                b,
              )}</span></div>`,
          )
          .join('')
      : `<div class="mf-item"><span class="mf-ord">01</span><span class="mf-text">${esc(
          ctx.copy.body || '补充一条主张',
        )}</span></div>`

    return `<div class="mf-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="mf-head">
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? subtitleBlock(ctx, 2) : ''}
</div>
<div class="mf-list">${list}</div>
<div class="mf-foot">${ctaBlock(ctx)}${footerBlock(ctx)}</div>`
  },
}
