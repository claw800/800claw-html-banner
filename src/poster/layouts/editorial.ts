import type { PosterLayout } from '../types'
import {
  bulletsBlock,
  esc,
  footerBlock,
  has,
  logoSlot,
  nl2br,
  optionalSlot,
  rule,
  titleBlock,
} from '../primitives'

/**
 * Editorial: masthead, hairline, small caps label, then body set in columns.
 * This is the only layout that puts the body copy in a two-column grid, so it
 * needs a real paragraph to look right - hence `body` is required.
 */
export const editorial: PosterLayout = {
  id: 'editorial',
  family: 'text',
  label: '刊头编辑',
  useFor: '品牌宣言、长文案、企业介绍',
  slots: ['eyebrow', 'title', 'subtitle', 'body', 'footer'],
  limits: {
    eyebrow: { maxChars: 24, maxLines: 1 },
    title: { maxChars: 24, maxLines: 3 },
    subtitle: { maxChars: 44, maxLines: 2 },
    body: { maxChars: 220, maxLines: 8 },
    footer: { maxChars: 34, maxLines: 1 },
  },
  needs: { images: 0 },
  images: [{ slot: 'logo', role: 'logo', label: '品牌 logo', required: false }],
  classes: ['square', 'portrait', 'tall', 'wide'],
  density: 'dense',
  // A text-led poster is carried by its headline, so let it fill the canvas.
  growTitle: true,
  // Editorial sets body copy in the ink colour for print-density reading, not the
  // muted colour used elsewhere. Declared as a role so it stays overridable.
  textColors: { body: 'ink' },
  css: `
.L-editorial { display: grid; grid-template-rows: auto auto 1fr auto; padding: var(--pad); gap: calc(var(--gap) * 0.85); }
.L-editorial .ed-mast { display: flex; align-items: baseline; justify-content: space-between; gap: var(--gap); border-bottom: 0; }
.L-editorial .ed-logo { width: calc(var(--fs-body) * 3.4); height: calc(var(--fs-body) * 1.05); }
.L-editorial .ed-head { display: grid; gap: calc(var(--gap) * 0.55); }
.L-editorial .ed-head .t-title { letter-spacing: var(--title-tracking); text-wrap: balance; }
.L-editorial .ed-deck { display: grid; gap: calc(var(--gap) * 0.5); }
.L-editorial .ed-cols { display: grid; grid-template-columns: 1fr 1fr; gap: calc(var(--gap) * 1.1); align-content: start; }
.L-editorial .ed-folio { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-editorial.is-tall .ed-cols { grid-template-columns: 1fr; }
`,
  render(ctx) {
    const { copy } = ctx
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'ed-logo'))
    const deck = has(copy, 'subtitle')
      ? `<p class="t-sub">${nl2br(copy.subtitle)}</p>`
      : ''
    const bodyText = has(copy, 'body') ? nl2br(copy.body) : ''
    const half = bodyText.length > 120
    const cols = half
      ? `<div class="ed-cols"><p class="t-body">${bodyText}</p><div class="stack" style="gap:calc(var(--gap)*0.6)">${bulletsBlock(
          ctx,
          3,
        )}</div></div>`
      : `<div class="stack" style="gap:calc(var(--gap)*0.7)"><p class="t-body">${bodyText}</p>${bulletsBlock(
          ctx,
          3,
        )}</div>`

    return `<div class="ed-mast"><div class="t-label">${esc(copy.eyebrow)}</div>${logo}</div>
${rule(ctx, 'hair--strong')}
<div class="ed-head">
${titleBlock(ctx)}
<div class="ed-deck">${deck}</div>
</div>
${cols}
<div class="ed-folio">${rule(ctx)}${footerBlock(ctx)}</div>`
  },
}
