import type { PosterLayout } from '../types'
import {
  bulletsBlock,
  ctaBlock,
  esc,
  eyebrowBlock,
  footerBlock,
  has,
  logoSlot,
  optionalSlot,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Event: date first, then the announcement. The date block is the largest type
 * on the page because "when" is the question an event poster must answer first.
 */
export const eventLayout: PosterLayout = {
  id: 'event',
  family: 'commerce',
  label: '活动倒计时',
  useFor: '发布会、直播、开业，日期是主角',
  slots: ['eyebrow', 'title', 'subtitle', 'bullets', 'cta', 'footer', 'date'],
  limits: {
    eyebrow: { maxChars: 16, maxLines: 1 },
    title: { maxChars: 18, maxLines: 2 },
    subtitle: { maxChars: 26, maxLines: 1 },
    bullets: { maxChars: 40, maxLines: 4 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 28, maxLines: 1 },
    date: { maxChars: 10, maxLines: 1 },
  },
  needs: { images: 0 },
  images: [{ slot: 'logo', role: 'logo', label: '品牌 logo', required: false }],
  classes: ['portrait', 'tall', 'xtall'],
  density: 'normal',
  css: `
.L-event { display: grid; grid-template-rows: auto auto auto 1fr auto; padding: var(--pad); gap: calc(var(--gap) * 0.7); }
.L-event .ev-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-event .ev-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-event .ev-date {
  font-family: var(--font-display);
  font-weight: var(--num-weight);
  font-size: calc(var(--fs-title) * 0.94);
  line-height: 1;
  color: var(--c-date, var(--accent));
  letter-spacing: 0.01em;
  font-variant-numeric: tabular-nums;
}
.L-event .ev-head { display: grid; gap: calc(var(--gap) * 0.36); }
.L-event .ev-count {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  border-top: max(1px, calc(var(--fs-body) * 0.028)) solid var(--line);
  border-bottom: max(1px, calc(var(--fs-body) * 0.028)) solid var(--line);
}
.L-event .ev-unit {
  display: grid;
  justify-items: center;
  gap: calc(var(--fs-body) * 0.16);
  padding: calc(var(--fs-body) * 0.55) 0;
}
.L-event .ev-unit + .ev-unit { border-left: max(1px, calc(var(--fs-body) * 0.028)) solid var(--line); }
.L-event .ev-unitNum {
  font-family: var(--font-display);
  font-weight: var(--num-weight);
  font-size: calc(var(--fs-body) * 1.9);
  line-height: 1;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.L-event .ev-unitLabel { font-size: var(--fs-label); color: var(--muted); letter-spacing: 0.1em; }
.L-event .ev-body { display: grid; gap: calc(var(--gap) * 0.4); align-content: start; }
.L-event .ev-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'ev-logo'))
    const date = has(ctx.copy, 'date') ? esc(ctx.copy.date) : '待定'
    const units = [
      { n: '--', l: '天' },
      { n: '--', l: '时' },
      { n: '--', l: '分' },
      { n: '--', l: '秒' },
    ]
      .map(
        (u) =>
          `<div class="ev-unit"><span class="ev-unitNum" data-count="${u.l}">${u.n}</span><span class="ev-unitLabel">${u.l}</span></div>`,
      )
      .join('')

    return `<div class="ev-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="ev-date">${date}</div>
<div class="ev-head">
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? subtitleBlock(ctx, 1) : ''}
</div>
<div class="ev-count">${units}</div>
<div class="ev-body">${bulletsBlock(ctx, 4)}</div>
<div class="ev-foot">${ctaBlock(ctx)}${footerBlock(ctx)}</div>`
  },
}
