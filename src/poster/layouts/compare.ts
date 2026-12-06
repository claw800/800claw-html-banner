import type { PosterLayout } from '../types'
import {
  bodyBlock,
  bulletsBlock,
  ctaBlock,
  eyebrowBlock,
  footerBlock,
  has,
  logoSlot,
  optionalSlot,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Compare: two panels meeting at a hairline. Left is the previous state, right
 * the current one. The split direction follows the canvas: side by side on
 * wide canvases, stacked on tall ones.
 */
export const compare: PosterLayout = {
  id: 'compare',
  family: 'data',
  label: '前后对比',
  useFor: '升级前后、效果对比、竞品对照',
  slots: ['eyebrow', 'title', 'subtitle', 'bullets', 'body', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 18, maxLines: 1 },
    title: { maxChars: 20, maxLines: 2 },
    subtitle: { maxChars: 28, maxLines: 2 },
    body: { maxChars: 60, maxLines: 3 },
    bullets: { maxChars: 40, maxLines: 6 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 26, maxLines: 1 },
  },
  needs: { images: 0 },
  images: [{ slot: 'logo', role: 'logo', label: '品牌 logo', required: false }],
  classes: ['square', 'landscape', 'wide'],
  density: 'normal',
  // The two panels are supporting evidence; the headline is still the entry point.
  growTitle: true,
  css: `
.L-compare { display: grid; grid-template-rows: auto auto 1fr auto; padding: var(--pad); gap: calc(var(--gap) * 0.8); }
.L-compare .cp-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-compare .cp-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-compare .cp-head { display: grid; gap: calc(var(--gap) * 0.4); }
.L-compare .cp-panels {
  display: grid;
  grid-template-columns: 1fr 1px 1fr;
  gap: calc(var(--gap) * 1.1);
  align-items: stretch;
  min-height: 0;
}
.L-compare .cp-div { background: var(--line); width: 100%; }
.L-compare .cp-panel { display: grid; align-content: start; gap: calc(var(--gap) * 0.5); min-width: 0; }
.L-compare .cp-tag {
  font-size: var(--fs-label);
  letter-spacing: 0.12em;
  color: var(--muted);
  font-weight: 600;
}
.L-compare .cp-panel--now .cp-tag { color: var(--accent); }
.L-compare .cp-panel--now .bullets > li { font-family: var(--font-display); font-weight: var(--num-weight); }
.L-compare .cp-panel--was { opacity: 0.86; }
.L-compare .cp-panel--was .bullets > li::before { background: var(--muted); border-radius: 0; }
.L-compare .cp-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
/* Tall canvases stack the panels so each one keeps a readable column width. */
.L-compare.is-v .cp-panels { grid-template-columns: 1fr; grid-template-rows: 1fr 1px 1fr; }
.L-compare.is-v .cp-div { height: 100%; width: 100%; }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'cp-logo'))
    const items = ctx.copy.bullets.filter((b) => b.trim())
    const mid = Math.ceil(items.length / 2)
    const was = items.slice(0, mid)
    const now = items.slice(mid)
    const list = (arr: string[]) =>
      arr.length
        ? `<ul class="bullets">${arr.map((b) => `<li><span>${b}</span></li>`).join('')}</ul>`
        : ''

    return `<div class="cp-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="cp-head">
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? subtitleBlock(ctx, 2) : ''}
</div>
<div class="cp-panels">
<div class="cp-panel cp-panel--was">
<div class="cp-tag">之前</div>
${list(was)}
${bodyBlock(ctx, 2)}
</div>
<div class="cp-div"></div>
<div class="cp-panel cp-panel--now">
<div class="cp-tag">现在</div>
${list(now)}
${bulletsBlock(ctx, 0)}
</div>
</div>
<div class="cp-foot">${ctaBlock(ctx)}${footerBlock(ctx)}</div>`
  },
}
