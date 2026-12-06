import type { PosterLayout } from '../types'
import {
  bodyBlock,
  ctaBlock,
  dataItems,
  eyebrowBlock,
  footerBlock,
  has,
  logoSlot,
  optionalSlot,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Timeline: a spine with nodes. Vertical on portrait canvases, horizontal on
 * wide ones. Each node reuses a data row, where `value` is the stamp (date or
 * step) and `label` the event.
 */
export const timeline: PosterLayout = {
  id: 'timeline',
  family: 'data',
  label: '时间轴',
  useFor: '活动流程、日程、发展历程',
  slots: ['eyebrow', 'title', 'subtitle', 'data', 'body', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 18, maxLines: 1 },
    title: { maxChars: 22, maxLines: 2 },
    subtitle: { maxChars: 30, maxLines: 2 },
    body: { maxChars: 60, maxLines: 2 },
    data: { maxChars: 26, maxLines: 5 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 26, maxLines: 1 },
  },
  needs: { images: 0, data: 2 },
  images: [{ slot: 'logo', role: 'logo', label: '品牌 logo', required: false }],
  classes: ['portrait', 'tall', 'xtall', 'wide'],
  density: 'normal',
  css: `
.L-timeline { display: grid; grid-template-rows: auto auto 1fr auto; padding: var(--pad); gap: calc(var(--gap) * 0.8); }
.L-timeline .tl-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.L-timeline .tl-logo { width: calc(var(--fs-body) * 3); height: calc(var(--fs-body) * 1); }
.L-timeline .tl-head { display: grid; gap: calc(var(--gap) * 0.4); }
.L-timeline .tl-track { position: relative; display: grid; align-content: center; gap: 0; min-height: 0; }
.L-timeline .tl-node {
  position: relative;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: calc(var(--fs-body) * 0.85);
  padding: 0 0 calc(var(--fs-body) * 0.9) 0;
  align-items: start;
}
.L-timeline .tl-node:last-child { padding-bottom: 0; }
.L-timeline .tl-rail { position: relative; display: grid; justify-items: center; align-self: stretch; }
.L-timeline .tl-rail::before {
  content: '';
  position: absolute;
  top: calc(var(--fs-body) * 0.34);
  bottom: calc(var(--fs-body) * -0.9);
  width: max(1px, calc(var(--fs-body) * 0.03));
  background: var(--line);
}
.L-timeline .tl-node:last-child .tl-rail::before { display: none; }
.L-timeline .tl-dot {
  width: calc(var(--fs-body) * 0.62);
  height: calc(var(--fs-body) * 0.62);
  border-radius: 50%;
  background: var(--accent);
  margin-top: calc(var(--fs-body) * 0.22);
}
.L-timeline .tl-stamp {
  font-family: var(--font-display);
  font-weight: var(--num-weight);
  font-size: calc(var(--fs-body) * 1.05);
  color: var(--accent);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
}
.L-timeline .tl-what { font-size: var(--fs-body); color: var(--ink); line-height: 1.4; }
.L-timeline .tl-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
/* Wide canvases run the spine horizontally. */
.L-timeline.is-h .tl-track { grid-auto-flow: column; align-items: start; }
.L-timeline.is-h .tl-node {
  grid-template-columns: 1fr;
  padding: 0 calc(var(--fs-body) * 0.9) 0 0;
  gap: calc(var(--fs-body) * 0.4);
}
.L-timeline.is-h .tl-rail { justify-items: start; }
.L-timeline.is-h .tl-rail::before {
  top: calc(var(--fs-body) * 0.34);
  left: calc(var(--fs-body) * 0.34);
  right: calc(var(--fs-body) * -0.9);
  bottom: auto;
  width: auto;
  height: max(1px, calc(var(--fs-body) * 0.03));
}
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'tl-logo'))
    const nodes = dataItems(ctx, 5)
      .map(
        (d) =>
          `<div class="tl-node"><div class="tl-rail"><span class="tl-dot"></span></div><div><div class="tl-stamp">${d.value}${d.unit ? ` ${d.unit}` : ''}</div><div class="tl-what">${d.label}</div></div></div>`,
      )
      .join('')

    return `<div class="tl-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="tl-head">
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? subtitleBlock(ctx, 2) : ''}
</div>
<div class="tl-track">${nodes}</div>
<div class="tl-foot">${bodyBlock(ctx, 1)}${ctaBlock(ctx)}${footerBlock(ctx)}</div>`
  },
}
