import type { PosterLayout } from '../types'
import {
  bodyBlock,
  bulletsBlock,
  ctaBlock,
  dataRows,
  eyebrowBlock,
  footerBlock,
  has,
  imageSlot,
  logoSlot,
  optionalSlot,
  rule,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Stack: three horizontal bands - a thin top rail, the big middle statement,
 * a support band at the foot. The middle band may carry a narrow image strip,
 * which is why this layout works on every ratio class including banners.
 */
export const stack: PosterLayout = {
  id: 'stack',
  family: 'text',
  label: '上下分带',
  useFor: '传统广告分带结构，任何画幅都成立',
  slots: ['eyebrow', 'title', 'subtitle', 'body', 'bullets', 'data', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 20, maxLines: 1 },
    title: { maxChars: 20, maxLines: 2 },
    subtitle: { maxChars: 36, maxLines: 2 },
    body: { maxChars: 80, maxLines: 3 },
    bullets: { maxChars: 40, maxLines: 3 },
    data: { maxChars: 24, maxLines: 3 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 30, maxLines: 1 },
  },
  needs: { images: 0 },
  images: [
    { slot: 'strip', role: 'background', label: '横带图（可选）', required: false },
    { slot: 'logo', role: 'logo', label: '品牌 logo', required: false },
  ],
  classes: ['square', 'portrait', 'tall', 'xtall', 'landscape', 'wide', 'xwide', 'strip'],
  density: 'normal',
  // A text-led poster is carried by its headline, so let it fill the canvas.
  growTitle: true,
  css: `
.L-stack { display: grid; grid-template-rows: auto auto 1fr auto; padding: var(--pad); gap: var(--gap); }
.L-stack .st-rail { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-stack .st-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-stack .st-main { display: grid; gap: calc(var(--gap) * 0.6); align-content: center; }
.L-stack .st-main .t-title { text-wrap: balance; }
.L-stack .st-band { display: grid; grid-template-columns: 1fr auto; gap: calc(var(--gap) * 1.2); align-items: end; }
.L-stack .st-stripImg { width: 100%; height: calc(var(--fs-body) * 4.2); border-radius: var(--radius); }
.L-stack .st-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-stack.is-strip { grid-template-rows: 1fr; grid-template-columns: auto 1fr auto; align-items: center; }
.L-stack.is-strip .st-rail { flex-direction: column; align-items: flex-start; gap: calc(var(--gap) * 0.3); }
.L-stack.is-strip .st-main { grid-template-columns: auto 1fr; align-items: center; }
.L-stack.is-strip .st-band { display: none; }
`,
  render(ctx) {
    const { copy } = ctx
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'st-logo'))
    const strip = optionalSlot(ctx, 'strip', () => imageSlot(ctx, 'strip', { className: 'st-stripImg', placeholder: '' }))

    return `<div class="st-rail">${eyebrowBlock(ctx)}${logo}</div>
<div class="st-main">
${titleBlock(ctx)}
${has(copy, 'subtitle') ? rule(ctx) : ''}
${subtitleBlock(ctx, 2)}
</div>
<div class="st-band">
<div class="stack" style="gap:calc(var(--gap)*0.6)">
${bodyBlock(ctx, 2)}
${bulletsBlock(ctx, 3)}
${dataRows(ctx, 3)}
</div>
${strip}
</div>
<div class="st-foot">${ctaBlock(ctx)}${footerBlock(ctx)}</div>`
  },
}
