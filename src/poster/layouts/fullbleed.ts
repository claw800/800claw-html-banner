import type { PosterLayout } from '../types'
import {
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
 * Full bleed: the photo owns the canvas; type rides on it inside a scrim.
 * The scrim is one-directional because a full-canvas mask kills the photograph
 * - the fix for a busy photo is a quieter photo, not more opacity.
 */
export const fullbleed: PosterLayout = {
  id: 'fullbleed',
  family: 'image',
  label: '满版压字',
  useFor: '场景照、情绪主视觉；要求图有安静区',
  slots: ['eyebrow', 'title', 'subtitle', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 18, maxLines: 1 },
    // Same reasoning as `duotone`: the photo is the background, so the headline is
    // free to be the composition and needs a cover-sized budget.
    title: { maxChars: 24, maxLines: 3 },
    subtitle: { maxChars: 34, maxLines: 2 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 28, maxLines: 1 },
  },
  needs: { images: 1 },
  images: [
    { slot: 'hero', role: 'background', label: '背景大图', required: true },
    { slot: 'logo', role: 'logo', label: '品牌 logo', required: false },
  ],
  classes: ['square', 'portrait', 'tall', 'xtall', 'wide', 'strip'],
  density: 'airy',
  /**
   * Full-bleed type over one image is the reference-cover composition. Growth
   * applies for the same reason as `duotone`: with the picture as background,
   * nothing else can fill the canvas.
   */
  growTitle: true,
  titleLineHeight: 1.05,
  // Type rides on the photograph, so it is painted in the paper colour. Declared
  // as colours rather than CSS rules so the picker can override each role.
  textColors: {
    title: 'paper',
    titleAccent: 'accent',
    subtitle: 'paper',
    eyebrow: 'paper',
    footer: 'paper',
    cta: 'ink',
  },
  css: `
.L-fullbleed { display: grid; padding: 0; position: relative; }
.L-fullbleed .fb-media { position: absolute; inset: 0; z-index: 0; border-radius: 0; }
/* The well is absolutely positioned, so an empty one has no picture to give it
   height and would collapse to zero. It must fill the layer to stay clickable. */
.L-fullbleed .fb-media .img-slot { width: 100%; height: 100%; }
.L-fullbleed .fb-media::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    color-mix(in srgb, var(--ink) 78%, transparent) 0%,
    color-mix(in srgb, var(--ink) 42%, transparent) 34%,
    transparent 64%
  );
}
.L-fullbleed .fb-body {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  padding: var(--pad);
  gap: var(--gap);
}

/* Empty state: with no picture the media layer is nothing but a placeholder, so
   the scrim must go (it would paint over it) and the text layer must stop
   swallowing clicks, otherwise the well underneath can never be reached to choose
   an image. The is-empty class is set on the poster root by the renderer.

   The bed is dark because the type is declared in the paper colour: it is meant to
   sit on a photograph, so leaving the pale canvas showing would render white type
   on cream. A dark bed keeps the composition honest and keeps the headline legible
   before any picture is chosen.

   The well spans the whole canvas so the entire bed is clickable, which puts the
   border on the canvas edge where it reads as a frame rather than a drop target.
   The dashed marker is therefore an inner outline, offset inwards. */
.L-fullbleed.is-empty .fb-media { background: color-mix(in srgb, var(--ink) 90%, #000); }
.L-fullbleed.is-empty .fb-media::after { display: none; }
.L-fullbleed.is-empty .fb-body { pointer-events: none; }
.L-fullbleed.is-empty .fb-media .img-slot--empty {
  z-index: 2;
  background: transparent;
  border-color: transparent;
  outline: max(2px, calc(var(--fs-body) * 0.09)) dashed
    color-mix(in srgb, var(--paper) 62%, transparent);
  outline-offset: calc(var(--fs-body) * -1.15);
}
/* No label inside the well: the toolbar above the canvas names the slot and is
   always present, so a second floating label over the artwork only covered the
   picture being judged. The dashed outline still marks the well as clickable. */
.L-fullbleed.is-empty .fb-media .img-slot--empty::after { display: none; }
/* No in-canvas pill: the toolbar above the canvas carries a permanent, labelled
   control for this slot in both states, so a second trigger floating over the
   artwork was redundant and covered part of the picture being judged. */
.L-fullbleed.is-empty .fb-media .img-slot--empty:hover {
  background: color-mix(in srgb, var(--paper) 7%, transparent);
  outline-color: color-mix(in srgb, var(--paper) 82%, transparent);
}
.L-fullbleed.is-empty .fb-media .img-slot--empty:hover::after {
  background: color-mix(in srgb, var(--paper) 22%, transparent);
}
.L-fullbleed.is-empty .fb-body a,
.L-fullbleed.is-empty .fb-body button { pointer-events: auto; }
.L-fullbleed .fb-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-fullbleed .fb-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
/* Children keep their intrinsic width: a grid container otherwise stretches the
   inline-block CTA into a full-width bar, which reads as a broken layout rather
   than a button. The accent rule is explicitly left-aligned here, so the 14% width
   it carries is not stretched either. */
.L-fullbleed .fb-bottom {
  display: grid;
  gap: calc(var(--gap) * 0.65);
  align-content: end;
  justify-items: start;
}
.L-fullbleed .fb-rule {
  width: 14%;
  border-top: max(2px, calc(var(--fs-body) * 0.07)) solid var(--accent);
}
/* Horizontal banners keep one row and lift the scrim to the left. */
.L-fullbleed.is-strip { padding: 0; }
.L-fullbleed.is-strip .fb-body { grid-template-rows: 1fr; grid-template-columns: 1fr auto; align-items: center; }
.L-fullbleed.is-strip .fb-media::after {
  background: linear-gradient(
    to right,
    color-mix(in srgb, var(--ink) 76%, transparent) 0%,
    color-mix(in srgb, var(--ink) 34%, transparent) 46%,
    transparent 78%
  );
}
.L-fullbleed.is-strip .fb-bottom { align-content: center; }
.L-fullbleed.is-strip .fb-top { display: none; }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', '', 'fb-logo'))
    return `<div class="fb-media">${imageSlot(ctx, 'hero', {
      className: '',
      placeholder: '背景大图',
    })}</div>
<div class="fb-body">
<div class="fb-top">${eyebrowBlock(ctx)}${logo}</div>
<div></div>
<div class="fb-bottom">
<hr class="hair fb-rule" />
${titleBlock(ctx)}
${subtitleBlock(ctx, 2)}
${ctaBlock(ctx)}
${footerBlock(ctx)}
</div>
</div>`
  },
}
