import type { PosterLayout } from '../types'
import {
  ctaBlock,
  dataItems,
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
 * KPI tower: three or four numbers carry the page. Numbers are set in the
 * display face at one size step, separated by hairlines rather than cards -
 * cards make it read as a dashboard, rules make it read as a record.
 */
export const kpi: PosterLayout = {
  id: 'kpi',
  family: 'data',
  label: '数字塔',
  useFor: '参数、战报、成绩式的数字强调',
  slots: ['eyebrow', 'title', 'subtitle', 'data', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 18, maxLines: 1 },
    title: { maxChars: 20, maxLines: 2 },
    subtitle: { maxChars: 32, maxLines: 2 },
    data: { maxChars: 24, maxLines: 4 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 28, maxLines: 1 },
  },
  needs: { images: 0, data: 2 },
  images: [{ slot: 'logo', role: 'logo', label: '品牌 logo', required: false }],
  classes: ['square', 'portrait', 'wide', 'xwide', 'strip'],
  density: 'normal',
  // The numbers carry the data, but the headline is what names the report.
  growTitle: true,
  css: `
.L-kpi { display: grid; grid-template-rows: auto auto 1fr auto; padding: var(--pad); gap: calc(var(--gap) * 0.85); }
.L-kpi .kp-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-kpi .kp-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-kpi .kp-head { display: grid; gap: calc(var(--gap) * 0.4); }
.L-kpi .kp-head .t-title { text-wrap: balance; }
.L-kpi .kp-rows { display: grid; align-content: center; min-height: 0; }
.L-kpi .kp-row {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: baseline;
  gap: calc(var(--fs-body) * 0.7);
  padding: calc(var(--fs-body) * 0.42) 0;
  border-top: max(1px, calc(var(--fs-body) * 0.028)) solid var(--line);
}
.L-kpi .kp-row:last-child { border-bottom: max(1px, calc(var(--fs-body) * 0.028)) solid var(--line); }
.L-kpi .kp-value {
  font-family: var(--font-display);
  font-weight: var(--num-weight);
  font-size: var(--fs-num);
  line-height: 1;
  color: var(--accent);
  font-variant-numeric: tabular-nums;
  min-width: 2.2em;
}
.L-kpi .kp-label { font-size: var(--fs-body); color: var(--ink); line-height: 1.35; }
.L-kpi .kp-unit { font-size: var(--fs-label); color: var(--muted); letter-spacing: 0.06em; }
.L-kpi .kp-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-kpi.is-strip { grid-template-rows: 1fr; grid-template-columns: auto 1fr auto; align-items: center; gap: calc(var(--gap) * 0.5); }
.L-kpi.is-strip .kp-top { flex-direction: column; align-items: flex-start; gap: calc(var(--gap) * 0.15); }
.L-kpi.is-strip .kp-logo { width: calc(var(--fs-body) * 2.4); height: calc(var(--fs-body) * 0.8); }
.L-kpi.is-strip .kp-head { display: none; }
.L-kpi.is-strip .kp-rows {
  grid-auto-flow: column;
  gap: calc(var(--gap) * 0.9);
  align-items: center;
  justify-content: start;
}
.L-kpi.is-strip .kp-row {
  grid-template-columns: auto;
  gap: 0;
  border: 0;
  border-left: max(1px, calc(var(--fs-body) * 0.03)) solid var(--line);
  padding: 0 0 0 calc(var(--fs-body) * 0.55);
}
.L-kpi.is-strip .kp-row:last-child { border-bottom: 0; }
.L-kpi.is-strip .kp-label { font-size: calc(var(--fs-body) * 0.78); line-height: 1.15; }
.L-kpi.is-strip .kp-value { font-size: calc(var(--fs-num) * 0.72); }
.L-kpi.is-strip .kp-unit { display: none; }
.L-kpi.is-strip .kp-foot { flex-direction: column; align-items: flex-end; gap: calc(var(--gap) * 0.2); }
.L-kpi.is-strip .kp-foot .sign { display: none; }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'kp-logo'))
    const items = dataItems(ctx, 4)
    const rows = items
      .map(
        (d) =>
          `<div class="kp-row"><span class="kp-value">${d.value}</span><span class="kp-label">${d.label}</span><span class="kp-unit">${d.unit}</span></div>`,
      )
      .join('')

    return `<div class="kp-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="kp-head">
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? rule(ctx) : ''}
${subtitleBlock(ctx, 2)}
</div>
<div class="kp-rows">${rows}</div>
<div class="kp-foot">${ctaBlock(ctx)}${footerBlock(ctx)}</div>`
  },
}
