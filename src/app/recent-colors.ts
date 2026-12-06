/**
 * Recently used colours.
 *
 * Deliberately global rather than per-project: a colour someone reaches for is a
 * property of their taste, not of the poster they happened to be editing. That is
 * how Office treats its "Recent Colours" row, and it is what makes the row
 * useful on the next document.
 */

const STORAGE_KEY = 'banner.recentColors.v1'
const MAX_RECENT = 20

function normalise(value: string): string {
  const text = value.trim().toUpperCase()
  return /^#[0-9A-F]{6}$/.test(text) ? text : ''
}

export function loadRecentColors(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((v): v is string => typeof v === 'string')
      .map(normalise)
      .filter(Boolean)
      .slice(0, MAX_RECENT)
  } catch {
    // Private mode or corrupt payload: an empty row is fine, the picker still works.
    return []
  }
}

function save(list: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    // Quota or private mode: the row resets on reload, nothing else breaks.
  }
}

/**
 * Record a colour and return the new list. Re-using an existing colour moves it to
 * the front rather than duplicating it, so the row reflects recency, not history.
 */
export function rememberColor(color: string): string[] {
  const hex = normalise(color)
  if (!hex) return loadRecentColors()
  const current = loadRecentColors().filter((c) => c !== hex)
  const next = [hex, ...current].slice(0, MAX_RECENT)
  save(next)
  return next
}

export function clearRecentColors(): string[] {
  save([])
  return []
}

export { MAX_RECENT }
