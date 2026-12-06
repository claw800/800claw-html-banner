import type { PosterLayout } from '../types'
import {
  bodyBlock,
  ctaBlock,
  eyebrowBlock,
  footerBlock,
  has,
  logoSlot,
  optionalSlot,
  subtitleBlock,
  titleBlock,
} from '../primitives'

/**
 * Frame: a double border and generous margin around centred content. Reads as
 * an invitation or a certificate; the border does the decorating so the type
 * does not have to.
 */
export const frame: PosterLayout = {
  id: 'frame',
  family: 'typographic',
  label: '画框留白',
  useFor: '邀请函、礼品卡、证书式呈现',
  slots: ['eyebrow', 'title', 'subtitle', 'body', 'cta', 'footer'],
  limits: {
    eyebrow: { maxChars: 20, maxLines: 1 },
    title: { maxChars: 18, maxLines: 2 },
    subtitle: { maxChars: 32, maxLines: 2 },
    body: { maxChars: 60, maxLines: 2 },
    cta: { maxChars: 10, maxLines: 1 },
    footer: { maxChars: 26, maxLines: 1 },
  },
  needs: { images: 0 },
  images: [{ slot: 'logo', role: 'logo', label: '品牌 logo', required: false }],
  classes: ['square', 'portrait'],
  density: 'airy',
  css: `
.L-frame { padding: calc(var(--pad) * 0.55); }
.L-frame .fr-outer {
  height: 100%;
  border: max(1px, calc(var(--fs-body) * 0.03)) solid var(--line);
  border-radius: calc(var(--radius) * 1.2);
  padding: calc(var(--pad) * 0.5);
  display: grid;
}
.L-frame .fr-inner {
  height: 100%;
  border: max(1px, calc(var(--fs-body) * 0.028)) solid color-mix(in srgb, var(--accent) 42%, var(--line));
  border-radius: calc(var(--radius) * 0.7);
  padding: calc(var(--pad) * 0.85);
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: calc(var(--gap) * 0.8);
  text-align: center;
}
.L-frame .fr-top { display: flex; align-items: center; justify-content: center; gap: var(--gap); }
.L-frame .fr-logo { width: calc(var(--fs-body) * 3.4); height: calc(var(--fs-body) * 1.05); }
.L-frame .fr-mid { display: grid; align-content: center; justify-items: center; gap: calc(var(--gap) * 0.65); }
.L-frame .fr-mid .t-title { text-wrap: balance; }
.L-frame .fr-mid .t-sub { max-width: 84%; }
.L-frame .fr-mid .t-body { max-width: 78%; }
.L-frame .fr-ornament {
  display: flex;
  align-items: center;
  gap: calc(var(--fs-body) * 0.5);
  width: 42%;
}
.L-frame .fr-ornament::before,
.L-frame .fr-ornament::after {
  content: '';
  flex: 1;
  height: max(1px, calc(var(--fs-body) * 0.028));
  background: color-mix(in srgb, var(--accent) 48%, transparent);
}
.L-frame .fr-diamond {
  width: calc(var(--fs-body) * 0.34);
  height: calc(var(--fs-body) * 0.34);
  rotate: 45deg;
  background: var(--accent);
}
.L-frame .fr-foot { display: grid; justify-items: center; gap: calc(var(--fs-body) * 0.4); }
`,
  render(ctx) {
    const logo = optionalSlot(ctx, 'logo', () => logoSlot(ctx, 'logo', 'LOGO', 'fr-logo'))
    return `<div class="fr-outer"><div class="fr-inner">
<div class="fr-top">${eyebrowBlock(ctx)}${logo}</div>
<div class="fr-mid">
<div class="fr-ornament"><span class="fr-diamond"></span></div>
${titleBlock(ctx)}
${has(ctx.copy, 'subtitle') ? subtitleBlock(ctx, 2) : ''}
${bodyBlock(ctx, 2)}
</div>
<div class="fr-foot">
${ctaBlock(ctx)}
${footerBlock(ctx)}
</div>
</div></div>`
  },
}
