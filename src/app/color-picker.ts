import type { ColorRole, Theme } from '../poster/types'
import { contrastRatio, hexToRgb, mixHex, rgbToHsl, toHex } from '../themes/color'
import { clearRecentColors, loadRecentColors, rememberColor, MAX_RECENT } from './recent-colors'

/**
 * The colour popover.
 *
 * Layout follows Office's palette because that is the row people already know:
 * theme columns with tint/shade steps, a fixed standard row, recents, then a
 * custom area. The custom area is not redundant - the theme grid can only offer
 * colours derived from the current theme, and a brand colour has to come from
 * somewhere else.
 */

/** Role labels shown in the popover header. */
const ROLE_LABEL: Record<ColorRole, string> = {
  eyebrow: '小标题文字',
  title: '大标题文字',
  titleAccent: '大标题强调词',
  subtitle: '副标题文字',
  body: '辅助文案',
  cta: '按钮文字',
  footer: '落款文字',
  bullets: '要点列表',
  data: '数据数值',
  price: '价格',
  priceCurrency: '币种符号',
  priceWas: '原价',
  priceUnit: '价格单位',
  date: '日期 / 时间',
}

/** Which theme token each column starts from. */
type ColumnSpec = {
  id: string
  label: string
  /** Base colour; `null` marks the dynamic column computed per theme. */
  base: ((theme: Theme) => string) | null
}

const STEP_TINTS = [
  { label: 'base', mixTo: null as string | null, ratio: 0 },
  { label: 'tint 30', mixTo: '#FFFFFF', ratio: 0.3 },
  { label: 'tint 60', mixTo: '#FFFFFF', ratio: 0.6 },
  { label: 'shade 25', mixTo: '#000000', ratio: 0.25 },
  { label: 'shade 50', mixTo: '#000000', ratio: 0.5 },
  { label: 'shade 72', mixTo: '#000000', ratio: 0.72 },
]

/**
 * Tints mix toward pure white and shades toward pure black, not toward the paper.
 *
 * Office can mix toward white because it assumes a white page. A theme here may be
 * dark or light, so "toward paper" flips meaning between themes: on a light theme
 * it washes the colour out below 2:1, on a dark theme it crushes it the same way.
 * Absolute directions keep the column monotonic in lightness on either paper.
 */
function stepColor(base: string, step: (typeof STEP_TINTS)[number]): string {
  if (!step.mixTo || step.ratio === 0) return base.toUpperCase()
  return mixHex(base, step.mixTo, step.ratio)
}

/**
 * The accent, corrected until it is legible on the paper.
 *
 * Five themes ship an accent below 4.5:1 (cute 3.0, fresh 3.3, handdrawn 3.7,
 * organic 4.5, retro 4.4), which is fine for a rule or a dot and wrong for body
 * text. This column gives the same hue at a usable weight so the brand colour stays
 * recognisable.
 */
function readableAccent(theme: Theme): string {
  const { accent, paper, ink } = theme.tokens
  if (contrastRatio(accent, paper) >= 4.5) return accent.toUpperCase()
  // Walk toward whichever of ink/white has more contrast with the paper.
  const towardInk = contrastRatio(ink, paper) >= contrastRatio('#FFFFFF', paper)
  const target = towardInk ? ink : '#FFFFFF'
  for (let i = 1; i <= 20; i += 1) {
    const candidate = mixHex(accent, target, i * 0.05)
    if (contrastRatio(candidate, paper) >= 4.5) return candidate.toUpperCase()
  }
  return target.toUpperCase()
}

const COLUMNS: ColumnSpec[] = [
  { id: 'ink', label: '墨', base: (t) => t.tokens.ink },
  { id: 'muted', label: '次要', base: (t) => t.tokens.muted },
  { id: 'accent', label: '强调', base: (t) => t.tokens.accent },
  { id: 'accent2', label: '强调2', base: (t) => readableAccent(t) },
  { id: 'white', label: '白', base: () => '#FFFFFF' },
  { id: 'black', label: '黑', base: () => '#000000' },
  { id: 'contrast', label: '反白', base: (t) => neutralContrast(t) },
]

/** Whichever of white/black reads better on the theme paper. */
function neutralContrast(theme: Theme): string {
  return contrastRatio('#FFFFFF', theme.tokens.paper) >=
    contrastRatio('#000000', theme.tokens.paper)
    ? '#FFFFFF'
    : '#000000'
}

/** Office's fixed standard row. */
const STANDARD = [
  '#C00000',
  '#FF0000',
  '#FFC000',
  '#FFFF00',
  '#92D050',
  '#00B050',
  '#00B0F0',
  '#0070C0',
  '#002060',
  '#7030A0',
]

export interface ColorPickerOptions {
  role: ColorRole
  /** Header text. Defaults to the role's own label. */
  label?: string
  theme: Theme
  /** Currently applied colour for this role (override or theme default). */
  current: string
  /** True when the role has an override that can be reset. */
  overridden: boolean
  onPick: (color: string) => void
  onReset: () => void
}

let openPopover: HTMLElement | null = null
let teardown: (() => void) | null = null

function closePopover(): void {
  teardown?.()
  teardown = null
  if (openPopover) {
    openPopover.remove()
    openPopover = null
  }
}

/** Is a popover currently open? Used by the tests. */
export function isColorPopoverOpen(): boolean {
  return openPopover !== null
}

export function closeColorPopover(): void {
  closePopover()
}

function swatchStyle(color: string, size: string): string {
  return `width:${size};height:${size};background:${color};`
}

/**
 * A single palette cell. Carries its own tooltip with the hex, where it came from,
 * and its contrast on the paper - three facts that otherwise need a colour meter.
 */
function cell(color: string, title: string, onPick: (c: string) => void): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'cp-cell'
  btn.style.cssText = swatchStyle(color, '22px')
  btn.title = title
  btn.dataset.color = color.toUpperCase()
  if (/^#(FFFFFF|000000)$/i.test(color) || /^#[Ff][A-Fa-f]/.test(color)) {
    btn.dataset.light = 'true'
  }
  btn.addEventListener('click', () => onPick(color))
  return btn
}

/** Build the popover and return a function that positions it under `anchor`. */
export function openColorPicker(anchor: HTMLElement, opts: ColorPickerOptions): void {
  closePopover()
  const { role, label, theme, current, overridden, onPick, onReset } = opts
  const paper = theme.tokens.paper

  const root = document.createElement('div')
  root.className = 'cp-popover'
  root.dataset.role = role

  const apply = (color: string): void => {
    rememberColor(color)
    onPick(color)
    closePopover()
  }

  // ------------------------------------------------------------ header
  const head = document.createElement('div')
  head.className = 'cp-head'
  head.innerHTML = `<span class="cp-title">${label ?? ROLE_LABEL[role]}</span>
    <button class="cp-close" type="button" aria-label="关闭">×</button>`
  head.querySelector('.cp-close')?.addEventListener('click', closePopover)
  root.appendChild(head)

  // ------------------------------------------------------------ theme grid
  const themeSection = document.createElement('section')
  themeSection.className = 'cp-section'
  themeSection.innerHTML = '<h4>主题色</h4>'
  const grid = document.createElement('div')
  grid.className = 'cp-grid'
  grid.style.gridTemplateColumns = `repeat(${COLUMNS.length}, 22px)`

  // Column labels sit above the grid so the meaning of each column is visible.
  for (const col of COLUMNS) {
    const label = document.createElement('span')
    label.className = 'cp-col-label'
    label.textContent = col.label
    grid.appendChild(label)
  }
  for (const step of STEP_TINTS) {
    for (const col of COLUMNS) {
      const base = col.base ? col.base(theme) : '#000000'
      const color = stepColor(base, step)
      const ratio = contrastRatio(color, paper)
      const warn = ratio < 4.5 ? ' · 偏低' : ''
      const title = `${color} · ${col.label} ${step.label} · 对纸面 ${ratio.toFixed(1)}:1${warn}`
      const btn = cell(color, title, apply)
      btn.dataset.col = col.id
      btn.dataset.step = step.label
      if (ratio < 4.5) btn.dataset.warn = 'true'
      grid.appendChild(btn)
    }
  }
  themeSection.appendChild(grid)
  root.appendChild(themeSection)

  // ------------------------------------------------------------ standard
  const stdSection = document.createElement('section')
  stdSection.className = 'cp-section'
  stdSection.innerHTML = '<h4>标准色</h4>'
  const stdRow = document.createElement('div')
  stdRow.className = 'cp-row'
  for (const color of STANDARD) {
    stdRow.appendChild(
      cell(color, `${color} · 标准色 · 对纸面 ${contrastRatio(color, paper).toFixed(1)}:1`, apply),
    )
  }
  stdSection.appendChild(stdRow)
  root.appendChild(stdSection)

  // ------------------------------------------------------------ recent
  const recentSection = document.createElement('section')
  recentSection.className = 'cp-section'
  const recents = loadRecentColors()
  recentSection.innerHTML = `<div class="cp-section-head"><h4>最近使用</h4>${
    recents.length ? '<button class="cp-clear" type="button">清空</button>' : ''
  }</div>`
  const recentRow = document.createElement('div')
  recentRow.className = 'cp-row cp-row--recent'
  if (recents.length) {
    for (const color of recents) {
      recentRow.appendChild(cell(color, `${color} · 最近使用`, apply))
    }
  } else {
    recentRow.innerHTML = `<span class="cp-empty">选过的颜色会出现在这里（最多 ${MAX_RECENT} 个）</span>`
  }
  recentSection.appendChild(recentRow)
  recentSection.querySelector('.cp-clear')?.addEventListener('click', () => {
    clearRecentColors()
    recentRow.innerHTML = `<span class="cp-empty">已清空</span>`
    recentSection.querySelector('.cp-clear')?.remove()
  })
  root.appendChild(recentSection)

  // ------------------------------------------------------------ custom
  const custom = document.createElement('section')
  custom.className = 'cp-section cp-custom'
  custom.innerHTML = `
    <h4>自定义</h4>
    <div class="cp-custom-body">
      <canvas class="cp-sv" width="132" height="132"></canvas>
      <div class="cp-sliders">
        <label class="cp-slider"><span>H</span><input type="range" min="0" max="359" class="cp-h" /><output>0°</output></label>
        <label class="cp-slider"><span>S</span><input type="range" min="0" max="100" class="cp-s" /><output>0%</output></label>
        <label class="cp-slider"><span>V</span><input type="range" min="0" max="100" class="cp-v" /><output>0%</output></label>
        <div class="cp-hex-row">
          <span class="cp-preview" title="当前选中色"></span>
          <input class="cp-hex" type="text" maxlength="7" spellcheck="false" />
          <button class="cp-eyedrop btn btn--ghost" type="button" title="从屏幕取色">吸管</button>
        </div>
      </div>
    </div>`
  root.appendChild(custom)

  const sv = custom.querySelector<HTMLCanvasElement>('.cp-sv')!
  const hInput = custom.querySelector<HTMLInputElement>('.cp-h')!
  const sInput = custom.querySelector<HTMLInputElement>('.cp-s')!
  const vInput = custom.querySelector<HTMLInputElement>('.cp-v')!
  const hOut = hInput.nextElementSibling as HTMLOutputElement
  const sOut = sInput.nextElementSibling as HTMLOutputElement
  const vOut = vInput.nextElementSibling as HTMLOutputElement
  const hexInput = custom.querySelector<HTMLInputElement>('.cp-hex')!
  const preview = custom.querySelector<HTMLElement>('.cp-preview')!

  // Seed the custom area from whatever is applied now.
  const seed = rgbToHsl(current)
  let h = Math.round(seed.h * 360)
  let s = Math.round(seed.s * 100)
  let v = Math.round(seed.l * 100)

  const currentHex = (): string => hsvToHex(h, s / 100, v / 100)

  const drawSv = (): void => {
    const ctx = sv.getContext('2d')
    if (!ctx) return
    const { width, height } = sv
    ctx.fillStyle = `hsl(${h} 100% 50%)`
    ctx.fillRect(0, 0, width, height)
    const white = ctx.createLinearGradient(0, 0, width, 0)
    white.addColorStop(0, 'rgba(255,255,255,1)')
    white.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = white
    ctx.fillRect(0, 0, width, height)
    const black = ctx.createLinearGradient(0, 0, 0, height)
    black.addColorStop(0, 'rgba(0,0,0,0)')
    black.addColorStop(1, 'rgba(0,0,0,1)')
    ctx.fillStyle = black
    ctx.fillRect(0, 0, width, height)
  }

  const syncCustom = (): void => {
    const hex = currentHex()
    hOut.textContent = `${h}°`
    sOut.textContent = `${s}%`
    vOut.textContent = `${v}%`
    hInput.value = String(h)
    sInput.value = String(s)
    vInput.value = String(v)
    hexInput.value = hex
    const valid = /^#[0-9A-F]{6}$/.test(hex.toUpperCase())
    hexInput.classList.toggle('cp-hex--invalid', !valid)
    // The swatch tracks H/S/V live, so dragging the square updates it continuously
    // rather than only on apply.
    preview.style.background = hex
    preview.dataset.color = hex.toUpperCase()
    drawSv()
  }

  hInput.addEventListener('input', () => {
    h = Number(hInput.value)
    syncCustom()
  })
  sInput.addEventListener('input', () => {
    s = Number(sInput.value)
    syncCustom()
  })
  vInput.addEventListener('input', () => {
    v = Number(vInput.value)
    syncCustom()
  })

  hexInput.addEventListener('input', () => {
    const text = hexInput.value.trim()
    const full = text.length === 4 ? `#${text[1]}${text[1]}${text[2]}${text[2]}${text[3]}${text[3]}` : text
    if (!/^#[0-9A-Fa-f]{6}$/.test(full)) {
      hexInput.classList.add('cp-hex--invalid')
      return
    }
    hexInput.classList.remove('cp-hex--invalid')
    const hslValue = rgbToHsl(full)
    h = Math.round(hslValue.h * 360)
    s = Math.round(hslValue.s * 100)
    v = Math.round(hslValue.l * 100)
    syncCustom()
  })
  hexInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !hexInput.classList.contains('cp-hex--invalid')) {
      apply(currentHex())
    }
  })

  // Drag on the saturation/value square.
  const pickFromSquare = (ev: PointerEvent): void => {
    const rect = sv.getBoundingClientRect()
    const x = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width))
    const y = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height))
    s = Math.round(x * 100)
    v = Math.round((1 - y) * 100)
    syncCustom()
  }
  sv.addEventListener('pointerdown', (ev) => {
    sv.setPointerCapture(ev.pointerId)
    pickFromSquare(ev)
    const move = (e: PointerEvent): void => pickFromSquare(e)
    const up = (): void => {
      sv.removeEventListener('pointermove', move)
      sv.removeEventListener('pointerup', up)
    }
    sv.addEventListener('pointermove', move)
    sv.addEventListener('pointerup', up)
  })

  // Eyedropper, when the platform has it. Hidden rather than disabled so it does
  // not look broken on Firefox/Safari.
  const eyedrop = custom.querySelector<HTMLButtonElement>('.cp-eyedrop')!
  const EyeDropperCtor = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper
  if (!EyeDropperCtor) {
    eyedrop.hidden = true
  } else {
    eyedrop.addEventListener('click', async () => {
      try {
        const result = await new EyeDropperCtor().open()
        apply(result.sRGBHex)
      } catch {
        // The user cancelled the picker; leaving the popover open is correct.
      }
    })
  }

  syncCustom()

  // ------------------------------------------------------------ footer
  const foot = document.createElement('div')
  foot.className = 'cp-foot'
  const reset = document.createElement('button')
  reset.type = 'button'
  reset.className = 'cp-reset'
  reset.textContent = '恢复默认'
  reset.disabled = !overridden
  reset.addEventListener('click', () => {
    onReset()
    closePopover()
  })
  const applyBtn = document.createElement('button')
  applyBtn.type = 'button'
  applyBtn.className = 'cp-apply btn btn--primary'
  applyBtn.textContent = '应用'
  applyBtn.addEventListener('click', () => apply(currentHex()))
  foot.append(reset, applyBtn)
  root.appendChild(foot)

  document.body.appendChild(root)
  openPopover = root

  // Position under the anchor, flipping up when there is no room below.
  const rect = anchor.getBoundingClientRect()
  const pw = root.offsetWidth || 320
  const ph = root.offsetHeight || 420
  let left = rect.left
  if (left + pw > window.innerWidth - 8) left = Math.max(8, window.innerWidth - pw - 8)
  let top = rect.bottom + 6
  if (top + ph > window.innerHeight - 8) top = Math.max(8, rect.top - ph - 6)
  root.style.left = `${left}px`
  root.style.top = `${top}px`

  // Close on outside click and on Escape. A popover is a small control, so both
  // are expected here even though the modal dialogs require their close button.
  const onDocPointer = (ev: PointerEvent): void => {
    if (!root.contains(ev.target as Node) && ev.target !== anchor) closePopover()
  }
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') closePopover()
  }
  window.addEventListener('pointerdown', onDocPointer, true)
  window.addEventListener('keydown', onKey)
  teardown = () => {
    window.removeEventListener('pointerdown', onDocPointer, true)
    window.removeEventListener('keydown', onKey)
  }
}

/** HSV to hex. Hue in degrees, s/v in 0..1. */
function hsvToHex(h: number, s: number, v: number): string {
  const hh = ((h % 360) + 360) % 360
  const c = v * s
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1))
  const m = v - c
  let rgb: [number, number, number]
  if (hh < 60) rgb = [c, x, 0]
  else if (hh < 120) rgb = [x, c, 0]
  else if (hh < 180) rgb = [0, c, x]
  else if (hh < 240) rgb = [0, x, c]
  else if (hh < 300) rgb = [x, 0, c]
  else rgb = [c, 0, x]
  return toHex([
    (rgb[0] + m) * 255,
    (rgb[1] + m) * 255,
    (rgb[2] + m) * 255,
  ] as [number, number, number])
}

/** Exposed for the tests: the palette a given theme produces. */
export function themePalette(theme: Theme): { col: string; step: string; color: string }[] {
  const out: { col: string; step: string; color: string }[] = []
  for (const step of STEP_TINTS) {
    for (const col of COLUMNS) {
      const base = col.base ? col.base(theme) : '#000000'
      out.push({ col: col.label, step: step.label, color: stepColor(base, step) })
    }
  }
  return out
}

export { hexToRgb }
