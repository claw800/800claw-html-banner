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
  rule,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Hero center: one axis, three steps. Eyebrow, title, subtitle stack on the
 * optical centre; support copy and signature sit at the foot. Works with no
 * image, which is why it is the default for announcements and slogans.
 */
export const heroCenter: PosterLayout = {
  id: 'hero-center',
  family: 'text',
  label: '中轴主视觉',
  useFor: '公告、Slogan、课程标题等纯文字场合',
  slots: ['eyebrow', 'title', 'subtitle', 'body', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 18, maxLines: 1 },
    title: { maxChars: 22, maxLines: 3 },
    subtitle: { maxChars: 40, maxLines: 2 },
    body: { maxChars: 90, maxLines: 3 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 30, maxLines: 1 },
  },
  needs: { images: 0 },
  images: [
    { slot: 'logo', role: 'logo', label: '品牌 logo', required: false },
    { slot: 'hero', role: 'background', label: '配图（可选）', required: false },
  ],
  classes: ['square', 'portrait', 'tall', 'landscape', 'wide', 'xwide', 'strip'],
  density: 'airy',
  // A text-led poster is carried by its headline, so let it fill the canvas.
  growTitle: true,
  css: `
.L-hero-center { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; padding: var(--pad); gap: var(--gap); }
.L-hero-center .hc-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-hero-center .hc-logo { width: calc(var(--fs-body) * 3.2); height: calc(var(--fs-body) * 1.1); }
/* min-height: 0 lets this track actually shrink. Without it the middle band keeps
   its content height, so a grown headline pushes the footer off the canvas instead
   of fitting inside the band. */
.L-hero-center .hc-mid { display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; gap: calc(var(--gap) * 0.9); min-height: 0; }
/* A grown headline must wrap inside the column rather than run past it. Without
   the explicit width a long line simply overflows horizontally and the growth
   pass reads that as "cannot grow", which is why wrapping used to look like the
   type shrinking. */
.L-hero-center .hc-mid .t-title { text-wrap: balance; width: 92%; max-width: 92%; overflow-wrap: anywhere; }
.L-hero-center .hc-mid .t-sub { max-width: 74%; }
.L-hero-center .hc-foot { display: grid; gap: calc(var(--gap) * 0.7); justify-items: center; text-align: center; }
.L-hero-center .hc-foot .t-body { max-width: 70%; }
.L-hero-center .hc-rule { width: 18%; border-top-color: var(--accent); border-top-width: max(2px, calc(var(--fs-body) * 0.06)); }
.L-hero-center.is-strip { grid-template-rows: 1fr; grid-template-columns: auto 1fr auto; align-items: center; }
.L-hero-center.is-strip .hc-top { flex-direction: column; align-items: flex-start; }
.L-hero-center.is-strip .hc-mid { align-items: flex-start; text-align: left; }
.L-hero-center.is-strip .hc-mid .t-title { max-width: 100%; }
.L-hero-center.is-strip .hc-foot { justify-items: end; text-align: right; }
.L-hero-center.is-strip .hc-foot .t-body { display: none; }

/* Optional image band above the headline. Text-only layouts declare no required
   image, so without this there would be no well to drop one into - the user's
   "no way to put an image on the canvas". It only appears once bound or while
   slot outlines are revealed.

   The band is sized from the canvas height, not from body type: a fixed
   6.4 x body band took 22% of a 459px cover, which starved the headline of the
   room the growth pass needs and pinned it at 37px. A share of the canvas leaves
   the headline its budget, and the cap keeps the band from dominating tall
   canvases. */
.L-hero-center .hc-media {
  width: 100%;
  height: min(calc(var(--h) * 0.16), calc(var(--fs-body) * 6.4));
  border-radius: var(--radius);
}
.L-hero-center .hc-mid.has-media { justify-content: flex-start; }
`,
  render(ctx) {
    const { copy } = ctx
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', ''))
    const head = [eyebrowBlock(ctx), logo]
      .filter(Boolean)
      .reduce((acc, cur) => acc + cur, '')
    // The optional image band appears once an image is bound, or while slot
    // outlines are on. Rendering it unconditionally would put an empty box on
    // every finished poster.
    const media = optionalSlot(ctx, 'hero', () =>
      imageSlot(ctx, 'hero', { className: 'hc-media', placeholder: '配图（可选）' }),
    )

    return `<div class="hc-top">${head || '<span></span>'}</div>
<div class="hc-mid${media ? ' has-media' : ''}">
${media}
${titleBlock(ctx)}
${has(copy, 'subtitle') ? rule(ctx, 'hc-rule') : ''}
${subtitleBlock(ctx, 2)}
</div>
<div class="hc-foot">
${bodyBlock(ctx, 3)}
${ctaBlock(ctx)}
${footerBlock(ctx)}
</div>`
  },
}
