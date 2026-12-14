import type { AssetMap, BrandAsset, ColorRole, CopyModel, Frame, RatioClass } from '../poster/types'
import { COLOR_ROLES } from '../poster/types'
import { classify, isHorizontalFrame } from '../ratios/classify'
import { DEFAULT_RATIO_ID, findPreset } from '../ratios/presets'
import { DEFAULT_LAYOUT_ID } from '../poster/registry'
import { DEFAULT_THEME_ID } from '../themes'
import { SAMPLE_COPY, cloneCopy } from './sample'
import { createDoc, getActiveId, hasWorkspace, loadDoc, migrateLegacy, saveDoc } from './workspace'

export interface AppState {
  ratioId: string
  customSize: { w: number; h: number } | null
  layoutId: string
  themeId: string
  /** Theme derived from the brand logo colour, when one exists. */
  brandTheme: boolean
  copy: CopyModel
  assets: AssetMap
  /**
   * Per-role text colour overrides from the picker. A missing role follows the
   * theme. Cleared whenever the theme changes, because a colour chosen to work on
   * one paper is arbitrary on the next.
   */
  colorOverrides: Partial<Record<ColorRole, string>>
  favorites: string[]
  zoom: 'fit' | number
  showSlots: boolean
  outline: boolean
  /**
   * Whether the left panel is folded to a narrow rail.
   *
   * The rail keeps the two views a user switches between constantly (素材, 历史)
   * one click away while giving the canvas the width back. Collapsed is the state
   * that makes a 1080-wide poster comfortable on a laptop screen, so it is worth
   * persisting rather than resetting on every load.
   */
  leftCollapsed: boolean
  /**
   * Which section the expanded left panel shows. The rail exposes the same two
   * sections as icons; expanding lands on whichever one was last used.
   */
  leftView: 'copy' | 'assets' | 'history'
  /**
   * The combination preset last applied, for the topbar select to echo back.
   *
   * `null` means no preset is active - the canvas may still resemble one, but the
   * user has either changed canvas/layout/theme since, or never applied one. Keeping
   * this honest is what stops the select from claiming a preset the poster is not
   * using; the cold-start display falls back to the first preset without writing it
   * into state.
   */
  presetId: string | null
  /**
   * Inset stroke around the finished poster. Off by default so an older document
   * stays unchanged. Sizes are pixels on the authored canvas; export scales them
   * with the poster.
   */
  edgeFrame: EdgeFrame
}

/** Stroke drawn inside the canvas edge, above type and pictures. */
export interface EdgeFrame {
  enabled: boolean
  /** Gap from the canvas edge to the stroke, 0–40. */
  inset: number
  /** Stroke width, 1–12. */
  thickness: number
  /** Corner radius, 0–40. */
  radius: number
  /** `#RRGGBB`. */
  color: string
}

export const DEFAULT_EDGE_FRAME: EdgeFrame = {
  enabled: false,
  inset: 8,
  thickness: 2,
  radius: 16,
  color: '#FFFFFF',
}

function clampEdge(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n)))
}

/** Fill a saved stroke from defaults and keep each number inside its slider range. */
export function mergeEdgeFrame(saved: unknown): EdgeFrame {
  const base = DEFAULT_EDGE_FRAME
  if (!saved || typeof saved !== 'object') return { ...base }
  const raw = saved as Record<string, unknown>
  const color = typeof raw.color === 'string' ? raw.color.trim() : ''
  return {
    enabled: raw.enabled === true,
    inset: clampEdge(raw.inset, 0, 40, base.inset),
    thickness: clampEdge(raw.thickness, 1, 12, base.thickness),
    radius: clampEdge(raw.radius, 0, 40, base.radius),
    color: /^#[0-9A-Fa-f]{6}$/.test(color) ? color.toUpperCase() : base.color,
  }
}

export function frameOf(state: AppState): Frame {
  const preset = findPreset(state.ratioId)
  const w = state.customSize?.w ?? preset?.w ?? 1080
  const h = state.customSize?.h ?? preset?.h ?? 1440
  return {
    presetId: state.customSize ? 'custom' : state.ratioId,
    w,
    h,
    ratioClass: classify(w, h),
    isHorizontal: isHorizontalFrame(w, h),
  }
}

export function ratioClassOf(state: AppState): RatioClass {
  return frameOf(state).ratioClass
}

type Listener = (state: AppState, previous: AppState) => void

export class Store {
  private state: AppState
  private listeners = new Set<Listener>()

  constructor(initial?: AppState) {
    this.state = initial ?? defaultState()
  }

  get(): AppState {
    return this.state
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** Apply a patch and notify. Every mutation flows through here. */
  set(patch: Partial<AppState>, opts: { persist?: boolean } = {}): void {
    const previous = this.state
    const next = { ...this.state, ...patch }

    // A preset is a bundle of canvas + layout + theme. If one of those changes without
    // the caller also naming a preset, the poster no longer matches whatever preset the
    // select was showing, so the echo is cleared. `applyPreset` passes `presetId` in the
    // same patch, which is how "changing the canvas as part of applying a preset" is
    // distinguished from "the user picked a different canvas".
    if (patch.presetId === undefined) {
      const rebundled =
        ('ratioId' in patch && patch.ratioId !== previous.ratioId) ||
        ('customSize' in patch && patch.customSize !== previous.customSize) ||
        ('layoutId' in patch && patch.layoutId !== previous.layoutId) ||
        ('themeId' in patch && patch.themeId !== previous.themeId)
      if (rebundled && previous.presetId !== null) next.presetId = null
    }

    this.state = next
    for (const fn of this.listeners) fn(this.state, previous)
    if (opts.persist !== false) this.persist()
  }

  updateCopy(patch: Partial<CopyModel>): void {
    this.set({ copy: { ...this.state.copy, ...patch } })
  }

  persist(): void {
    // The current document is the saved document: the workspace holds the list, and
    // whatever is on the canvas is one entry in it. No explicit save action exists.
    saveDoc(this.state)
  }

  static restore(assets: BrandAsset[]): AppState {
    const base = defaultState()
    try {
      // First run after the workspace landed: adopt the old single slot so nobody
      // loses the poster they were working on.
      if (!hasWorkspace()) {
        const migrated = migrateLegacy((raw) => normalize(JSON.parse(raw), base, assets))
        if (migrated) return normalize(migrated, base, assets)
      }

      const activeId = getActiveId()
      if (!activeId) {
        // No index at all yet: start a blank document so the canvas always has one.
        createDoc(base)
        return base
      }

      const raw = loadDoc(activeId)
      if (!raw) return base
      return normalize(raw, base, assets)
    } catch {
      return base
    }
  }
}

/**
 * Coerce a saved document onto the current schema.
 *
 * Used both for the active document and for the pre-workspace migration, so the
 * normalisation rules only live in one place.
 */
function normalize(
  parsed: Partial<AppState>,
  base: AppState,
  assets: BrandAsset[],
): AppState {
  const known = new Set(assets.map((a) => a.id))
  const assign: AssetMap = {}
  for (const [slot, id] of Object.entries(parsed.assets ?? {})) {
    if (typeof id === 'string' && known.has(id)) assign[slot] = id
  }
  return {
    ...base,
    ...parsed,
    copy: mergeCopy(base.copy, parsed.copy),
    assets: assign,
    favorites: parsed.favorites?.length ? parsed.favorites : base.favorites,
    colorOverrides: mergeColorOverrides(parsed.colorOverrides),
    edgeFrame: mergeEdgeFrame(parsed.edgeFrame),
  }
}

/**
 * Merge saved copy onto the current schema.
 *
 * A shallow spread is not enough: `price` is an object, so an old save would
 * replace the whole thing and drop any field added since - which is exactly how
 * `price.currency` became `undefined` and crashed `.trim()` on boot. Nested objects
 * are merged key by key against the defaults, and missing or wrong-typed values
 * fall back rather than reaching the renderer.
 *
 * Unknown keys are dropped: the loaded state should match the schema, not carry
 * whatever an older build happened to write.
 */
function mergeCopy(base: CopyModel, saved: unknown): CopyModel {
  if (!saved || typeof saved !== 'object') return base
  const s = saved as Record<string, unknown>
  const str = (value: unknown, fallback: string): string =>
    typeof value === 'string' ? value : fallback
  const list = (value: unknown, fallback: string[]): string[] =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : fallback

  const priceRaw = (s.price ?? {}) as Record<string, unknown>
  // Saves from before the currency field existed stored the symbol inside the
  // values ("¥59" / "¥89"). Lift it out of `value` and strip it from `was`, so the
  // poster does not render "¥¥59" or "¥89¥59".
  const hasCurrencyField = typeof priceRaw.currency === 'string'
  const rawValue = str(priceRaw.value, base.price.value)
  const legacySymbol = hasCurrencyField ? null : (rawValue.match(/^([^\d.,\s]{1,3})\s*(.*)$/)?.[1] ?? null)
  const currency = hasCurrencyField ? (priceRaw.currency as string) : (legacySymbol ?? base.price.currency)
  const value = legacySymbol
    ? (rawValue.match(/^([^\d.,\s]{1,3})\s*(.*)$/)?.[2] ?? '')
    : rawValue
  // The struck-through price carries no symbol of its own; the prefix already
  // supplies it.
  const stripSymbol = (text: string): string =>
    legacySymbol && text.startsWith(legacySymbol) ? text.slice(legacySymbol.length).trim() : text
  const was = stripSymbol(str(priceRaw.was, base.price.was))

  return {
    eyebrow: str(s.eyebrow, base.eyebrow),
    title: str(s.title, base.title),
    subtitle: str(s.subtitle, base.subtitle),
    body: str(s.body, base.body),
    bullets: list(s.bullets, base.bullets),
    data: Array.isArray(s.data)
      ? s.data
          .filter((d): d is Record<string, unknown> => Boolean(d) && typeof d === 'object')
          .map((d) => ({ value: str(d.value, ''), label: str(d.label, '') }))
          // Drop rows that lost every field to the type check: an empty row would
          // render as a blank KPI entry.
          .filter((d) => d.value.length > 0 || d.label.length > 0)
      : base.data,
    cta: str(s.cta, base.cta),
    footer: str(s.footer, base.footer),
    price: {
      currency,
      value,
      was,
      unit: str(priceRaw.unit, base.price.unit),
    },
    date: str(s.date, base.date),
  }
}

/** Keep only colour overrides for roles this build knows how to render. */
function mergeColorOverrides(saved: unknown): Partial<Record<ColorRole, string>> {
  if (!saved || typeof saved !== 'object') return {}
  const out: Partial<Record<ColorRole, string>> = {}
  for (const role of COLOR_ROLES) {
    const value = (saved as Record<string, unknown>)[role]
    if (typeof value === 'string' && value.trim()) out[role] = value
  }
  return out
}

export function defaultState(): AppState {
  return {
    ratioId: DEFAULT_RATIO_ID,
    customSize: null,
    layoutId: DEFAULT_LAYOUT_ID,
    themeId: DEFAULT_THEME_ID,
    brandTheme: false,
    copy: cloneCopy(SAMPLE_COPY),
    assets: {},
    colorOverrides: {},
    favorites: [],
    zoom: 'fit',
    showSlots: false,
    outline: false,
    // Collapsed on first load: the canvas is the work surface, and a 1080-wide
    // poster needs the width more than the field list does.
    leftCollapsed: true,
    leftView: 'copy',
    presetId: null,
    edgeFrame: { ...DEFAULT_EDGE_FRAME },
  }
}

export function exportProject(state: AppState, assets: BrandAsset[]): string {
  const used = new Set(Object.values(state.assets))
  return JSON.stringify(
    {
      version: 1,
      savedAt: new Date().toISOString(),
      state,
      assets: assets.filter((a) => used.has(a.id) || a.role === 'logo'),
    },
    null,
    2,
  )
}

export function importProject(
  json: string,
): { state: Partial<AppState>; assets: BrandAsset[] } | { error: string } {
  try {
    const parsed = JSON.parse(json) as { state?: Partial<AppState>; assets?: BrandAsset[] }
    if (!parsed.state) return { error: '文件里没有 state 字段' }
    return { state: parsed.state, assets: parsed.assets ?? [] }
  } catch (err) {
    return { error: `JSON 解析失败：${(err as Error).message}` }
  }
}
