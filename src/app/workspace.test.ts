import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LEGACY_KEY,
  autoName,
  createDoc,
  deleteDoc,
  duplicateDoc,
  getActiveId,
  hasWorkspace,
  listDocs,
  loadDoc,
  migrateLegacy,
  renameDoc,
  saveDoc,
  setActiveId,
} from './workspace'
import { defaultState } from './state'

/**
 * Multi-document workspace.
 *
 * The behaviour that matters is not "documents can be stored" but the invariants a
 * user would notice breaking: switching away never loses work, deleting the last
 * document does not leave the canvas empty, and an automatic name follows the
 * headline until someone overrides it.
 */

function memoryStorage(): void {
  const map = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
    clear: () => map.clear(),
  })
}

function stateWith(title: string) {
  const s = defaultState()
  s.copy.title = title
  return s
}

beforeEach(() => {
  vi.unstubAllGlobals()
  memoryStorage()
})

describe('autoName', () => {
  it('prefixes the month and day, then the headline stem', () => {
    const name = autoName('把每一天过成一件小事', [], new Date(2026, 7, 12))
    expect(name).toBe('0812_把每一天过成一件')
  })

  it('strips accent markers and whitespace', () => {
    expect(autoName('让人人[AI]都能用', [], new Date(2026, 7, 12))).toBe('0812_让人人AI都能用')
  })

  it('falls back to a numbered placeholder when there is no headline', () => {
    const first = autoName('', [], new Date(2026, 7, 12))
    expect(first).toBe('0812_未命名1')
    const second = autoName('', [{ name: first } as never], new Date(2026, 7, 12))
    expect(second).toBe('0812_未命名2')
  })
})

describe('document lifecycle', () => {
  it('creates a document and makes it active', () => {
    const doc = createDoc(stateWith('第一份'))
    expect(listDocs()).toHaveLength(1)
    expect(getActiveId()).toBe(doc.id)
    expect(hasWorkspace()).toBe(true)
  })

  it('lists newest first', () => {
    const a = createDoc(stateWith('A'), 1000)
    const b = createDoc(stateWith('B'), 2000)
    expect(listDocs().map((d) => d.id)).toEqual([b.id, a.id])
  })

  it('round-trips a document body', () => {
    const doc = createDoc(stateWith('存得住'))
    expect(loadDoc(doc.id)?.copy.title).toBe('存得住')
  })

  it('renames and locks the name', () => {
    const doc = createDoc(stateWith('原标题'))
    renameDoc(doc.id, '我自己起的')
    const after = listDocs().find((d) => d.id === doc.id)!
    expect(after.name).toBe('我自己起的')
    expect(after.nameLocked).toBe(true)
    // A later save must not overwrite a deliberate name.
    saveDoc(stateWith('改了标题'))
    expect(listDocs().find((d) => d.id === doc.id)!.name).toBe('我自己起的')
  })

  it('keeps following the headline while the name is not locked', () => {
    const doc = createDoc(stateWith('旧标题'))
    expect(listDocs().find((d) => d.id === doc.id)!.name).toContain('旧标题')

    saveDoc(stateWith('新标题'))
    expect(listDocs().find((d) => d.id === doc.id)!.name).toContain('新标题')
  })
})

describe('switching and deleting', () => {
  it('keeps each document separate', () => {
    const a = createDoc(stateWith('甲'))
    setActiveId(a.id)
    saveDoc(stateWith('甲改过'))

    const b = createDoc(stateWith('乙'))
    setActiveId(b.id)
    saveDoc(stateWith('乙改过'))

    expect(loadDoc(a.id)?.copy.title).toBe('甲改过')
    expect(loadDoc(b.id)?.copy.title).toBe('乙改过')
  })

  it('falls back to the most recent survivor when the active one is deleted', () => {
    const a = createDoc(stateWith('甲'), 1000)
    const b = createDoc(stateWith('乙'), 2000)
    setActiveId(a.id)

    const next = deleteDoc(a.id)
    expect(next?.id).toBe(b.id)
    expect(getActiveId()).toBe(b.id)
    expect(listDocs()).toHaveLength(1)
  })

  it('never leaves the workspace empty', () => {
    const only = createDoc(stateWith('唯一'))
    const next = deleteDoc(only.id)
    // A fresh blank document replaces it, so the canvas always has something to draw.
    expect(next).not.toBeNull()
    expect(listDocs()).toHaveLength(1)
    expect(next!.id).not.toBe(only.id)
  })

  it('duplicates content without sharing it', () => {
    const source = createDoc(stateWith('原件'))
    const copy = duplicateDoc(source.id)!
    expect(copy.name).toContain('副本')

    setActiveId(copy.id)
    saveDoc(stateWith('副本改过'))

    // Editing the copy must not touch the original.
    expect(loadDoc(source.id)?.copy.title).toBe('原件')
    expect(loadDoc(copy.id)?.copy.title).toBe('副本改过')
  })
})

describe('legacy migration', () => {
  it('adopts the old single slot as the first document', () => {
    const legacy = stateWith('改版前的那份')
    localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy))

    const migrated = migrateLegacy((raw) => JSON.parse(raw) as never)
    expect(migrated?.copy.title).toBe('改版前的那份')
    expect(listDocs()).toHaveLength(1)
    expect(getActiveId()).toBe(listDocs()[0]!.id)

    // The old key is deliberately preserved as a backup.
    expect(localStorage.getItem(LEGACY_KEY)).not.toBeNull()
  })

  it('does nothing when a workspace already exists', () => {
    createDoc(stateWith('已有'))
    localStorage.setItem(LEGACY_KEY, JSON.stringify(stateWith('旧的')))
    expect(migrateLegacy((raw) => JSON.parse(raw) as never)).toBeNull()
    expect(listDocs()).toHaveLength(1)
  })

  it('leaves the workspace alone when the legacy payload is corrupt', () => {
    localStorage.setItem(LEGACY_KEY, '{not json')
    const migrated = migrateLegacy(() => null)
    expect(migrated).toBeNull()
    expect(listDocs()).toHaveLength(0)
  })
})
