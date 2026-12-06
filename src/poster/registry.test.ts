import { describe, expect, it } from 'vitest'
import {
  LAYOUTS,
  FAMILIES,
  findLayout,
  layoutHint,
  layoutsFor,
  nearestLayout,
  unavailableReason,
} from '../poster/registry'
import { RATIO_CLASSES } from '../ratios/classify'
import type { CopyModel, SlotId } from '../poster/types'
import { emptyCopy } from '../app/sample'

const ALL_SLOTS: SlotId[] = [
  'eyebrow',
  'title',
  'subtitle',
  'body',
  'bullets',
  'data',
  'cta',
  'footer',
  'price',
  'date',
]

function copyWithAllSlots(): CopyModel {
  return {
    eyebrow: 'eyebrow',
    title: '标题',
    subtitle: '副标题',
    body: '正文内容',
    bullets: ['一', '二', '三'],
    data: [
      { value: '1', label: 'a' },
      { value: '2', label: 'b' },
      { value: '3', label: 'c' },
    ],
    cta: '立即',
    footer: '落款',
    price: { currency: '¥', value: '1', unit: '', was: '' },
    date: '1.1',
  }
}

describe('layout registry', () => {
  it('ships exactly 24 layouts', () => {
    expect(LAYOUTS).toHaveLength(24)
  })

  it('covers 5 families, with the text family carrying the cover headline', () => {
    expect(FAMILIES).toHaveLength(5)
    const counts = Object.fromEntries(
      FAMILIES.map((fam) => [fam.id, LAYOUTS.filter((l) => l.family === fam.id).length]),
    )
    // The cover headline joined the text family; the plain photo family added three
    // to the image family, which now carries the most layouts.
    expect(counts.text).toBe(5)
    expect(counts.image).toBe(7)
    expect(counts.data).toBe(4)
    expect(counts.commerce).toBe(4)
    expect(counts.typographic).toBe(4)
  })

  it('lets type-dominant layouts grow their headline', () => {
    // "Type-dominant" means the headline carries the composition: the text family,
    // the full-bleed image layouts (picture is a background), and the layouts whose
    // price/figure furniture sits in a corner rather than owning the whole column.
    const growing = LAYOUTS.filter((l) => l.growTitle).map((l) => l.id).sort()
    expect(growing).toEqual(
      [
        'compare',
        'coupon',
        'cover-headline',
        'duotone',
        'editorial',
        'fullbleed',
        'hero-center',
        'kpi',
        'plain-center',
        'plain-left',
        'plain-right',
        'price-tag',
        'series',
        'split',
        'stack',
      ].sort(),
    )
  })

  it('keeps growth off where a picture or grid owns the composition', () => {
    // `window` and `mosaic` place the picture in its own frame; a grown headline
    // would take the cells the pictures need. `ledger` is a table first.
    for (const id of ['window', 'mosaic', 'ledger', 'podium']) {
      expect(findLayout(id).growTitle ?? false, id).toBe(false)
    }
  })

  it('sets a tighter title line-height where the headline is display type', () => {
    for (const id of [
      'cover-headline',
      'duotone',
      'fullbleed',
      'plain-left',
      'plain-right',
      'plain-center',
    ]) {
      const layout = findLayout(id)
      expect(layout.titleLineHeight, id).toBeGreaterThan(0.9)
      expect(layout.titleLineHeight!, id).toBeLessThan(1.08)
    }
  })

  it('has unique ids', () => {
    expect(new Set(LAYOUTS.map((l) => l.id)).size).toBe(24)
  })

  it('declares a non-empty class list using only known classes', () => {
    for (const layout of LAYOUTS) {
      expect(layout.classes.length, layout.id).toBeGreaterThan(0)
      for (const cls of layout.classes) {
        expect(RATIO_CLASSES, `${layout.id} declares ${cls}`).toContain(cls)
      }
    }
  })

  it('covers every ratio class with at least one layout', () => {
    for (const cls of RATIO_CLASSES) {
      expect(layoutsFor(cls).length, cls).toBeGreaterThan(0)
    }
  })

  it('only consumes slots that exist in the copy model', () => {
    for (const layout of LAYOUTS) {
      for (const slot of layout.slots) {
        expect(ALL_SLOTS, `${layout.id} slot ${slot}`).toContain(slot)
      }
    }
  })

  it('declares limits for every slot it consumes', () => {
    for (const layout of LAYOUTS) {
      for (const slot of layout.slots) {
        // Footer/cta are short by nature; every other slot the layout renders
        // should carry a character budget so the editor can warn before overflow.
        if (!['footer'].includes(slot)) {
          expect(layout.limits[slot], `${layout.id} missing limit for ${slot}`).toBeDefined()
        }
      }
    }
  })

  it('gives every layout at least one image slot declaration', () => {
    // Even text-only layouts expose a logo well so brand assets always have a home.
    for (const layout of LAYOUTS) {
      expect(layout.images.length, layout.id).toBeGreaterThan(0)
    }
  })

  it('shares one slot key at most once', () => {
    for (const layout of LAYOUTS) {
      const keys = layout.images.map((i) => i.slot)
      expect(new Set(keys).size, layout.id).toBe(keys.length)
    }
  })

  it('has non-empty css and render for every layout', () => {
    for (const layout of LAYOUTS) {
      expect(layout.css.trim().length, layout.id).toBeGreaterThan(50)
      expect(typeof layout.render, layout.id).toBe('function')
    }
  })

  it('falls back to the first layout for an unknown id', () => {
    expect(findLayout('nope').id).toBe(LAYOUTS[0]!.id)
  })
})

describe('plain photo family', () => {
  const ids = ['plain-left', 'plain-right', 'plain-center']

  it('ships one variant per horizontal alignment', () => {
    for (const id of ids) expect(findLayout(id).id).toBe(id)
  })

  it('shares one stylesheet across the three variants', () => {
    // The variants differ only in which class the alignment rules key on. If one
    // copy drifted, the other two would keep working and the odd one out would be
    // invisible until someone opened that exact layout - so the invariant is
    // asserted rather than assumed.
    const sheets = ids.map((id) => findLayout(id).css.trim())
    expect(new Set(sheets).size).toBe(1)
  })

  it('keys its alignment rules on all three root classes', () => {
    const css = findLayout('plain-left').css
    for (const id of ids) expect(css, id).toContain(`.L-${id}`)
  })

  it('declares no scrim or tint layer of its own', () => {
    // `fullbleed` adds a gradient and `duotone` a multiply tint. This family is the
    // one that leaves the photograph alone, so neither may creep back in.
    const css = findLayout('plain-left').css
    expect(css).not.toContain('linear-gradient')
    expect(css).not.toContain('mix-blend-mode')
    expect(css).not.toContain('filter:')
  })

  it('takes ink-on-paper type over the picture, like the other background layouts', () => {
    for (const id of ids) {
      const layout = findLayout(id)
      expect(layout.textColors?.title, id).toBe('paper')
      expect(layout.textColors?.subtitle, id).toBe('paper')
      expect(layout.textColors?.cta, id).toBe('ink')
    }
  })

  it('requires exactly one picture and supports every ratio class', () => {
    for (const id of ids) {
      const layout = findLayout(id)
      expect(layout.needs.images, id).toBe(1)
      const background = layout.images.find((i) => i.role === 'background')
      expect(background, id).toBeDefined()
      expect(background!.required, id).toBe(true)
      expect(layout.classes, id).toHaveLength(RATIO_CLASSES.length)
    }
  })
})

describe('nearestLayout fallback', () => {
  it('keeps the current layout when the class is supported', () => {
    expect(nearestLayout('stack', 'square')).toBe('stack')
  })

  it('moves within the same family when the class is unsupported', () => {
    const next = nearestLayout('podium', 'strip')
    expect(findLayout(next).classes).toContain('strip')
  })

  it('still keeps an image-hungry layout when no image exists', () => {
    // A missing image must never force a layout switch: the layout's own wells
    // are where the image goes, so blocking on it would be a deadlock.
    expect(nearestLayout('fullbleed', 'portrait')).toBe('fullbleed')
  })

  it('returns a class-compatible layout for every class', () => {
    for (const cls of RATIO_CLASSES) {
      const id = nearestLayout('podium', cls)
      expect(findLayout(id).classes, cls).toContain(cls)
    }
  })
})

describe('layout availability', () => {
  it('never blocks on missing images, only on canvas shape', () => {
    for (const layout of LAYOUTS) {
      for (const cls of RATIO_CLASSES) {
        const reason = unavailableReason(layout, cls)
        if (layout.classes.includes(cls)) {
          expect(reason, `${layout.id} / ${cls}`).toBeNull()
        } else {
          expect(reason, `${layout.id} / ${cls}`).not.toBeNull()
        }
      }
    }
  })

  it('reports a soft hint for an unfulfilled image requirement', () => {
    const split = findLayout('split')
    expect(layoutHint(split, 0, false)).toContain('图片')
    expect(layoutHint(split, 1, false)).toBeNull()
  })

  it('reports a price hint only when the layout wants a price', () => {
    const podium = findLayout('podium')
    expect(layoutHint(podium, 1, false)).toContain('价格')
    expect(layoutHint(podium, 1, true)).toBeNull()
    expect(layoutHint(findLayout('quote'), 0, false)).toBeNull()
  })

  it('reports no hint once every requirement is met', () => {
    for (const layout of LAYOUTS) {
      expect(layoutHint(layout, 4, true), layout.id).toBeNull()
    }
  })
})

describe('copy model', () => {
  it('starts empty from the editor helper', () => {
    const copy = emptyCopy()
    expect(copy.title).toBe('')
    expect(copy.bullets).toEqual([])
    expect(copy.price.value).toBe('')
  })

  it('keeps every declared slot addressable', () => {
    const copy = copyWithAllSlots() as unknown as Record<string, unknown>
    for (const slot of ALL_SLOTS) {
      expect(copy[slot], slot).toBeDefined()
    }
  })
})
