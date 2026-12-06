import type { PosterLayout } from '../types'
import {
  dataItems,
  esc,
  eyebrowBlock,
  footerBlock,
  has,
  logoSlot,
  optionalSlot,
  rule,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Ledger: a hairline specification table, label left, value right. No cards,
 * no fills - the page reads like a spec sheet or a price list.
 */
export const ledger: PosterLayout = {
  id: 'ledger',
  family: 'data',
  label: '参数表',
  useFor: '规格、价目、清单，信息密度最高',
  slots: ['eyebrow', 'title', 'subtitle', 'data', 'footer'],
  limits: {
    eyebrow: { maxChars: 20, maxLines: 1 },
    title: { maxChars: 22, maxLines: 2 },
    subtitle: { maxChars: 34, maxLines: 2 },
    data: { maxChars: 26, maxLines: 6 },
    footer: { maxChars: 30, maxLines: 1 },
  },
  needs: { images: 0, data: 3 },
  images: [{ slot: 'logo', role: 'logo', label: '品牌 logo', required: false }],
  classes: ['square', 'portrait', 'tall', 'wide'],
  density: 'dense',
  css: `
.L-ledger { display: grid; grid-template-rows: auto auto 1fr auto; padding: var(--pad); gap: calc(var(--gap) * 0.8); }
.L-ledger .lg-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-ledger .lg-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-ledger .lg-head { display: grid; gap: calc(var(--gap) * 0.4); }
.L-ledger .lg-table { display: grid; align-content: start; min-height: 0; }
.L-ledger .lg-row {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: baseline;
  gap: calc(var(--fs-body) * 0.8);
  padding: calc(var(--fs-body) * 0.5) 0;
  border-top: max(1px, calc(var(--fs-body) * 0.026)) solid var(--line);
}
.L-ledger .lg-row:last-child { border-bottom: max(1px, calc(var(--fs-body) * 0.026)) solid var(--line); }
.L-ledger .lg-key { font-size: var(--fs-body); color: var(--muted); line-height: 1.35; letter-spacing: 0.02em; }
.L-ledger .lg-val {
  font-family: var(--font-display);
  font-weight: var(--num-weight);
  font-size: calc(var(--fs-body) * 1.24);
  color: var(--ink);
  line-height: 1.1;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.L-ledger .lg-val em { font-style: normal; font-size: 0.7em; color: var(--muted); margin-left: 0.16em; }
.L-ledger .lg-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'lg-logo'))
    const rows = dataItems(ctx, 6)
      .map(
        (d) =>
          `<div class="lg-row"><span class="lg-key">${esc(d.label)}</span><span class="lg-val">${esc(
            d.value,
          )}${d.unit ? `<em>${esc(d.unit)}</em>` : ''}</span></div>`,
      )
      .join('')

    return `<div class="lg-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="lg-head">
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? subtitleBlock(ctx, 2) : ''}
</div>
${rule(ctx, 'hair--strong')}
<div class="lg-table">${rows}</div>
<div class="lg-foot">${footerBlock(ctx)}</div>`
  },
}
