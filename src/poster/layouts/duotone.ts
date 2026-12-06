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
 * Duotone: the photograph is pushed into the accent hue and multiplied over the
 * paper, then large type sits on top. Strongest brand-voice layout, so it
 * assumes the image tolerates losing its original colour.
 */
export const duotone: PosterLayout = {
  id: 'duotone',
  family: 'image',
  label: '单色叠印',
  useFor: '品牌主视觉 KV，强调调性而非细节',
  slots: ['eyebrow', 'title', 'subtitle', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 18, maxLines: 1 },
    // A full-bleed background leaves the type to carry the composition, so this
    // budget matches the cover layouts rather than the image-led ones.
    title: { maxChars: 24, maxLines: 3 },
    subtitle: { maxChars: 34, maxLines: 2 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 26, maxLines: 1 },
  },
  needs: { images: 1 },
  images: [
    { slot: 'hero', role: 'background', label: '主视觉图', required: true },
    { slot: 'logo', role: 'logo', label: '品牌 logo', required: false },
  ],
  classes: ['square', 'landscape', 'wide', 'xwide'],
  density: 'airy',
  /**
   * The picture is the background, not a neighbour competing for space, so the
   * headline is the only thing that can fill the canvas. This is the same
   * composition as the reference covers - type over a full-bleed image - and it
   * reads as under-filled without growth.
   */
  growTitle: true,
  titleLineHeight: 1.05,
  // Type sits on the photograph, so it must be the paper colour rather than ink.
  // Declared here instead of as a CSS rule so the colour picker can override it.
  textColors: {
    title: 'paper',
    titleAccent: 'accent',
    subtitle: 'paper',
    eyebrow: 'paper',
    footer: 'paper',
    cta: 'ink',
  },
  css: `
.L-duotone { position: relative; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; padding: 0; }
.L-duotone .dt-media { position: absolute; inset: 0; z-index: 0; }
.L-duotone .dt-media .img-slot { width: 100%; height: 100%; }

/* Empty state: the tint and veil are meant to sit over a photograph. Without one
   they cover the placeholder in flat accent colour, so both are switched off and
   the well is lifted above the text layer to stay clickable. The text layer also
   stops swallowing pointer events; its buttons opt back in.

   The bed goes dark for the same reason as the full-bleed layout: the type is
   declared in the paper colour because it is meant to ride a photo, so the pale
   canvas would leave white type on cream. The well spans the canvas, so its dashed
   marker is an inner outline rather than a border on the canvas edge. */
.L-duotone.is-empty .dt-media { background: color-mix(in srgb, var(--ink) 90%, #000); }
.L-duotone.is-empty .dt-tint,
.L-duotone.is-empty .dt-veil { display: none; }
.L-duotone.is-empty .dt-media .img-slot--empty {
  z-index: 4;
  background: transparent;
  border-color: transparent;
  outline: max(2px, calc(var(--fs-body) * 0.09)) dashed
    color-mix(in srgb, var(--paper) 62%, transparent);
  outline-offset: calc(var(--fs-body) * -1.15);
}
/* No label inside the well: the toolbar above the canvas names the slot and is
   always present, so a second floating label over the artwork only covered the
   picture being judged. The dashed outline still marks the well as clickable. */
.L-duotone.is-empty .dt-media .img-slot--empty::after { display: none; }
/* No in-canvas pill: the toolbar above the canvas carries a permanent, labelled
   control for this slot in both states, so a second trigger floating over the
   artwork was redundant and covered part of the picture being judged. */
.L-duotone.is-empty .dt-media .img-slot--empty:hover {
  background: color-mix(in srgb, var(--paper) 7%, transparent);
  outline-color: color-mix(in srgb, var(--paper) 82%, transparent);
}
.L-duotone.is-empty .dt-body { pointer-events: none; }
.L-duotone.is-empty .dt-body a,
.L-duotone.is-empty .dt-body button { pointer-events: auto; }
/* Two layers: grayscale the photo, then multiply the accent over it. */
.L-duotone .dt-media .img-slot > img {
  filter: grayscale(1) contrast(1.14) brightness(0.92);
}
.L-duotone .dt-tint {
  position: absolute;
  inset: 0;
  background: var(--accent);
  mix-blend-mode: multiply;
  opacity: 0.62;
  z-index: 1;
}
.L-duotone .dt-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to right,
    color-mix(in srgb, var(--ink) 72%, transparent) 0%,
    color-mix(in srgb, var(--ink) 30%, transparent) 52%,
    transparent 84%
  );
  z-index: 2;
}
.L-duotone .dt-body {
  position: relative;
  z-index: 3;
  display: grid;
  grid-template-rows: auto 1fr auto;
  padding: var(--pad);
  gap: var(--gap);
}
.L-duotone .dt-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-duotone .dt-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-duotone .dt-mid { display: grid; align-content: center; gap: calc(var(--gap) * 0.5); max-width: 74%; min-height: 0; }
.L-duotone .dt-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
/* The CTA inverts: paper fill, ink label. Its label colour is a role like any
   other, so it is declared in textColors rather than pinned here. */
.L-duotone .t-cta { background: var(--paper); }
.L-duotone.is-xwide .dt-mid { max-width: 58%; }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', '', 'dt-logo'))
    return `<div class="dt-media">${imageSlot(ctx, 'hero', { placeholder: '主视觉图' })}</div>
<div class="dt-tint"></div>
<div class="dt-veil"></div>
<div class="dt-body">
<div class="dt-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="dt-mid">
${titleBlock(ctx)}
${subtitleBlock(ctx, 2)}
</div>
<div class="dt-foot">${ctaBlock(ctx)}${footerBlock(ctx)}</div>
</div>`
  },
}
