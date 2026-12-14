import { domToCanvas } from 'modern-screenshot'
import type { Options } from 'modern-screenshot'
import type { BrandAsset, ColorRole, CopyModel, Frame, PosterLayout, Theme } from '../poster/types'
import type { AppState, EdgeFrame } from './state'
import { findLayout, LAYOUTS } from '../poster/registry'
import {
  renderPoster,
  frameVars,
  themeVars,
  titleLineHeightVar,
  textColorVars,
  resolveTextColors,
} from '../poster/render'
import { autoFit } from '../poster/fit'

/**
 * Everything needed to draw a poster from scratch.
 *
 * The exporter cannot capture the on-stage element, because the stage scales it
 * down to fit the viewport (`transform: scale(0.74)` for a 1080px canvas in an
 * 800px slot). Capturing that node yields an 800px-wide render pasted into a
 * 1080px canvas - the content occupies only the middle and everything outside it
 * is transparent. That is why a "2x" export looked soft: the 2x only enlarged an
 * 800px render rather than drawing at 2160px.
 *
 * So export renders its own node at the frame's true size, with no transform, and
 * lets the requested output size drive the raster scale.
 */
export interface PosterSpec {
  layout: PosterLayout
  theme: Theme
  copy: CopyModel
  frame: Frame
  assets: Record<string, string>
  assetById: (id: string) => BrandAsset | undefined
  colorOverrides?: Partial<Record<ColorRole, string>>
  edgeFrame?: EdgeFrame
}

/**
 * Build an off-screen poster node at its authored size.
 *
 * The caller must remove the host when done. The node is a full re-render rather
 * than a clone of the visible one: a clone inherits the stage transform, and
 * stripping it would leave the auto-fit numbers describing a different box than
 * the one being measured.
 */
function buildPosterNode(spec: PosterSpec): { node: HTMLElement; host: HTMLElement } {
  const { layout, theme, copy, frame, assets, assetById, colorOverrides, edgeFrame } = spec
  const { html, classes } = renderPoster({
    layout,
    theme,
    copy,
    frame,
    assets,
    assetById,
    colorOverrides,
    edgeFrame,
  })
  const node = document.createElement('article')
  node.className = classes
  const colors = resolveTextColors(theme, layout, colorOverrides)
  node.style.cssText = `${themeVars(theme)};${frameVars(frame)};${titleLineHeightVar(
    layout,
  )};${textColorVars(colors)};width:${frame.w}px;height:${frame.h}px`
  node.innerHTML = html

  const host = document.createElement('div')
  // `contain: layout size` keeps the off-screen box from contributing to the
  // document's scroll size, and `opacity: 0` keeps it invisible without
  // `display: none` (which would stop layout from running at all).
  host.style.cssText =
    'position:fixed;left:-20000px;top:0;pointer-events:none;opacity:0;contain:layout size'
  host.appendChild(node)
  document.body.appendChild(host)

  // Same adaptation the editor runs, so the exported type size is the one the user
  // saw rather than the authored default.
  autoFit(node, frame, layout.growTitle ?? false)
  return { node, host }
}

/** Largest canvas Chrome will rasterise without returning a blank image. */
const MAX_CANVAS_PIXELS = 268_435_456 // 16384 * 16384
const MAX_CANVAS_SIDE = 16_384

/** Refuse sizes that would silently produce a blank image. */
export function outputSizeProblem(w: number, h: number): string | null {
  if (w < 1 || h < 1) return '导出尺寸无效'
  if (Math.max(w, h) > MAX_CANVAS_SIDE) {
    return `导出尺寸 ${w}×${h} 超过浏览器上限 ${MAX_CANVAS_SIDE}px`
  }
  if (w * h > MAX_CANVAS_PIXELS) {
    return `导出像素数超出浏览器上限，请降低倍数或换小画幅`
  }
  return null
}

/**
 * Rasterise a poster at an exact output size.
 *
 * `outW`/`outH` are explicit rather than a multiplier because print presets round
 * differently: A4 at 96dpi is 794x1123, and 3.125x would give 2481x3509 instead of
 * the exact 2480x3508. The raster scale is derived from them, so a 1080px canvas
 * exported at 2160px is genuinely drawn at 2160px.
 */
export async function exportPng(spec: PosterSpec, outW: number, outH: number): Promise<Blob> {
  const problem = outputSizeProblem(outW, outH)
  if (problem) throw new Error(problem)

  const { node, host } = buildPosterNode(spec)
  try {
    const scale = outW / spec.frame.w
    const canvas = await domToCanvas(node, {
      width: spec.frame.w,
      height: spec.frame.h,
      scale: Math.max(0.25, Math.min(scale, 16)),
      // Opaque background: a transparent edge on a finished poster reads as a
      // rendering bug, and every layout paints its own paper anyway.
      backgroundColor: null,
    } satisfies Options)
    if (canvas.width !== outW || canvas.height !== outH) {
      return canvasToBlob(resizeCanvas(canvas, outW, outH))
    }
    return canvasToBlob(canvas)
  } finally {
    host.remove()
  }
}

/** Resample to an exact target size when the multiplier could not hit it. */
function resizeCanvas(src: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d')
  if (ctx) {
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(src, 0, 0, w, h)
  }
  return out
}

/**
 * Copy to the clipboard at 2x.
 *
 * Scale 1 on a 1080px canvas yields a 1080px image, which looks soft the moment it
 * is pasted into a document and shown at any larger size. 2x is the cheapest step
 * that removes that softness without a noticeable encode delay.
 */
export async function copyPng(spec: PosterSpec, factor = 2): Promise<void> {
  const outW = Math.round(spec.frame.w * factor)
  const outH = Math.round(spec.frame.h * factor)
  const blob = await exportPng(spec, outW, outH)
  const ClipboardItemCtor = (window as unknown as { ClipboardItem?: typeof ClipboardItem })
    .ClipboardItem
  if (!navigator.clipboard?.write || !ClipboardItemCtor) {
    throw new Error('当前浏览器不支持写剪贴板，请改用「导出 PNG」')
  }
  await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': blob })])
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('canvas.toBlob returned null'))
    }, 'image/png')
  })
}

/**
 * Contact sheet: every layout the current canvas supports, at a fixed tile size,
 * rendered off-screen then composited into one image. This is the fastest way to
 * see that 20 layouts are genuinely 20 designs rather than one recoloured.
 */
export async function exportContactSheet(
  state: AppState,
  themes: Theme[],
  assetById: (id: string) => BrandAsset | undefined,
  frameOfState: (s: AppState) => Frame,
): Promise<Blob> {
  const frame = frameOfState(state)
  const theme = themes.find((t) => t.id === state.themeId) ?? themes[0]
  if (!theme) throw new Error('找不到当前主题')

  const usable = LAYOUTS.filter((l) => l.classes.includes(frame.ratioClass))
  if (!usable.length) throw new Error('当前画幅没有可用版式')

  const cols = Math.min(5, usable.length)
  const rows = Math.ceil(usable.length / cols)
  const tileW = 384
  const tileH = Math.round((tileW * frame.h) / frame.w)
  const gap = 16
  const labelH = 34
  const margin = 24

  const ratio = window.devicePixelRatio > 1 ? 2 : 1
  const cssW = margin * 2 + cols * tileW + (cols - 1) * gap
  const cssH = margin * 2 + rows * (tileH + labelH) + (rows - 1) * gap

  const out = document.createElement('canvas')
  out.width = Math.round(cssW * ratio)
  out.height = Math.round(cssH * ratio)
  const ctx = out.getContext('2d')
  if (!ctx) throw new Error('canvas 2d unavailable')
  ctx.scale(ratio, ratio)
  ctx.fillStyle = '#F4F4F2'
  ctx.fillRect(0, 0, cssW, cssH)

  ctx.fillStyle = '#5A5A58'
  ctx.font = '500 13px "Noto Sans SC", "Microsoft YaHei", sans-serif'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(
    `${usable.length} 种版式 · 主题 ${theme.label['zh-CN']} · ${frame.w}×${frame.h} · ${findLayout(state.layoutId).label}`,
    margin,
    margin - 8,
  )

  const host = document.createElement('div')
  host.style.cssText =
    'position:fixed;left:-20000px;top:0;pointer-events:none;opacity:0;contain:layout size'
  document.body.appendChild(host)

  try {
    for (let i = 0; i < usable.length; i += 1) {
      const layout = usable[i]!
      const { html, classes } = renderPoster({
        layout,
        theme,
        copy: state.copy,
        frame,
        assets: state.assets,
        assetById,
      })
      const node = document.createElement('article')
      node.className = classes
      node.style.cssText = `${themeVars(theme)};${frameVars(frame)};${titleLineHeightVar(
        layout,
      )};width:${frame.w}px;height:${frame.h}px`
      node.innerHTML = html
      host.appendChild(node)

      // Match the editor exactly: run the same up-then-down fit so the sheet shows
      // the type size a user would actually get, not an approximation.
      autoFit(node, frame, layout.growTitle ?? false)

      const canvas = await domToCanvas(node, {
        width: frame.w,
        height: frame.h,
        scale: tileW / frame.w,
      } satisfies Options)

      const col = i % cols
      const row = Math.floor(i / cols)
      const x = margin + col * (tileW + gap)
      const y = margin + row * (tileH + labelH + gap) + 6
      ctx.drawImage(canvas, x, y, tileW, tileH)
      ctx.fillStyle = '#1A1A1A'
      ctx.font = '600 15px "Noto Sans SC", "Microsoft YaHei", sans-serif'
      ctx.textBaseline = 'middle'
      ctx.fillText(layout.label, x, y + tileH + 18)
      ctx.fillStyle = '#8E8A82'
      ctx.font = '500 12px "Noto Sans SC", "Microsoft YaHei", sans-serif'
      ctx.fillText(layout.id, x + 52, y + tileH + 18)
      host.removeChild(node)
    }
  } finally {
    host.remove()
  }

  return canvasToBlob(out)
}
