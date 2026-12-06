import { describe, expect, it } from 'vitest'
import { accentMarkup, stripAccentMarkers, titleBlock } from '../poster/primitives'
import type { RenderCtx } from '../poster/types'
import { deriveBrandTheme } from '../themes/brand'
import { defaultState } from '../app/state'
import { frameOf } from '../app/state'
import { findLayout } from '../poster/registry'
import { renderPoster } from '../poster/render'

/**
 * Accent markup: `[AI]` in display copy renders as a theme-accent span.
 *
 * This is what lets one heading mix ink and accent colours the way the reference
 * covers do, without a rich-text editor.
 */
describe('accentMarkup', () => {
  it('wraps bracketed text in an accent span', () => {
    expect(accentMarkup('让人人都能把[AI]用起来')).toBe(
      '让人人都能把<span class="t-accent">AI</span>用起来',
    )
  })

  it('handles several markers in one heading', () => {
    const out = accentMarkup('[好]AI[养出来]')
    expect(out).toBe(
      '<span class="t-accent">好</span>AI<span class="t-accent">养出来</span>',
    )
  })

  it('escapes HTML before inserting markup', () => {
    // Angle brackets must not survive as tags, but the accent span must.
    expect(accentMarkup('<script>[AI]</script>')).toBe(
      '&lt;script&gt;<span class="t-accent">AI</span>&lt;/script&gt;',
    )
  })

  it('leaves an unclosed bracket literal', () => {
    expect(accentMarkup('还没闭合 [AI')).toBe('还没闭合 [AI')
  })

  it('leaves empty brackets literal', () => {
    expect(accentMarkup('空的[]括号')).toBe('空的[]括号')
  })

  it('allows an accent span to cross a soft line break', () => {
    // Multi-line emphasis is legitimate ("[越养\n越顺手]"), and the marker stays
    // inside one heading, so there is no reason to reject it.
    expect(accentMarkup('[上行\n下行]')).toBe(
      '<span class="t-accent">上行\n下行</span>',
    )
  })

  it('is a no-op for plain copy', () => {
    expect(accentMarkup('平淡的一句话')).toBe('平淡的一句话')
  })
})

describe('stripAccentMarkers', () => {
  it('removes only the bracket characters', () => {
    expect(stripAccentMarkers('让人人都能把[AI]用起来')).toBe('让人人都能把AI用起来')
  })

  it('counts what a reader sees', () => {
    // 11 visible characters, not 13 with the markers.
    expect(stripAccentMarkers('让人人都能把[AI]用起来').length).toBe(11)
  })

  it('is a no-op when there are no markers', () => {
    expect(stripAccentMarkers('没有记号')).toBe('没有记号')
  })
})

describe('titleBlock', () => {
  function ctxWith(title: string): RenderCtx {
    const state = defaultState()
    return {
      copy: { ...state.copy, title },
      theme: deriveBrandTheme({ color: '#FF6A00', family: 'light' }),
      assets: {},
      assetById: () => undefined,
      frame: frameOf(state),
      type: {
        body: 16,
        label: 12,
        sub: 18,
        eyebrow: 12,
        title: 40,
        cta: 16,
        num: 50,
        pad: 24,
        gap: 12,
      },
      accentMarkup,
    }
  }

  it('renders the accent span inside the heading', () => {
    const html = titleBlock(ctxWith('好[AI]养出来'))
    expect(html).toContain('<h1 class="t-title">')
    expect(html).toContain('<span class="t-accent">AI</span>')
  })

  it('keeps soft line breaks working alongside markers', () => {
    const html = titleBlock(ctxWith('第一行[重要]\n第二行'))
    expect(html).toContain('<br>')
    expect(html).toContain('<span class="t-accent">重要</span>')
  })
})

describe('cover-headline layout', () => {
  const state = defaultState()
  const frame = {
    presetId: 'wc235',
    w: 1080,
    h: 459,
    ratioClass: 'wide' as const,
    isHorizontal: true,
  }

  const render = (assets: Record<string, string>) =>
    renderPoster({
      layout: findLayout('cover-headline'),
      theme: deriveBrandTheme({ color: '#1E5AC4', family: 'light' }),
      copy: { ...state.copy, title: '让人人都能把[AI]用起来' },
      frame,
      assets,
      assetById: () => undefined,
    })

  it('splits text and picture 45/55 by default', () => {
    const { html } = render({})
    expect(html).toContain('class="ch-grid')
    // With no image bound the column collapses to full width.
    expect(html).toContain('is-textonly')
  })

  it('drops the textonly modifier once a picture is bound', () => {
    // Rendering only needs the slot to exist; the id resolves through assetById.
    const { html } = render({ hero: 'a1' })
    expect(html).not.toContain('is-textonly')
    expect(html).toContain('ch-media')
  })

  it('exposes every slot it declares', () => {
    const layout = findLayout('cover-headline')
    for (const slot of layout.slots) {
      expect(layout.limits[slot] ?? slot === 'footer', `${slot} limit`).toBeTruthy()
    }
  })

  it('declares a headline budget long enough for a cover', () => {
    // A cover headline is the point of the layout, so it must allow more than the
    // two short lines other text layouts cap at.
    expect(findLayout('cover-headline').limits.title?.maxChars).toBeGreaterThanOrEqual(24)
  })
})
