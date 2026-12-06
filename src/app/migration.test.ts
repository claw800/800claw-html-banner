import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Store, defaultState, frameOf } from './state'
import { cloneCopy, emptyCopy } from './sample'

/**
 * State migration.
 *
 * Saved projects outlive the schema that wrote them, so `restore()` has to merge
 * saved data onto the current shape rather than spread it over the top. A shallow
 * spread is what crashed boot with "Cannot read properties of undefined (reading
 * 'trim')" when `price` gained a `currency` field.
 */

const STORAGE_KEY = 'banner.project.v1'

function seedSaved(value: unknown): void {
  const map = new Map<string, string>()
  map.set(STORAGE_KEY, typeof value === 'string' ? value : JSON.stringify(value))
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
    clear: () => map.clear(),
  })
}

beforeEach(() => {
  vi.unstubAllGlobals()
})

describe('restore and schema drift', () => {
  it('keeps a saved price record that predates the currency field usable', () => {
    // Exactly the shape an older build wrote: three fields, no `currency`.
    seedSaved({
      copy: { title: '旧标题', price: { value: '¥59', unit: '', was: '¥89' } },
    })
    const state = Store.restore([])
    // Every price field is a string, so nothing downstream can hit `.trim()` on
    // undefined.
    for (const key of ['currency', 'value', 'unit', 'was'] as const) {
      expect(typeof state.copy.price[key], key).toBe('string')
    }
  })

  it('lifts a legacy inline symbol out of the price value', () => {
    // Before the split, "¥59" was one string. Naively defaulting `currency` to ¥
    // would render "¥¥59".
    seedSaved({ copy: { price: { value: '¥59', unit: '', was: '¥89' } } })
    const state = Store.restore([])
    expect(state.copy.price.currency).toBe('¥')
    expect(state.copy.price.value).toBe('59')
  })

  it('strips the legacy symbol from the struck-through price too', () => {
    // Otherwise the poster renders "¥89 ¥ 59" - two symbols, one per field.
    seedSaved({ copy: { price: { value: '¥59', unit: '', was: '¥89' } } })
    const state = Store.restore([])
    expect(state.copy.price.was).toBe('89')
  })

  it('does not duplicate the symbol when the saved value has none', () => {
    seedSaved({ copy: { price: { value: '59', unit: '元', was: '' } } })
    const state = Store.restore([])
    expect(state.copy.price.currency).toBe('¥')
    expect(state.copy.price.value).toBe('59')
  })

  it('preserves an explicit saved currency', () => {
    seedSaved({ copy: { price: { currency: '$', value: '59', unit: '', was: '' } } })
    const state = Store.restore([])
    expect(state.copy.price.currency).toBe('$')
    expect(state.copy.price.value).toBe('59')
  })

  it('fills missing scalar copy fields from the defaults', () => {
    seedSaved({ copy: { title: '只有标题' } })
    const state = Store.restore([])
    const base = defaultState().copy
    expect(state.copy.title).toBe('只有标题')
    expect(state.copy.subtitle).toBe(base.subtitle)
    expect(state.copy.footer).toBe(base.footer)
  })

  it('drops wrong-typed values instead of passing them through', () => {
    seedSaved({ copy: { title: 42, bullets: 'not an array', price: 'not an object' } })
    const state = Store.restore([])
    const base = defaultState().copy
    expect(state.copy.title).toBe(base.title)
    expect(state.copy.bullets).toEqual(base.bullets)
    expect(state.copy.price.currency).toBe(base.price.currency)
  })

  it('rebuilds data rows and ignores malformed entries', () => {
    seedSaved({
      copy: { data: [{ value: '180', label: '页数' }, null, { value: 5 }, 'nope'] },
    })
    const state = Store.restore([])
    expect(state.copy.data).toEqual([{ value: '180', label: '页数' }])
  })

  it('drops colour overrides for roles the build no longer knows', () => {
    seedSaved({ colorOverrides: { title: '#123456', removedRole: '#ffffff', body: '' } })
    const state = Store.restore([])
    expect(state.colorOverrides).toEqual({ title: '#123456' })
  })

  it('survives a corrupt payload', () => {
    seedSaved('{not json')
    expect(() => Store.restore([])).not.toThrow()
    expect(Store.restore([]).copy.title).toBe(defaultState().copy.title)
  })

  it('survives a payload that is not an object', () => {
    seedSaved('"just a string"')
    expect(() => Store.restore([])).not.toThrow()
  })

  it('returns defaults when nothing is saved', () => {
    seedSaved(null as unknown as string)
    expect(Store.restore([]).ratioId).toBe(defaultState().ratioId)
  })

  it('keeps a restored state renderable end to end', () => {
    // The regression that started this: a legacy save must still produce a frame
    // and a copy model the poster can render.
    seedSaved({ layoutId: 'price-tag', ratioId: 'wc235', copy: { price: { value: '¥59' } } })
    const state = Store.restore([])
    const frame = frameOf(state)
    expect(frame.w).toBeGreaterThan(0)
    expect(state.copy.price.currency.length).toBeGreaterThan(0)
    expect(state.copy.price.value.length).toBeGreaterThan(0)
  })
})

describe('copy helpers', () => {
  it('clones nested price so edits do not leak', () => {
    const base = emptyCopy()
    base.price.currency = '¥'
    const copy = cloneCopy(base)
    copy.price.currency = '$'
    expect(base.price.currency).toBe('¥')
  })
})
