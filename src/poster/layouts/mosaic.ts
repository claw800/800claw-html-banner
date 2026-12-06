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
 * Mosaic: unequal picture cells plus one type cell, so the grid never reads as
 * a contact sheet. Cell spans are fixed per ratio class rather than random.
 */
export const mosaic: PosterLayout = {
  id: 'mosaic',
  family: 'image',
  label: '拼贴网格',
  useFor: '多 SKU、活动图集、案例墙',
  slots: ['eyebrow', 'title', 'subtitle', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 18, maxLines: 1 },
    title: { maxChars: 16, maxLines: 2 },
    subtitle: { maxChars: 30, maxLines: 2 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 28, maxLines: 1 },
  },
  needs: { images: 2 },
  images: [
    { slot: 'a', role: 'product', label: '图 1', required: true },
    { slot: 'b', role: 'product', label: '图 2', required: true },
    { slot: 'c', role: 'product', label: '图 3（可选）', required: false },
    { slot: 'd', role: 'product', label: '图 4（可选）', required: false },
    { slot: 'logo', role: 'logo', label: '品牌 logo', required: false },
  ],
  classes: ['square', 'portrait', 'tall', 'landscape', 'wide'],
  density: 'dense',
  css: `
.L-mosaic { display: grid; grid-template-rows: auto 1fr auto; padding: var(--pad); gap: calc(var(--gap) * 0.75); }
.L-mosaic .ms-top { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--gap); }
/* The headline shares a cell with the picture grid, so it stays below full size.
   0.82 rather than 0.72: the grid cell has room for a real headline, and 0.72 read
   as a caption. Growth stays off - a larger headline would take cells from the
   pictures, which are the point of a mosaic. */
.L-mosaic .ms-top .t-title { font-size: calc(var(--fs-title) * 0.82); }
.L-mosaic .ms-logo { width: calc(var(--fs-body) * 2.8); height: calc(var(--fs-body) * 0.95); }
.L-mosaic .ms-grid { display: grid; gap: calc(var(--gap) * 0.42); min-height: 0; }

/* Square / wide: type cell top-left over a 3x2 picture field. */
.L-mosaic .ms-grid { grid-template-columns: repeat(6, 1fr); grid-template-rows: repeat(4, 1fr); }
.L-mosaic .ms-a { grid-column: 1 / 4; grid-row: 1 / 3; }
.L-mosaic .ms-b { grid-column: 4 / 7; grid-row: 1 / 3; }
.L-mosaic .ms-c { grid-column: 1 / 3; grid-row: 3 / 5; }
.L-mosaic .ms-d { grid-column: 3 / 7; grid-row: 3 / 5; }
.L-mosaic .ms-type {
  grid-column: 1 / 4;
  grid-row: 1 / 3;
  background: var(--paper);
  display: grid;
  align-content: end;
  gap: calc(var(--gap) * 0.4);
  padding: calc(var(--fs-body) * 0.6);
  border-radius: var(--radius);
}
.L-mosaic .ms-a:empty,
.L-mosaic .ms-b:empty,
.L-mosaic .ms-c:empty,
.L-mosaic .ms-d:empty { display: none; }
.L-mosaic .ms-cell { border-radius: calc(var(--radius) * 0.7); overflow: hidden; min-height: 0; }
.L-mosaic .ms-cell .img-slot { width: 100%; height: 100%; }
.L-mosaic .ms-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }

/* Portrait / tall: 2x3 field, type block gets the bottom row. */
.L-mosaic.is-v .ms-grid { grid-template-columns: repeat(2, 1fr); grid-template-rows: repeat(5, 1fr); }
.L-mosaic.is-v .ms-a { grid-column: 1; grid-row: 1 / 3; }
.L-mosaic.is-v .ms-b { grid-column: 2; grid-row: 1 / 4; }
.L-mosaic.is-v .ms-c { grid-column: 1; grid-row: 3 / 4; }
.L-mosaic.is-v .ms-d { grid-column: 1 / 3; grid-row: 4 / 5; }
.L-mosaic.is-v .ms-type { grid-column: 1 / 3; grid-row: 5; align-content: center; }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'ms-logo'))
    // The first two cells are required by `needs.images: 2`, so their placeholders
    // always render; the two extra cells appear only once filled or when slots are
    // being revealed, so the grid does not start pre-filled with empty boxes.
    const cell = (slot: string, cls: string) => {
      const required = slot === 'a' || slot === 'b'
      return optionalSlot(
        ctx,
        slot,
        () => `<div class="ms-cell ${cls}">${imageSlot(ctx, slot, { placeholder: required ? '图片' : '' })}</div>`,
        { alwaysEmpty: required },
      )
    }

    const typeCell = `<div class="ms-type">
${eyebrowBlock(ctx)}
${titleBlock(ctx)}
${subtitleBlock(ctx, 1)}
</div>`

    return `<div class="ms-top">
<div class="stack" style="gap:calc(var(--gap)*0.3)">${subtitleBlock(ctx, 1)}</div>
${logo}
</div>
<div class="ms-grid">
${typeCell}
${cell('a', 'ms-a')}
${cell('b', 'ms-b')}
${cell('c', 'ms-c')}
${cell('d', 'ms-d')}
</div>
<div class="ms-foot">${ctaBlock(ctx)}${footerBlock(ctx)}</div>`
  },
}
