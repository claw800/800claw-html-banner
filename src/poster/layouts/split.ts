import type { PosterLayout } from '../types'
import {
  bodyBlock,
  bulletsBlock,
  ctaBlock,
  eyebrowBlock,
  footerBlock,
  imageSlot,
  logoSlot,
  optionalSlot,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Split: 55/45 with the text column owning the larger share, and the picture
 * flipping to a top or bottom band on vertical canvases. The asymmetry is
 * deliberate - an even split reads as a table, not a poster.
 */
export const split: PosterLayout = {
  id: 'split',
  family: 'text',
  label: '左右分栏',
  useFor: '产品介绍、活动预告，一图一段话',
  slots: ['eyebrow', 'title', 'subtitle', 'body', 'bullets', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 16, maxLines: 1 },
    title: { maxChars: 18, maxLines: 2 },
    subtitle: { maxChars: 32, maxLines: 2 },
    body: { maxChars: 80, maxLines: 3 },
    bullets: { maxChars: 40, maxLines: 3 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 28, maxLines: 1 },
  },
  needs: { images: 1 },
  images: [
    { slot: 'hero', role: 'product', label: '主图', required: true },
    { slot: 'logo', role: 'logo', label: '品牌 logo', required: false },
  ],
  classes: ['square', 'portrait', 'tall', 'landscape', 'wide', 'xwide', 'strip'],
  density: 'normal',
  // A text-led poster is carried by its headline, so let it fill the canvas.
  growTitle: true,
  css: `
.L-split { display: grid; padding: var(--pad); gap: calc(var(--gap) * 1.4); align-items: stretch; }
.L-split { grid-template-columns: 55fr 45fr; }
.L-split .sp-text { display: flex; flex-direction: column; gap: calc(var(--gap) * 0.72); justify-content: center; min-width: 0; }
.L-split .sp-media { min-height: 100%; border-radius: var(--radius); }
.L-split .sp-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-split .sp-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-split .sp-foot { margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }

/* Vertical canvases stack: text first, picture as a band. */
.L-split.is-v { grid-template-columns: 1fr; grid-template-rows: 1fr auto; }
.L-split.is-v .sp-media { min-height: 0; height: 42%; order: 2; }
.L-split.is-v .sp-text { order: 1; }

/* Extreme panoramas keep one row and shrink the picture share. */
.L-split.is-xwide { grid-template-columns: 62fr 38fr; }
.L-split.is-strip { grid-template-columns: 58fr 42fr; gap: calc(var(--gap) * 0.9); }
.L-split.is-strip .sp-foot { display: none; }
`,
  render(ctx) {
    const media = imageSlot(ctx, 'hero', {
      className: 'sp-media',
      placeholder: '主图',
    })
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'sp-logo'))

    return `<div class="sp-text">
<div class="sp-top">${eyebrowBlock(ctx)}${logo}</div>
${titleBlock(ctx)}
${subtitleBlock(ctx, 2)}
${bodyBlock(ctx, 3)}
${bulletsBlock(ctx, 3)}
<div class="sp-foot">${ctaBlock(ctx)}${footerBlock(ctx)}</div>
</div>
${media}`
  },
}
