import type { PosterLayout } from '../types'
import {
  bodyBlock,
  ctaBlock,
  eyebrowBlock,
  footerBlock,
  has,
  imageSlot,
  logoSlot,
  optionalSlot,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Cover headline: the WeChat-cover composition.
 *
 * A 45/55 split with the picture on the heavier side, and a headline that owns
 * the text column. This is the layout the reference covers use: type is the main
 * event, the illustration sits beside it, and the headline is allowed to grow
 * until it fills the column (`growTitle`).
 *
 * With no picture the text column takes the full width, so the same layout still
 * works for a text-only announcement.
 */
export const coverHeadline: PosterLayout = {
  id: 'cover-headline',
  family: 'text',
  label: '封面标题',
  useFor: '公众号封面、横幅主视觉，超大标题 + 侧栏插图',
  slots: ['eyebrow', 'title', 'subtitle', 'body', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 22, maxLines: 1 },
    // Longer than other text layouts: the whole point is a multi-line headline.
    title: { maxChars: 30, maxLines: 3 },
    subtitle: { maxChars: 36, maxLines: 2 },
    body: { maxChars: 90, maxLines: 2 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 28, maxLines: 1 },
  },
  needs: { images: 0 },
  images: [
    { slot: 'hero', role: 'product', label: '主图（可选）', required: false },
    { slot: 'logo', role: 'logo', label: '品牌 logo', required: false },
  ],
  classes: ['square', 'portrait', 'landscape', 'wide', 'xwide'],
  density: 'normal',
  growTitle: true,
  titleLineHeight: 1.04,
  css: `
/* Text 45 / picture 55 - the mirror of \`split\`, because a cover is built around
   the illustration and the type sits beside it. */
.L-cover-headline .ch-grid {
  display: grid;
  grid-template-columns: 45fr 55fr;
  gap: calc(var(--gap) * 1.1);
  height: 100%;
  padding: var(--pad);
  align-items: stretch;
}
.L-cover-headline .ch-text {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: calc(var(--gap) * 0.7);
  min-width: 0;
}
.L-cover-headline .ch-top {
  display: flex;
  align-items: center;
  gap: var(--gap);
}
.L-cover-headline .ch-logo { width: calc(var(--fs-body) * 3.2); height: calc(var(--fs-body) * 1.05); }
.L-cover-headline .ch-head { display: grid; gap: calc(var(--gap) * 0.42); }
/* The headline carries the layout, so it gets display treatment rather than the
   default block margins: no clamp, tight leading, balanced wrapping. */
.L-cover-headline .ch-head .t-title {
  text-wrap: balance;
  margin: 0;
}
.L-cover-headline .ch-media {
  min-height: 100%;
  border-radius: var(--radius);
  overflow: hidden;
}
.L-cover-headline .ch-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--gap);
  margin-top: calc(var(--gap) * 0.5);
}
.L-cover-headline .ch-rule {
  width: 16%;
  border-top: max(2px, calc(var(--fs-body) * 0.055)) solid var(--accent);
}

/* No picture bound: the text column takes the full canvas, so a text-only cover
   does not leave a dead 55% band. */
.L-cover-headline .ch-grid.is-textonly { grid-template-columns: 1fr; }
.L-cover-headline .ch-grid.is-textonly .ch-text { max-width: 84%; }

/* Narrow canvases stack: headline first, picture as a band beneath. */
.L-cover-headline .ch-grid.is-v {
  grid-template-columns: 1fr;
  grid-template-rows: 1fr auto;
}
.L-cover-headline .ch-grid.is-v .ch-media { min-height: 0; height: 36%; order: 2; }
.L-cover-headline .ch-grid.is-v .ch-text { order: 1; }

/* Extreme panoramas give the picture a little more room. */
.L-cover-headline .ch-grid.is-xwide { grid-template-columns: 42fr 58fr; }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'ch-logo'))
    const top = [eyebrowBlock(ctx), logo].filter(Boolean).reduce((a, b) => a + b, '')
    const media = optionalSlot(ctx, 'hero', () =>
      imageSlot(ctx, 'hero', { className: 'ch-media', placeholder: '主图' }),
    )
    // Without a picture the text column spans the canvas. Kept as a modifier on an
    // inner grid because a layout only returns its inner markup - it cannot set
    // classes on the poster root.
    const gridClass = ['ch-grid', ctx.assets.hero ? '' : 'is-textonly']
      .filter(Boolean)
      .join(' ')

    return `<div class="${gridClass}">
<div class="ch-text">
${top ? `<div class="ch-top">${top}</div>` : ''}
<div class="ch-head">
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? '<hr class="hair ch-rule" />' : ''}
${subtitleBlock(ctx, 2)}
</div>
${bodyBlock(ctx, 2)}
<div class="ch-foot">${ctaBlock(ctx)}${footerBlock(ctx)}</div>
</div>
${media}
</div>`
  },
}
