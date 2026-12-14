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
 * Plain-photo layouts: one photograph filling the canvas, left untouched, with the
 * copy column at the left, the right, or the centre.
 *
 * These exist because `fullbleed` and `duotone` both modify the picture - a
 * bottom-up scrim in the first, a grayscale-plus-accent multiply in the second.
 * That is the right answer for a busy scene photo and the wrong answer for a
 * finished key visual that only needs type over it. Nothing here paints over the
 * image: no scrim, no tint, no veil. The photo arrives exactly as it was uploaded.
 *
 * The three variants share one stylesheet because they differ in exactly one
 * thing - where the copy column sits - and three near-identical copies of the same
 * geometry would drift the moment either one is touched. Only the alignment rules
 * branch on the root class. `mountLayoutStyles` de-duplicates the shared text, so
 * shipping it three times costs nothing at runtime.
 */
const ROOT = ':is(.L-plain-left, .L-plain-right, .L-plain-center)'

const CSS = `
${ROOT} { display: grid; padding: 0; position: relative; }
.pl-media { position: absolute; inset: 0; z-index: 0; }
/* The well is absolutely positioned, so without a picture it has nothing to give
   it height and would collapse to zero. It must fill the layer to stay clickable. */
.pl-media .img-slot { width: 100%; height: 100%; }
.pl-body {
  position: relative;
  z-index: 1;
  display: grid;
  align-content: center;
  padding: var(--pad);
}
/* Extra breathing room on the side the copy sits against. The shared --pad value is
   a proportion, so this extra inset is expressed as a share of the body size rather
   than a fixed 10px: a 10px nudge on a 1080-wide banner is not the same optical move
   on a 3000-wide canvas, and a literal pixel value would look cramped on the large
   ones and heavy on the small ones. 0.6 * --fs-body lands at ~10px on a 1080x459
   cover and scales with the canvas from there. */
.L-plain-left .pl-body { padding-left: calc(var(--pad) + var(--fs-body) * 0.6); }
.L-plain-right .pl-body { padding-right: calc(var(--pad) + var(--fs-body) * 0.6); }
.pl-col > .t-eyebrow { justify-self: stretch; max-width: 100%; }
.pl-col {
  display: grid;
  gap: calc(var(--gap) * 0.8);
  max-width: 74%;
  justify-self: start;
  /* A grid container stretches its children to the column width by default, which
     turns the inline-block CTA into a full-width bar. Each child keeps its own
     intrinsic width instead; the column is what gets aligned, not the buttons. */
  justify-items: start;
  text-align: left;
  /* Nothing is laid over the photograph, so the type has to hold its own edge.
     A soft shadow is not a layer on the image - the picture is untouched - it only
     keeps white type from dissolving into a bright patch of sky. */
  text-shadow: 0 calc(var(--fs-body) * 0.045) calc(var(--fs-body) * 0.38) rgb(0 0 0 / 34%);
}
.L-plain-right .pl-col { justify-self: end; justify-items: end; text-align: right; }
.L-plain-center .pl-col { justify-self: center; justify-items: center; text-align: center; }
${ROOT}.is-wide .pl-col,
${ROOT}.is-xwide .pl-col { max-width: 58%; }
${ROOT}.is-strip .pl-col { max-width: 68%; }
.pl-logo {
  position: absolute;
  top: var(--pad);
  right: var(--pad);
  width: calc(var(--fs-body) * 3);
  height: calc(var(--fs-body) * 1);
  z-index: 2;
}
/* The copy column owns the right side here, so the mark moves to the free corner. */
.L-plain-right .pl-logo { right: auto; left: var(--pad); }
/* An empty logo well would otherwise paint a pale accent block on the photograph,
   which reads as a stray button. With slot outlines on, it is drawn as an outline
   only - the outline is the affordance, the fill was just noise on top of artwork. */
.L-plain-left .pl-logo.img-slot--empty,
.L-plain-right .pl-logo.img-slot--empty,
.L-plain-center .pl-logo.img-slot--empty {
  background: transparent;
  border-color: color-mix(in srgb, var(--paper) 55%, transparent);
}
.L-plain-left .pl-logo.img-slot--empty::after,
.L-plain-right .pl-logo.img-slot--empty::after,
.L-plain-center .pl-logo.img-slot--empty::after {
  color: color-mix(in srgb, var(--paper) 70%, transparent);
  font-size: calc(var(--fs-label) * 0.8);
}

/* Empty state. The bed is dark because the type is declared in the paper colour:
   it is meant to sit on a photograph, so leaving the pale canvas showing would put
   white type on cream. The well spans the canvas, so its dashed marker is an inner
   outline offset inwards - on the edge it would read as a frame, not a drop target. */
${ROOT}.is-empty .pl-media { background: color-mix(in srgb, var(--ink) 90%, #000); }
${ROOT}.is-empty .pl-body { pointer-events: none; }
/* No label inside the well either. The toolbar above the canvas names the slot and
   is always present, so a second floating label over the artwork only covered the
   picture being judged. The dashed outline still marks the well as clickable. */
${ROOT}.is-empty .pl-media .img-slot--empty {
  z-index: 2;
  background: transparent;
  border-color: transparent;
  outline: max(2px, calc(var(--fs-body) * 0.09)) dashed
    color-mix(in srgb, var(--paper) 62%, transparent);
  outline-offset: calc(var(--fs-body) * -1.15);
}
${ROOT}.is-empty .pl-media .img-slot--empty::after { display: none; }
/* No "+ 背景大图" pill inside the canvas. The toolbar above the canvas already
   carries a permanent, labelled control for this slot, and it stays put whether or
   not a picture is bound. A second trigger floating over the artwork was redundant
   and, worse, covered part of the picture the user was trying to judge. */
${ROOT}.is-empty .pl-media .img-slot--empty:hover {
  background: color-mix(in srgb, var(--paper) 7%, transparent);
  outline-color: color-mix(in srgb, var(--paper) 82%, transparent);
}
${ROOT}.is-empty .pl-body a,
${ROOT}.is-empty .pl-body button { pointer-events: auto; }
`

const LIMITS = {
  eyebrow: { maxChars: 18, maxLines: 1 },
  title: { maxChars: 24, maxLines: 3 },
  subtitle: { maxChars: 34, maxLines: 2 },
  cta: { maxChars: 10, maxLines: 1 },
  footer: { maxChars: 28, maxLines: 1 },
}

const ALL_CLASSES: PosterLayout['classes'] = [
  'square',
  'portrait',
  'tall',
  'xtall',
  'landscape',
  'wide',
  'xwide',
  'strip',
]

function plainLayout(align: 'left' | 'right' | 'center'): PosterLayout {
  const label =
    align === 'left' ? '原图左文' : align === 'right' ? '原图右文' : '原图中轴'
  const useFor =
    align === 'left'
      ? '照片完整露出，文字压在左侧'
      : align === 'right'
        ? '照片完整露出，文字压在右侧'
        : '照片完整露出，文字居中'

  return {
    id: `plain-${align}`,
    family: 'image',
    label,
    useFor,
    slots: ['eyebrow', 'title', 'subtitle', 'cta', 'footer'],
    limits: LIMITS,
    needs: { images: 1 },
    images: [
      { slot: 'hero', role: 'background', label: '背景大图', required: true },
      { slot: 'logo', role: 'logo', label: '品牌 logo', required: false },
    ],
    classes: ALL_CLASSES,
    density: 'airy',
    /**
     * The photo is a backdrop, not a neighbour competing for space, so the headline
     * is the only element that can carry the composition and must be allowed to
     * fill the canvas. Same reasoning as `fullbleed`.
     */
    growTitle: true,
    titleLineHeight: 1.06,
    // Type sits on the photograph, so it is the paper colour. Declared as colours
    // rather than CSS rules so the picker can override each role.
    textColors: {
      title: 'paper',
      titleAccent: 'accent',
      subtitle: 'paper',
      eyebrow: 'paper',
      footer: 'paper',
      cta: 'ink',
    },
    css: CSS,
    render(ctx) {
      const logo = optionalSlot(ctx, 'logo', () =>
        logoSlot(ctx, 'logo', '', 'pl-logo'),
      )
      return `<div class="pl-media">${imageSlot(ctx, 'hero', { placeholder: '背景大图' })}</div>
<div class="pl-body">
<div class="pl-col">
${eyebrowBlock(ctx)}
${titleBlock(ctx)}
${subtitleBlock(ctx, 2)}
${ctaBlock(ctx)}
${footerBlock(ctx)}
</div>
</div>${logo}`
    },
  }
}

/**
 * Three alignments of the same composition.
 *
 * Exported individually so the registry can interleave them with the other
 * image-led layouts in a hand-picked order; `plainLayouts()` remains for callers
 * that want the group wholesale. All three share one stylesheet, so listing them
 * separately costs nothing at runtime.
 */
export const plainLeft = plainLayout('left')
export const plainRight = plainLayout('right')
export const plainCenter = plainLayout('center')

export function plainLayouts(): PosterLayout[] {
  return [plainLeft, plainRight, plainCenter]
}
