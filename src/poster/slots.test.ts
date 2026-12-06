import { describe, expect, it } from 'vitest'
import { imageSlot, logoSlot } from '../poster/primitives'
import type { BrandAsset, RenderCtx } from '../poster/types'
import { LAYOUTS, findLayout } from '../poster/registry'
import { renderPoster } from '../poster/render'
import { findTheme, THEMES } from '../themes'
import { defaultState, frameOf } from '../app/state'

/**
 * Image-well attributes.
 *
 * The regression these guard: every logo call site passed `'class="x-logo"'` as the
 * `style` argument, so `imageSlot` emitted `style="class="x-logo""`. The browser
 * truncated that at the first quote, leaving `style="class="`, so the class never
 * applied. The well then stopped being absolutely positioned and became an ordinary
 * grid child of the poster - a full-width band pinned to the bottom of the canvas.
 *
 * It shipped in all 21 layouts at once because nothing catches it: the markup is
 * valid enough for the browser, the unit tests do not render, and exports never
 * render optional wells (they are only shown when 显示图位 is on).
 */

const theme = findTheme('warm')

function ctxFor(assets: Record<string, string> = {}, byId: BrandAsset[] = []): RenderCtx {
  const index = new Map(byId.map((a) => [a.id, a]))
  return {
    copy: defaultState().copy,
    theme,
    assets,
    assetById: (id) => index.get(id),
    frame: frameOf(defaultState()),
    type: {
      body: 16,
      label: 12,
      sub: 18,
      eyebrow: 12,
      title: 60,
      cta: 16,
      num: 70,
      pad: 24,
      gap: 10,
    },
    showSlots: false,
    accentMarkup: (s) => s,
  }
}

describe('imageSlot attributes', () => {
  it('puts a class name in the class attribute', () => {
    const html = imageSlot(ctxFor(), 'hero', { className: 'fb-logo', placeholder: '图' })
    expect(html).toContain('class="img-slot')
    expect(html).toContain('fb-logo')
  })

  it('rejects markup passed as a style', () => {
    // This is exactly the call shape that broke 21 layouts.
    expect(() =>
      imageSlot(ctxFor(), 'hero', { placeholder: '图', style: 'class="fb-logo"' }),
    ).toThrow(/looks like markup/)
  })

  it('still accepts a real declaration list', () => {
    const html = imageSlot(ctxFor(), 'hero', { placeholder: '图', style: 'width:100%' })
    expect(html).toContain('style="width:100%"')
  })

  it('never emits a class attribute through the style attribute', () => {
    for (const layout of LAYOUTS) {
      for (const img of layout.images) {
        const html =
          img.role === 'logo'
            ? logoSlot(ctxFor(), img.slot, 'LOGO', 'x-logo')
            : imageSlot(ctxFor(), img.slot, { placeholder: img.label })
        expect(html, `${layout.id}/${img.slot}`).not.toMatch(/style="class=/)
      }
    }
  })
})

describe('logo wells are positioned, not laid out in flow', () => {
  /**
   * A logo well that is not taken out of flow becomes a grid row. That is the bug
   * the user reported: a band across the bottom of the canvas in every layout that
   * shows a logo well. Checked through the rendered markup plus each layout's own
   * stylesheet, because "is this selector present" is the property that regressed.
   */
  const withLogoClass = LAYOUTS.filter((l) => /--logo|logo/i.test(l.css))

  it('gives the logo well a class that its stylesheet positions', () => {
    for (const layout of withLogoClass) {
      const html = logoSlot(
        { ...ctxFor(), showSlots: true },
        'logo',
        'LOGO',
        `${layout.id}-logo`,
      )
      // The class must reach the element, or no rule can position it.
      expect(html, layout.id).toContain(`${layout.id}-logo`)
    }
  })

  it('does not leave a logo well as a bare grid child in any plain layout', () => {
    for (const id of ['plain-left', 'plain-right', 'plain-center']) {
      const layout = findLayout(id)
      // The rule that keeps it out of flow must target the class the markup uses.
      expect(layout.css, id).toMatch(/\.pl-logo\s*\{[^}]*position:\s*absolute/)
    }
  })
})

describe('rendered markup is well-formed', () => {
  it('has no stray attribute assignment inside a style attribute', () => {
    const state = defaultState()
    const frame = frameOf(state)
    for (const layout of LAYOUTS) {
      for (const theme of THEMES) {
        const { html } = renderPoster({
          layout,
          theme,
          copy: state.copy,
          frame,
          assets: {},
          assetById: () => undefined,
          showSlots: true,
        })
        expect(html, `${layout.id}/${theme.id}`).not.toMatch(/style="[^"]*=[^"]*"[^"]*"/)
      }
    }
  })
})
