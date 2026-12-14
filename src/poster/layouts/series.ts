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
 * Series: the canvas splits into 2-4 vertical panels, one promise each, like a
 * spread in a catalogue. Panel count follows bullet count so the grid is never
 * filled with invented content.
 */
export const series: PosterLayout = {
  id: 'series',
  family: 'typographic',
  label: '系列条带',
  useFor: '系列产品、多卖点、画册跨页',
  slots: ['eyebrow', 'title', 'subtitle', 'bullets', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 18, maxLines: 1 },
    title: { maxChars: 18, maxLines: 2 },
    subtitle: { maxChars: 30, maxLines: 1 },
    bullets: { maxChars: 30, maxLines: 4 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 24, maxLines: 1 },
  },
  needs: { images: 0 },
  images: [{ slot: 'logo', role: 'logo', label: '品牌 logo', required: false }],
  classes: ['square', 'landscape', 'wide', 'xwide'],
  density: 'normal',
  // The numbered panels are the detail; the headline is the entry point above them.
  growTitle: true,
  css: `
.L-series { display: grid; grid-template-rows: auto 1fr auto; padding: var(--pad); gap: calc(var(--gap) * 0.9); }
.L-series .sr-top { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--gap); }
/* The header stack is otherwise only as wide as its ink, so the eyebrow has the
   same zero-slack wrap on export as a masthead label. Let it fill the row. */
.L-series .sr-top > .stack { flex: 1 1 auto; min-width: 0; }
.L-series .sr-top .t-title { text-wrap: balance; }
.L-series .sr-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-series .sr-panels { display: grid; gap: calc(var(--gap) * 0.8); align-items: stretch; min-height: 0; }
.L-series .sr-panel {
  display: grid;
  grid-template-rows: auto 1fr;
  gap: calc(var(--gap) * 0.45);
  padding-top: calc(var(--fs-body) * 0.6);
  border-top: max(1px, calc(var(--fs-body) * 0.045)) solid var(--accent);
  min-width: 0;
}
.L-series .sr-ord {
  font-family: var(--font-display);
  font-weight: var(--num-weight);
  font-size: calc(var(--fs-body) * 0.8);
  color: var(--muted);
  letter-spacing: 0.14em;
  font-variant-numeric: tabular-nums;
}
.L-series .sr-text {
  font-family: var(--font-display);
  font-size: calc(var(--fs-body) * 1.16);
  line-height: 1.34;
  color: var(--ink);
  font-weight: 500;
}
.L-series .sr-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'sr-logo'))
    const items = ctx.copy.bullets.filter((b) => b.trim()).slice(0, 4)
    const list = items.length ? items : [ctx.copy.body].filter((b) => b.trim())
    const count = Math.max(2, Math.min(4, list.length))
    const panels = Array.from({ length: count }, (_, i) => {
      const text = list[i] ?? ''
      return `<div class="sr-panel"><span class="sr-ord">${String(i + 1).padStart(2, '0')}</span><span class="sr-text">${esc(
        text,
      )}</span></div>`
    }).join('')

    return `<div class="sr-top">
<div class="stack" style="gap:calc(var(--gap)*0.3)">
${eyebrowBlock(ctx)}
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? subtitleBlock(ctx, 1) : ''}
</div>
${logo}
</div>
<div class="sr-panels" style="grid-template-columns:repeat(${count},1fr)">${panels}</div>
<div class="sr-foot">${ctaBlock(ctx)}${footerBlock(ctx)}</div>`
  },
}
