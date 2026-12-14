import type { PosterLayout } from '../types'
import {
  bodyBlock,
  ctaBlock,
  eyebrowBlock,
  footerBlock,
  imageSlot,
  logoSlot,
  optionalSlot,
  rule,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Window: the picture sits inside a framed well with real margins around it,
 * and the title rides the bottom edge of that well. Safer than full bleed for
 * product shots with clean edges.
 */
export const windowLayout: PosterLayout = {
  id: 'window',
  family: 'image',
  label: '图窗浮卡',
  useFor: '产品图、场景图，标题压在图窗下沿',
  slots: ['eyebrow', 'title', 'subtitle', 'body', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 18, maxLines: 1 },
    title: { maxChars: 20, maxLines: 2 },
    subtitle: { maxChars: 36, maxLines: 2 },
    body: { maxChars: 70, maxLines: 2 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 28, maxLines: 1 },
  },
  needs: { images: 1 },
  images: [
    { slot: 'hero', role: 'product', label: '主图', required: true },
    { slot: 'logo', role: 'logo', label: '品牌 logo', required: false },
  ],
  classes: ['square', 'portrait', 'tall', 'landscape', 'wide'],
  density: 'normal',
  css: `
.L-window { display: grid; grid-template-rows: auto 1fr auto auto; padding: var(--pad); gap: calc(var(--gap) * 0.8); }
.L-window .wn-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-window .wn-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-window .wn-well { position: relative; border-radius: var(--radius); overflow: hidden; min-height: 0; }
.L-window .wn-well .img-slot { width: 100%; height: 100%; }
.L-window .wn-caption {
  position: absolute;
  inset: auto 0 0 0;
  padding: calc(var(--fs-body) * 0.95) calc(var(--fs-body) * 0.9) calc(var(--fs-body) * 0.8);
  background: linear-gradient(
    to top,
    color-mix(in srgb, var(--paper) 96%, transparent) 0%,
    color-mix(in srgb, var(--paper) 78%, transparent) 60%,
    transparent 100%
  );
  display: grid;
  gap: calc(var(--gap) * 0.28);
}
/* The caption sits on the picture, so the headline is deliberately smaller than a
   text-led layout would use - the photo is the subject here. 0.78 rather than the
   original 0.62: at 0.62 the title read as a caption label rather than a headline.
   Growth is still off for this layout because enlarging it would eat the window. */
.L-window .wn-caption .t-title { font-size: calc(var(--fs-title) * 0.78); line-height: 1.1; }
.L-window .wn-caption .t-sub { font-size: calc(var(--fs-sub) * 0.9); }
.L-window .wn-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); min-width: 0; }
/* On a banner the row has almost no room: drop the rule rather than let it squeeze
   the CTA and footer into wrapping. */
.L-window.is-strip .wn-foot .hair { display: none; }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'wn-logo'))
    return `<div class="wn-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="wn-well">
${imageSlot(ctx, 'hero', { className: '', placeholder: '主图' })}
<div class="wn-caption">
${titleBlock(ctx)}
${subtitleBlock(ctx, 1)}
</div>
</div>
${bodyBlock(ctx, 2)}
<div class="wn-foot">${rule(ctx)}${ctaBlock(ctx)}${footerBlock(ctx)}</div>`
  },
}
