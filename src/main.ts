import './poster/styles/base.css'
import './app/ui.css'

import { mountLayoutStyles } from './poster/styles/mount'
import { Store, defaultState, exportProject, frameOf, importProject, mergeEdgeFrame, DEFAULT_EDGE_FRAME } from './app/state'
import type { AppState, EdgeFrame } from './app/state'
import { SAMPLE_COPY, cloneCopy } from './app/sample'
import { renderPoster, frameVars, themeVars, titleLineHeightVar, resolveTextColors, textColorVars } from './poster/render'
import { openColorPicker } from './app/color-picker'
import {
  LAYOUTS,
  FAMILIES,
  findLayout,
  nearestLayout,
  layoutHint,
  unavailableReason,
} from './poster/registry'
import { typeScale } from './ratios/typography'
import { stripAccentMarkers } from './poster/primitives'
import {
  DEFAULT_FAVORITES,
  RATIO_GROUPS,
  RATIO_PRESETS,
  findPreset,
  searchPresets,
} from './ratios/presets'
import { presetClass, ratioLabel, classify } from './ratios/classify'
import { THEMES, defaultThemes, extendedThemes, findTheme } from './themes'
import { themeBadge, validateTheme } from './themes/validate'
import { contrastRatio } from './themes/color'
import { deriveBrandTheme, enforceBrandContrast, sampleDominantColor } from './themes/brand'
import { deleteAsset, ingestFile, loadAssets, loadImage, putAsset, suggestRole } from './assets/store'
import type { Theme } from './poster/types'
import type { BrandAsset, ColorRole, Frame, PosterLayout, RatioPreset } from './poster/types'
import type { PosterSpec } from './app/exporter'
import {
  copyPng,
  exportContactSheet,
  exportPng,
  outputSizeProblem,
} from './app/exporter'
import { recommend } from './app/recommender'
import { PRESETS } from './app/presets'
import {
  autoName,
  createDoc,
  deleteDoc,
  duplicateDoc,
  getActiveId,
  listDocs,
  loadDoc,
  renameDoc,
  setActiveId,
} from './app/workspace'
import { autoFit } from './poster/fit'
import { setFontWarningSink, verifyFonts } from './fonts'
import {
  LoginError,
  SESSION_STORAGE_KEY,
  accountLabel,
  browserSession,
  DEFAULT_API_BASE,
  type CustomerProfile,
} from './app/session'
import { capturePoster, restorePosterPatch, runPosterTurn, type PosterSnapshot } from './app/copilot'

const FALLBACK_FONTS = ['Noto Sans SC', 'HarmonyOS Sans SC', 'Noto Serif SC', 'Microsoft YaHei']

let assets: BrandAsset[] = []
let brandTheme: Theme | null = null
let lastBrandTheme: Theme | null = null
let toastTimer = 0

const store = new Store()
const session = browserSession()
const assetIndex = new Map<string, BrandAsset>()

function assetById(id: string): BrandAsset | undefined {
  return assetIndex.get(id)
}

function allThemes(): Theme[] {
  return brandTheme ? [...THEMES, brandTheme] : THEMES
}

function activeTheme(state: AppState): Theme {
  return findTheme(state.themeId, brandTheme ? [brandTheme] : [])
}

function reindex(): void {
  assetIndex.clear()
  for (const a of assets) assetIndex.set(a.id, a)
}

function toast(message: string, kind: 'ok' | 'warn' | 'error' = 'ok'): void {
  const el = document.getElementById('toast')
  if (!el) return
  el.textContent = message
  el.dataset.kind = kind
  el.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    el.hidden = true
  }, 2800)
}

function imageCount(state: AppState): number {
  return Object.values(state.assets).filter(Boolean).length
}

function hasPriceValue(state: AppState): boolean {
  const value = state.copy?.price?.value
  return typeof value === 'string' && value.trim().length > 0
}

// ------------------------------------------------------------------ rendering

function mountPoster(): void {
  const state = store.get()
  const frame = frameOf(state)
  const layout = findLayout(state.layoutId)
  const theme = activeTheme(state)
  const { html, classes } = renderPoster({
    layout,
    theme,
    copy: state.copy,
    frame,
    assets: state.assets,
    assetById,
    // Reveal optional empty wells so every layout has a clickable entry point.
    showSlots: state.showSlots,
    colorOverrides: state.colorOverrides,
    edgeFrame: state.edgeFrame,
  })

  const stage = document.getElementById('stage')
  if (!stage) throw new Error('stage missing')
  stage.innerHTML = ''

  const scaler = document.createElement('div')
  scaler.className = 'stage__scaler'
  scaler.id = 'scaler'

  const article = document.createElement('article')
  article.id = 'poster'
  article.className = classes
  const colors = resolveTextColors(theme, layout, state.colorOverrides)
  article.style.cssText = `${themeVars(theme)};${frameVars(frame)};${titleLineHeightVar(
    layout,
  )};${textColorVars(colors)};width:${frame.w}px;height:${frame.h}px`
  article.innerHTML = html

  scaler.appendChild(article)
  stage.appendChild(scaler)

  const meta = document.createElement('div')
  meta.className = 'stage__meta'
  meta.id = 'stage-meta'
  stage.appendChild(meta)

  // A persistent image entry point above the canvas. The empty wells inside the
  // poster are clickable too, but they are easy to miss on a busy layout, and a
  // required image with no visible affordance reads as a dead end.
  //
  // Every slot that the layout actually paints a picture into gets its own button,
  // because the well itself is not always reachable: a background layout covers the
  // whole canvas with type, so once a picture is bound the empty-well affordance is
  // gone and the picture can never be swapped. The label carries the bound file name
  // so the button doubles as the "which picture is this" readout.
  const bar = document.createElement('div')
  bar.className = 'stage__toolbar'
  const need = unfilledRequiredSlots(layout, state)
  const slotButtons = layout.images
    .filter((img) => img.role !== 'logo')
    .map((img) => {
      const boundId = state.assets[img.slot]
      const asset = boundId ? assetById(boundId) : undefined
      const name = asset ? truncateName(asset.name) : ''
      // The label, not the file name, is the button text: a layout can have four
      // picture slots, and four file names say nothing about which cell is which.
      // The bound name rides alongside in muted type and in the tooltip.
      return `<button class="btn btn--ghost stage__slot${
        asset ? ' stage__slot--set' : ''
      }" data-slot-pick="${escapeAttr(img.slot)}" type="button" title="${
        asset ? `${img.label}：${escapeAttr(asset.name)}（点击更换）` : `为「${img.label}」选择图片`
      }"><span class="stage__slot-dot" aria-hidden="true"></span><span class="stage__slot-label">${escapeHtml(
        shortSlotLabel(img.label),
      )}</span>${name ? `<span class="stage__slot-name">${escapeHtml(name)}</span>` : ''}</button>`
    })
    .join('')
  bar.innerHTML = `
    <button class="btn btn--ghost" data-act="upload-image" type="button">上传图片</button>
    ${slotButtons}
    <label class="switch switch--inline">
      <input type="checkbox" data-flag="showSlots" ${state.showSlots ? 'checked' : ''} />
      <span>显示图位</span>
    </label>
    ${
      need.length
        ? `<span class="stage__need">需要 ${need.length} 张图片：${need.join(' / ')}</span>`
        : ''
    }
  `
  bar.querySelector('[data-act="upload-image"]')?.addEventListener('click', () => void openUpload())
  bar.querySelectorAll<HTMLElement>('[data-slot-pick]').forEach((el) => {
    el.addEventListener('click', () => openSlotPicker(el.dataset.slotPick ?? ''))
  })
  bar
    .querySelector<HTMLInputElement>('[data-flag="showSlots"]')
    ?.addEventListener('change', (ev) => {
      store.set({ showSlots: (ev.target as HTMLInputElement).checked })
    })
  stage.appendChild(bar)

  // Auto-fit runs before the stage scale is computed, so the numbers in the
  // status bar reflect what is actually on screen.
  lastFit = autoFit(article, frame, layout.growTitle ?? false)
  requestAnimationFrame(fitStage)
  bindSlotDrops(article)
  runChecks()
}

/** Required image slots that have no asset bound, labelled for the user. */
function unfilledRequiredSlots(layout: PosterLayout, state: AppState): string[] {
  return layout.images
    .filter((img) => img.required && !state.assets[img.slot])
    .map((img) => img.label)
}

/**
 * Drop the "（可选）" suffix from a slot label before it becomes button text: the
 * dot already shows whether a picture is bound, so the qualifier only adds noise.
 */
function shortSlotLabel(label: string): string {
  return label.replace(/[（(]\s*可选\s*[)）]\s*$/, '').trim()
}

/**
 * Keep a toolbar button narrow enough that several slots still fit on one row.
 * The full file name stays available in the button's tooltip.
 */
function truncateName(name: string, max = 14): string {
  const trimmed = name.trim()
  if (trimmed.length <= max) return trimmed
  const dot = trimmed.lastIndexOf('.')
  const stem = dot > 0 ? trimmed.slice(0, dot) : trimmed
  if (stem.length <= max) return stem
  return stem.slice(0, max - 1).trimEnd() + '…'
}

let lastFit: import('./poster/fit').FitResult = {
  fit: 1,
  grow: 1,
  overflow: false,
  coverage: 0,
  emptyBand: 0,
  dropped: 0,
}

function fitStage(): void {
  const stage = document.getElementById('stage')
  const scaler = document.getElementById('scaler')
  if (!stage || !scaler) return
  const frame = frameOf(store.get())
  const zoom = store.get().zoom
  const availW = Math.max(80, stage.clientWidth - 48)
  // The toolbar floats over the top of the stage and now wraps to two rows on
  // layouts with several picture slots. Measuring it instead of assuming a fixed
  // height keeps tall canvases from sliding underneath it.
  const bar = stage.querySelector<HTMLElement>('.stage__toolbar')
  const barRoom = bar ? bar.offsetHeight + 12 : 40
  // Reserve the band inline: the stage centres its child, so shrinking the content
  // box is what actually pushes the canvas below the floating toolbar.
  stage.style.paddingTop = `${barRoom + 12}px`
  const availH = Math.max(80, stage.clientHeight - barRoom - 40)
  const fitScale = Math.min(availW / frame.w, availH / frame.h)
  const scale = zoom === 'fit' ? Math.min(fitScale, 1) : Math.min(zoom, fitScale, 1)
  scaler.style.width = `${frame.w * scale}px`
  scaler.style.height = `${frame.h * scale}px`
  const poster = scaler.firstElementChild as HTMLElement | null
  if (poster) {
    poster.style.transform = `scale(${scale})`
    poster.style.transformOrigin = 'top left'
  }
  const badge = document.getElementById('stage-meta')
  if (badge) {
    const fitNote = lastFit.fit < 0.995 ? ` · 自适应 ${Math.round(lastFit.fit * 100)}%` : ''
    const growNote = lastFit.grow > 1.005 ? ` · 标题放大 ${Math.round(lastFit.grow * 100)}%` : ''
    const overNote = lastFit.overflow ? ' · 内容溢出' : ''
    badge.textContent = `${frame.w} × ${frame.h} · ${ratioLabel(frame.w, frame.h)} · ${
      frame.ratioClass
    } · ${Math.round(scale * 100)}%${growNote}${fitNote}${overNote}`
    badge.dataset.warn = lastFit.overflow ? 'true' : 'false'
  }
}

// ------------------------------------------------------------------ left panel

/**
 * The rail: two section switches plus the collapse toggle.
 *
 * Icons only when folded, icons plus a label when open. The rail never scrolls and
 * never reflows with content, so a click always lands where it did last time.
 */
function renderRail(): void {
  const rail = document.getElementById('rail')
  if (!rail) return
  const state = store.get()
  const collapsed = state.leftCollapsed
  const items: { id: AppState['leftView']; icon: string; label: string }[] = [
    { id: 'copy', icon: '✎', label: '文案' },
    { id: 'assets', icon: '▤', label: '素材库' },
    { id: 'history', icon: '◷', label: '历史' },
  ]

  rail.innerHTML = `
    <div class="rail__top">
      ${items
        .map(
          (it) => `<button class="rail__btn${
            !collapsed && state.leftView === it.id ? ' rail__btn--on' : ''
          }" data-left-view="${it.id}" type="button" title="${it.label}">
            <span class="rail__icon" aria-hidden="true">${it.icon}</span>
            <span class="rail__label">${it.label}</span>
          </button>`,
        )
        .join('')}
    </div>
    <div class="rail__bottom">
      <button class="rail__btn rail__btn--toggle" data-act="toggle-left" type="button"
        title="${collapsed ? '展开左栏' : '收起左栏'}">
        <span class="rail__icon" aria-hidden="true">${collapsed ? '›' : '‹'}</span>
        <span class="rail__label">${collapsed ? '展开' : '收起'}</span>
      </button>
    </div>
  `

  // Clicking the active section folds the panel: one control that both opens and
  // closes, so the rail never has a dead-looking button.
  rail.querySelectorAll<HTMLElement>('[data-left-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = (btn.dataset.leftView ?? 'copy') as AppState['leftView']
      const cur = store.get()
      if (!cur.leftCollapsed && cur.leftView === view) {
        store.set({ leftCollapsed: true })
        return
      }
      store.set({ leftCollapsed: false, leftView: view })
    })
  })
  rail
    .querySelector('[data-act="toggle-left"]')
    ?.addEventListener('click', () => {
      const cur = store.get()
      store.set({ leftCollapsed: !cur.leftCollapsed })
    })
}

function renderLeft(): void {
  const panel = document.getElementById('panel-left')
  if (!panel) return
  const state = store.get()

  const workspace = document.getElementById('workspace')
  if (workspace) {
    workspace.dataset.left = state.leftCollapsed ? 'collapsed' : 'expanded'
    workspace.dataset.view = state.leftView
  }
  renderRail()

  if (state.leftCollapsed) {
    // Nothing to render: the rail is the whole panel. Clearing the markup also
    // removes duplicate ids that a stale view could otherwise leave behind.
    panel.hidden = true
    panel.innerHTML = ''
    return
  }
  panel.hidden = false

  if (state.leftView === 'assets') {
    renderLeftAssets(panel)
    return
  }
  if (state.leftView === 'history') {
    renderLeftHistory(panel)
    return
  }
  renderLeftCopy(panel)
}

/** The copy fields. This is the view the editor spends its time in. */
function renderLeftCopy(panel: HTMLElement): void {
  const state = store.get()
  const layout = findLayout(state.layoutId)
  const frame = frameOf(state)
  const scale = typeScale(frame)

  panel.innerHTML = `
    <div class="group docbar">
      <div class="docbar__row">
        <button class="docbar__name" data-act="open-history" type="button" title="查看全部作品">
          <span class="docbar__label">${escapeHtml(currentName(state))}</span>
          <span class="docbar__caret" aria-hidden="true"></span>
        </button>
        <button class="docbar__menu" data-act="new-doc" type="button" title="新建作品">＋</button>
      </div>
    </div>

    <div class="group">
      <div class="group__head">
        <h2>文案</h2>
        <button class="link" data-act="fill-sample" type="button">填入示例</button>
      </div>
      ${field('eyebrow', '小标题 / 眉题', '2026 秋季新品', layout.limits.eyebrow, 'input', undefined, 'eyebrow')}
      ${field('title', '大标题（可换行）', '一句话主张', layout.limits.title, 'textarea', '用 [方括号] 标记要强调的词，会显示主题强调色', 'title')}
      ${field('subtitle', '副标题', '补充一句', layout.limits.subtitle, 'input', undefined, 'subtitle')}
      ${field('footer', '落款 / 页脚', '品牌名 · 日期', layout.limits.footer, 'input', undefined, 'footer')}
      <hr class="field-sep" />
      ${field('body', '辅助文案', '两三句说明', layout.limits.body, 'textarea', undefined, 'body')}
      ${field('cta', '行动按钮', '立即购买', layout.limits.cta, 'input', undefined, 'cta')}
    </div>

    <div class="group">
      <div class="group__head">
        <h2>清单与数据</h2>
        <span class="hint">版式需要时才会用到</span>
      </div>
      ${listField('bullets', '要点列表', '每行一条')}
      ${dataField()}
    </div>

    <div class="group">
      <div class="group__head"><h2>价格与日期</h2></div>
      <div class="row row--4">
        ${field('price.currency', '币种', '¥', undefined, 'input', undefined, 'priceCurrency', 'inline')}
        ${field('price.value', '价格', '59', undefined, 'input', undefined, 'price', 'inline')}
        ${field('price.was', '原价', '89', undefined, 'input', undefined, 'priceWas', 'inline')}
        ${field('price.unit', '单位', '元/件', undefined, 'input', undefined, 'priceUnit', 'inline')}
      </div>
      ${field('date', '日期 / 时间', '11.28 20:00', layout.limits.date, 'input', undefined, 'date', 'inline')}
    </div>

    <div class="group group--meta">
      <h2>当前画幅</h2>
      <div class="metrics">
        <div><span>尺寸</span><b>${frame.w} × ${frame.h}</b></div>
        <div><span>比例类</span><b>${frame.ratioClass}</b></div>
        <div><span>正文</span><b>${scale.body}px</b></div>
        <div><span>主标题</span><b>${scale.title}px</b></div>
        <div><span>图片</span><b>${imageCount(state)} 张</b></div>
        <div><span>自适应</span><b>${Math.round(lastFit.fit * 100)}%</b></div>
      </div>
    </div>
  `
  bindLeft(panel)
}

/**
 * The asset library.
 *
 * This is the same tray the right panel used to carry, moved here so the right panel
 * only holds the decisions that shape the poster (canvas, theme, layout) and the
 * things you handle while writing (copy, images) live together on the left.
 */
function renderLeftAssets(panel: HTMLElement): void {
  panel.innerHTML = `
    <div class="group">
      <div class="group__head">
        <h2>素材库</h2>
        <button class="link" data-act="upload" type="button">上传</button>
      </div>
      <div class="tray">
        ${
          assets.length
            ? assets
                .map(
                  (a) => `<div class="tray__item" draggable="true" data-asset="${a.id}" title="${escapeAttr(
                    `${a.name} · ${a.w}×${a.h}${a.hasAlpha ? ' · 含透明通道' : ''}\n拖到海报图位上即可指派`,
                  )}">
              <img src="${a.dataUrl}" alt="${escapeAttr(a.name)}" />
              <span class="tray__role">${roleLabel(a.role)}</span>
              <button class="tray__del" data-del="${a.id}" type="button" aria-label="删除">×</button>
            </div>`,
                )
                .join('')
            : `<p class="empty">还没有素材。上传 logo、IP 形象、产品图或背景图后，拖到海报图位上即可。</p>`
        }
      </div>
      <p class="hint">拖动缩略图到画布的图位上即可指派；点击右上角的图位按钮也能更换。</p>
    </div>
  `
  bindAssetsPanel(panel)
}

/** The document history, as a list rather than a drawer. */
function renderLeftHistory(panel: HTMLElement): void {
  const docs = listDocs()
  const activeId = getActiveId()
  panel.innerHTML = `
    <div class="group">
      <div class="group__head">
        <h2>历史作品</h2>
        <button class="link" data-act="new-doc" type="button">新建</button>
      </div>
      <div class="doclist">
        ${docs
          .map(
            (d) => `<div class="doclist__item${d.id === activeId ? ' doclist__item--on' : ''}">
              <button class="doclist__open" data-open-doc="${escapeAttr(d.id)}" type="button">
                <span class="doclist__name">${escapeHtml(d.name)}</span>
                <span class="doclist__meta">${formatUpdatedAt(d.updatedAt)}${
                  d.id === activeId ? ' · 当前' : ''
                }</span>
              </button>
              <div class="doclist__acts">
                <button class="doclist__act" data-dup-doc="${escapeAttr(d.id)}" type="button" title="复制一份">复制</button>
                <button class="doclist__act" data-rename-doc="${escapeAttr(d.id)}" type="button" title="重命名">改名</button>
                <button class="doclist__act doclist__act--del" data-del-doc="${escapeAttr(d.id)}" type="button" title="删除">删除</button>
              </div>
            </div>`,
          )
          .join('')}
      </div>
      <p class="hint">${docs.length} 份 · 自动保存，切换不丢失</p>
    </div>
  `
  bindHistoryPanel(panel)
}

/** Tray interactions, shared by the rail view and anything else that renders it. */
function bindAssetsPanel(panel: HTMLElement): void {
  panel.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
    el.addEventListener('click', () => handleRightAction(el.dataset.act ?? ''))
  })
  panel.querySelectorAll<HTMLElement>('[data-del]').forEach((el) => {
    el.addEventListener('click', async (ev) => {
      ev.stopPropagation()
      await removeAsset(el.dataset.del ?? '')
    })
  })
  panel.querySelectorAll<HTMLElement>('.tray__item').forEach((el) => {
    el.addEventListener('dragstart', (ev) => {
      const id = (el as HTMLElement).dataset.asset ?? ''
      const dt = (ev as DragEvent).dataTransfer
      dt?.setData('text/asset-id', id)
      dt?.setData('text/plain', id)
    })
  })
}

/** History actions, shared by the rail view and the history drawer. */
function bindHistoryPanel(panel: HTMLElement): void {
  panel.querySelectorAll<HTMLElement>('[data-open-doc]').forEach((el) => {
    el.addEventListener('click', () => openDoc(el.dataset.openDoc ?? ''))
  })
  panel.querySelectorAll<HTMLElement>('[data-dup-doc]').forEach((el) => {
    el.addEventListener('click', () => {
      const copy = duplicateDoc(el.dataset.dupDoc ?? '')
      if (!copy) {
        toast('复制失败', 'error')
        return
      }
      openDoc(copy.id)
      toast(`已复制为「${copy.name}」`)
    })
  })
  panel.querySelectorAll<HTMLElement>('[data-rename-doc]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.renameDoc ?? ''
      const current = listDocs().find((d) => d.id === id)
      const name = window.prompt('作品名称', current?.name ?? '')
      if (name === null) return
      renameDoc(id, name)
      rebuildLeft()
    })
  })
  panel.querySelectorAll<HTMLElement>('[data-del-doc]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.delDoc ?? ''
      const target = listDocs().find((d) => d.id === id)
      if (listDocs().length <= 1) {
        toast('至少要保留一份作品', 'warn')
        return
      }
      if (!window.confirm(`删除「${target?.name ?? ''}」？此操作不可撤销。`)) return
      const wasActive = id === getActiveId()
      deleteDoc(id)
      if (wasActive) {
        store.set(restoreWithViewPrefs(), { persist: false })
        renderAll()
        return
      }
      rebuildLeft()
      toast('已删除')
    })
  })
  panel.querySelectorAll<HTMLElement>('[data-act="new-doc"]').forEach((el) => {
    el.addEventListener('click', newDoc)
  })
}

/**
 * Refresh the read-only metrics block without touching the inputs.
 *
 * The left panel is deliberately NOT rebuilt from the store subscription. Every
 * keystroke goes through the store, and replacing the panel's innerHTML there
 * destroys the focused node - the input blurs and the panel scroll jumps to the
 * top. Structural rebuilds happen in the actions that cause them instead
 * (layout change, preset swap, fill-sample).
 */
function refreshLeftMeta(): void {
  const state = store.get()

  // The document name follows the headline while the user has not renamed it, so it
  // has to be refreshed in place: rebuilding the panel here would blur the input that
  // triggered the change.
  const nameEl = document.querySelector<HTMLElement>('#panel-left .docbar__label')
  if (nameEl) {
    const next = currentName(state)
    if (nameEl.textContent !== next) nameEl.textContent = next
  }

  const host = document.querySelector<HTMLElement>('#panel-left .group--meta .metrics')
  if (!host) return
  const frame = frameOf(state)
  const scale = typeScale(frame)
  const values = [
    `${frame.w} × ${frame.h}`,
    frame.ratioClass,
    `${scale.body}px`,
    `${scale.title}px`,
    `${imageCount(state)} 张`,
    `${Math.round(lastFit.fit * 100)}%`,
  ]
  host.querySelectorAll('b').forEach((el, i) => {
    const next = values[i]
    if (next !== undefined && el.textContent !== next) el.textContent = next
  })
}

/** Rebuild the left panel, keeping the scroll offset the user was at. */
function rebuildLeft(): void {
  const panel = document.getElementById('panel-left')
  if (!panel) {
    renderLeft()
    return
  }
  const top = panel.scrollTop
  renderLeft()
  panel.scrollTop = top
}

/** Rebuild the right panel, preserving its scroll offset. */
function rebuildRight(): void {
  const panel = document.getElementById('panel-right')
  if (!panel) {
    renderRight()
    return
  }
  const top = panel.scrollTop
  renderRight()
  panel.scrollTop = top
}

/**
 * The right panel only needs regenerating when one of its lists changes: the
 * selected layout/theme/canvas (highlight + availability + recommendation ranks)
 * or the brand kit. Typing never affects it, so it is skipped on every keystroke.
 */
function rightPanelNeedsRebuild(prev: AppState, next: AppState): boolean {
  return (
    prev.layoutId !== next.layoutId ||
    prev.themeId !== next.themeId ||
    prev.ratioId !== next.ratioId ||
    prev.customSize !== next.customSize ||
    prev.assets !== next.assets ||
    brandTheme !== lastBrandTheme
  )
}

interface Limit {
  maxChars: number
  maxLines: number
}

/** Header label used by the colour popover for each role. */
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

function field(
  key: string,
  label: string,
  placeholder: string,
  limit?: Limit,
  kind: 'input' | 'textarea' = 'input',
  hint?: string,
  colorRole?: ColorRole,
  /** Where the swatch sits. `end` for long labels, `inline` for narrow ones. */
  swatchPlace: 'end' | 'inline' = 'end',
): string {
  const value = readPath(store.get().copy as unknown as Record<string, unknown>, key)
  const text = typeof value === 'string' ? value : ''
  // Accent markers are markup, not copy: counting them would spend the user's
  // budget on syntax. `[AI]` measures as two characters, not four.
  const measured = key === 'title' ? stripAccentMarkers(text) : text
  const over = limit ? measured.length > limit.maxChars : false
  // The counter carries its key so typing can update it in place instead of
  // rebuilding the panel, which would destroy focus and reset scroll.
  const counter = limit
    ? `<span class="count${over ? ' count--over' : ''}" data-counter-key="${key}">${measured.length}/${limit.maxChars}</span>`
    : ''
  const control =
    kind === 'textarea'
      ? `<textarea rows="4" data-copy="${key}" placeholder="${placeholder}">${escapeHtml(text)}</textarea>`
      : `<input type="text" data-copy="${key}" placeholder="${placeholder}" value="${escapeAttr(text)}" />`
  const hintLine = hint ? `<span class="hint">${hint}</span>` : ''

  // The title gets a second swatch for `[ ]` emphasis, but only while the copy
  // actually contains a marker - a swatch for a colour that cannot appear yet is
  // noise.
  const swatches = colorRole
    ? [
        swatchButton(colorRole),
        colorRole === 'title' && hasAccentMarker(text) ? swatchButton('titleAccent') : '',
      ].join('')
    : ''

  // Long labels put the swatch at the far right because the label and counter
  // already fill the row. Narrow fields in the three-column price row put it right
  // after their own label instead, so it is unambiguous which label it belongs to.
  const labelRow =
    swatchPlace === 'inline'
      ? `<span class="field__label"><span class="field__label-text">${label}</span>${swatches}${counter}</span>`
      : `<span class="field__label"><span class="field__label-text">${label}</span>${counter}${swatches}</span>`

  return `<label class="field${over ? ' field--over' : ''}${
    swatchPlace === 'inline' ? ' field--inline-swatch' : ''
  }" data-field-key="${key}">
  ${labelRow}
  ${control}
  ${hintLine}
</label>`
}

/** Read a copy field as a string, tolerating nested paths like `price.value`. */
function readString(path: string): string {
  const value = readPath(store.get().copy as unknown as Record<string, unknown>, path)
  return typeof value === 'string' ? value : ''
}

/** Does this title contain an `[...]` emphasis marker? */
function hasAccentMarker(text: string): boolean {
  return /\[[^\][]+\]/.test(text)
}

/** Small round button showing a role's current colour. */
function swatchButton(role: ColorRole): string {
  const state = store.get()
  const layout = findLayout(state.layoutId)
  const theme = activeTheme(state)
  const colors = resolveTextColors(theme, layout, state.colorOverrides)
  const color = colors[role]
  const overridden = Boolean(state.colorOverrides[role])
  return `<button class="swatch-btn${overridden ? ' swatch-btn--set' : ''}" type="button"
    data-color-role="${role}" title="${ROLE_LABEL[role]} · ${color}${overridden ? '（已自定义）' : ''}"
    style="--sw:${color}"></button>`
}

function listField(key: 'bullets', label: string, placeholder: string): string {
  const items = store.get().copy[key]
  return `<label class="field">
  <span class="field__label"><span class="field__label-text">${label}</span><span class="count">${items.length} 条</span>${swatchButton(
    'bullets',
  )}</span>
  <textarea rows="4" data-copy-list="${key}" placeholder="${placeholder}">${escapeHtml(
    items.join('\n'),
  )}</textarea>
</label>`
}

function dataField(): string {
  const items = store.get().copy.data
  const text = items.map((d) => (d.label ? `${d.value} | ${d.label}` : d.value)).join('\n')
  return `<label class="field">
  <span class="field__label"><span class="field__label-text">数据项</span><span class="count">${items.length} 条</span>${swatchButton(
    'data',
  )}</span>
  <textarea rows="4" data-copy-data="data" placeholder="180 | 页数">${escapeHtml(text)}</textarea>
  <span class="hint">每行「值 | 说明」，值里可以带单位</span>
</label>`
}

function readPath(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object') return (acc as Record<string, unknown>)[part]
    return undefined
  }, obj)
}

/**
 * Update a field's counter and over-limit styling in place while typing.
 *
 * Re-rendering the panel on every keystroke is what used to blur the input and
 * jump the scroll position back to the top: replacing innerHTML destroys the
 * focused node. Typing only needs these two small mutations.
 */
function syncFieldFeedback(panel: HTMLElement, key: string, value: string): void {
  const field = panel.querySelector<HTMLElement>(`[data-field-key="${key}"]`)
  if (!field) return
  const counter = field.querySelector<HTMLElement>(`[data-counter-key="${key}"]`)
  if (!counter) return
  const limitText = counter.textContent ?? ''
  const maxChars = Number(limitText.split('/')[1]) || 0
  // Accent markers do not count toward the budget; see `field()`.
  const measured = key === 'title' ? stripAccentMarkers(value) : value
  const over = maxChars > 0 && measured.length > maxChars
  counter.textContent = `${measured.length}/${maxChars}`
  counter.classList.toggle('count--over', over)
  field.classList.toggle('field--over', over)
}

function writePath(path: string, value: string): void {
  const state = store.get()
  const copy = { ...state.copy } as unknown as Record<string, unknown>
  const parts = path.split('.')
  if (parts.length === 1) {
    copy[parts[0]] = value
  } else {
    const outer = parts[0] as string
    const inner = parts[1] as string
    const nested = { ...(copy[outer] as Record<string, unknown>) }
    nested[inner] = value
    copy[outer] = nested
  }
  store.set({ copy: copy as unknown as AppState['copy'] })
}

function bindLeft(panel: HTMLElement): void {
  panel.querySelectorAll<HTMLElement>('[data-color-role]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.preventDefault()
      ev.stopPropagation()
      const role = btn.dataset.colorRole as ColorRole
      const state = store.get()
      const layout = findLayout(state.layoutId)
      const theme = activeTheme(state)
      const colors = resolveTextColors(theme, layout, state.colorOverrides)
      openColorPicker(btn, {
        role,
        theme,
        current: colors[role],
        overridden: Boolean(state.colorOverrides[role]),
        onPick: (color) => {
          store.set({ colorOverrides: { ...store.get().colorOverrides, [role]: color } })
          rebuildLeft()
        },
        onReset: () => {
          const next = { ...store.get().colorOverrides }
          delete next[role]
          store.set({ colorOverrides: next })
          rebuildLeft()
        },
      })
    })
  })

  panel.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-copy]').forEach((el) => {
    el.addEventListener('input', () => {
      const key = el.dataset.copy ?? ''
      const hadMarker = hasAccentMarker(readString(key))
      writePath(key, el.value)
      syncFieldFeedback(panel, key, el.value)
      // The title's second swatch depends on whether an emphasis marker is present,
      // so the panel has to be regenerated when that toggles. Keystrokes that do not
      // change it stay in-place to preserve focus and scroll.
      if (key === 'title' && hadMarker !== hasAccentMarker(el.value)) {
        const top = panel.scrollTop
        const caret = el.selectionStart
        rebuildLeft()
        const next = panel.querySelector<HTMLTextAreaElement>('[data-copy="title"]')
        if (next) {
          next.focus()
          if (caret !== null) next.setSelectionRange(caret, caret)
        }
        panel.scrollTop = top
      }
    })
  })
  panel.querySelectorAll<HTMLTextAreaElement>('[data-copy-list]').forEach((el) => {
    el.addEventListener('input', () => {
      const items = el.value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
      store.updateCopy({ bullets: items })
      el.closest('.field')?.querySelector('.count')?.replaceChildren(`${items.length} 条`)
    })
  })
  panel.querySelectorAll<HTMLTextAreaElement>('[data-copy-data]').forEach((el) => {
    el.addEventListener('input', () => {
      const items = el.value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [value, label] = line.split('|').map((s) => s.trim())
          return { value: value ?? '', label: label ?? '' }
        })
      store.updateCopy({ data: items })
      el.closest('.field')?.querySelector('.count')?.replaceChildren(`${items.length} 条`)
    })
  })
  panel.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.dataset.act === 'fill-sample') {
        store.set({ copy: cloneCopy(SAMPLE_COPY) })
        rebuildLeft()
        toast('已填入示例文案')
      }
      if (el.dataset.act === 'open-history') openHistory()
      if (el.dataset.act === 'new-doc') newDoc()
    })
  })
}

// ------------------------------------------------------------------ right panel

function edgeSlider(
  label: string,
  key: 'inset' | 'thickness' | 'radius',
  value: number,
  min: number,
  max: number,
  enabled: boolean,
): string {
  return `<label class="edge-row">
    <span>${label}</span>
    <input type="range" min="${min}" max="${max}" step="1" value="${value}" data-edge="${key}" ${
      enabled ? '' : 'disabled'
    } />
    <span data-edge-readout="${key}">${value}</span>
  </label>`
}

function paintEdgeSwatch(btn: HTMLButtonElement, color: string): void {
  btn.style.setProperty('--sw', color)
  btn.title = `描边颜色 ${color}`
  btn.classList.toggle('swatch-btn--set', color !== DEFAULT_EDGE_FRAME.color)
}

function applyEdge(patch: Partial<EdgeFrame>): EdgeFrame {
  const next = mergeEdgeFrame({ ...store.get().edgeFrame, ...patch })
  store.set({ edgeFrame: next })
  return next
}

/** The stroke sliders are not rebuilt on every edit, so an assistant change has to land on them. */
function syncEdgeControls(): void {
  const panel = document.getElementById('panel-right')
  if (!panel) return
  const edge = store.get().edgeFrame
  const enabled = panel.querySelector<HTMLInputElement>('[data-edge="enabled"]')
  if (enabled) enabled.checked = edge.enabled
  for (const key of ['inset', 'thickness', 'radius'] as const) {
    const range = panel.querySelector<HTMLInputElement>(`[data-edge="${key}"]`)
    const readout = panel.querySelector(`[data-edge-readout="${key}"]`)
    if (range) {
      range.value = String(edge[key])
      range.disabled = !edge.enabled
    }
    if (readout) readout.textContent = String(edge[key])
  }
  const color = panel.querySelector<HTMLButtonElement>('[data-edge="color"]')
  if (!color) return
  color.disabled = !edge.enabled
  paintEdgeSwatch(color, edge.color)
}

function renderRight(): void {
  const panel = document.getElementById('panel-right')
  if (!panel) return
  const state = store.get()
  const frame = frameOf(state)
  const imgs = imageCount(state)
  const price = hasPriceValue(state)
  const recommended = recommend(state, frame, imgs, price, LAYOUTS)
  const currentTheme = activeTheme(state)

  panel.innerHTML = `
    <div class="group">
      <div class="group__head">
        <h2>画幅</h2>
        <button class="link" data-act="custom" type="button">自定义尺寸</button>
      </div>
      <div class="favbar">
        ${favoriteIds(state)
          .map((id) => {
            const p = findPreset(id)
            if (!p) return ''
            return `<button class="chip${p.id === state.ratioId ? ' chip--on' : ''}" data-ratio="${p.id}" type="button">${escapeHtml(
              p.label,
            )}</button>`
          })
          .join('')}
        <button class="chip chip--more" data-act="open-ratios" type="button">更多</button>
      </div>
      <p class="hint ratio-note">${frame.w} × ${frame.h} · ${ratioLabel(frame.w, frame.h)} · ${
        frame.ratioClass
      }${state.customSize ? ' · 自定义' : ''}</p>
    </div>

    <div class="group">
      <div class="group__head">
        <h2>描边</h2>
      </div>
      <label class="switch">
        <input type="checkbox" data-edge="enabled" ${state.edgeFrame.enabled ? 'checked' : ''} />
        <span>显示描边</span>
      </label>
      ${edgeSlider('边距', 'inset', state.edgeFrame.inset, 0, 40, state.edgeFrame.enabled)}
      ${edgeSlider('粗细', 'thickness', state.edgeFrame.thickness, 1, 12, state.edgeFrame.enabled)}
      ${edgeSlider('圆角', 'radius', state.edgeFrame.radius, 0, 40, state.edgeFrame.enabled)}
      <div class="edge-color">
        <span>颜色</span>
        <button class="swatch-btn${state.edgeFrame.color === DEFAULT_EDGE_FRAME.color ? '' : ' swatch-btn--set'}" type="button"
          data-edge="color" title="描边颜色 ${state.edgeFrame.color}" style="--sw:${state.edgeFrame.color}"
          ${state.edgeFrame.enabled ? '' : 'disabled'}></button>
      </div>
    </div>

    <div class="group">
      <div class="group__head">
        <h2>主题</h2>
        <button class="link" data-act="brand" type="button">从 logo 取色</button>
      </div>
      <div class="swatches">
        ${[...defaultThemes(), ...extendedThemes(), ...(brandTheme ? [brandTheme] : [])]
          .map((t) => {
            const on = t.id === currentTheme.id
            return `<button class="swatch${on ? ' swatch--on' : ''}" data-theme="${t.id}" type="button"
              title="${escapeAttr(`${t.note}\n用于：${t.use_for}`)}"
              style="background:${t.tokens.paper};color:${t.tokens.ink};border-color:${on ? 'var(--ui-accent)' : t.tokens.line}">
              <span class="swatch__name">${escapeHtml(t.label['zh-CN'])}</span>
              <span class="swatch__dot" style="background:${t.tokens.accent}"></span>
            </button>`
          })
          .join('')}
      </div>
    </div>

    <div class="group">
      <div class="group__head">
        <h2>版式</h2>
        <span class="hint">按当前画幅与内容排序</span>
      </div>
      ${FAMILIES.map((fam) => {
        const items = LAYOUTS.filter((l) => l.family === fam.id)
        const rows = items
          .map((l) => {
            // Only a canvas-shape mismatch disables a layout. A missing image is a
            // hint, not a block - the layout's own empty wells are where the image
            // goes, so gating selection on it would be a deadlock.
            const blocked = unavailableReason(l, frame.ratioClass)
            const hint = blocked ? null : layoutHint(l, imgs, price)
            const isCur = l.id === state.layoutId
            const rank = recommended.indexOf(l.id)
            return `<button class="opt${isCur ? ' opt--on' : ''}${blocked ? ' opt--off' : ''}${
              hint ? ' opt--hint' : ''
            }"
              data-layout="${l.id}" type="button" ${blocked ? 'aria-disabled="true"' : ''}>
              <span class="opt__title">${escapeHtml(l.label)}${
                rank >= 0 ? `<span class="opt__rank">推荐 ${rank + 1}</span>` : ''
              }${hint ? `<span class="opt__need">${escapeHtml(hint)}</span>` : ''}</span>
              <span class="opt__sub">${escapeHtml(blocked ?? l.useFor)}</span>
            </button>`
          })
          .join('')
        return `<div class="fam">
          <div class="fam__head"><b>${fam.label}</b><span>${fam.note}</span></div>
          ${rows}
        </div>`
      }).join('')}
    </div>

    <div class="group group--check">
      <h2>发布前检查</h2>
      <div id="checks" class="checks"></div>
    </div>
  `
  bindRight(panel)
  runChecks()
}

function shapeStyle(p: RatioPreset): string {
  const max = 22
  const scale = max / Math.max(p.w, p.h)
  return `width:${Math.max(6, Math.round(p.w * scale))}px;height:${Math.max(6, Math.round(p.h * scale))}px`
}

function favoriteIds(state: AppState): string[] {
  const ids = state.favorites.length ? state.favorites : DEFAULT_FAVORITES
  return ids.filter((id) => findPreset(id))
}

function roleLabel(role: BrandAsset['role']): string {
  return { logo: 'LOGO', ip: 'IP', product: '产品', background: '背景' }[role]
}

function bindRight(panel: HTMLElement): void {
  panel.querySelectorAll<HTMLElement>('[data-ratio]').forEach((el) => {
    el.addEventListener('click', () => applyRatio(el.dataset.ratio ?? ''))
  })
  panel.querySelectorAll<HTMLElement>('[data-layout]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.layout ?? ''
      const layout = findLayout(id)
      const frame = frameOf(store.get())
      const blocked = unavailableReason(layout, frame.ratioClass)
      if (blocked) {
        toast(blocked, 'warn')
        return
      }
      store.set({ layoutId: id })
      // A layout change swaps the per-field character limits, so the left panel's
      // markup must be regenerated (its scroll offset is preserved).
      rebuildLeft()
    })
  })
  panel.querySelectorAll<HTMLElement>('[data-theme]').forEach((el) => {
    el.addEventListener('click', () => {
      // A colour picked to work on one paper is arbitrary on the next, so theme
      // changes drop every override and fall back to the new theme's own roles.
      store.set({ themeId: el.dataset.theme ?? '', colorOverrides: {} })
      rebuildLeft()
    })
  })
  panel.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
    el.addEventListener('click', () => handleRightAction(el.dataset.act ?? ''))
  })
  bindEdge(panel)
}

function bindEdge(panel: HTMLElement): void {
  panel.querySelector<HTMLInputElement>('[data-edge="enabled"]')?.addEventListener('change', (ev) => {
    const enabled = (ev.target as HTMLInputElement).checked
    applyEdge({ enabled })
    panel.querySelectorAll<HTMLInputElement | HTMLButtonElement>('[data-edge]').forEach((el) => {
      if (el.dataset.edge === 'enabled') return
      el.disabled = !enabled
    })
  })
  panel.querySelectorAll<HTMLInputElement>('[data-edge="inset"], [data-edge="thickness"], [data-edge="radius"]').forEach(
    (el) => {
      el.addEventListener('input', () => {
        const key = el.dataset.edge as 'inset' | 'thickness' | 'radius'
        const value = Number(el.value)
        const readout = panel.querySelector(`[data-edge-readout="${key}"]`)
        if (readout) readout.textContent = String(value)
        applyEdge({ [key]: value })
      })
    },
  )
  panel.querySelector<HTMLButtonElement>('[data-edge="color"]')?.addEventListener('click', () => {
    const btn = panel.querySelector<HTMLButtonElement>('[data-edge="color"]')
    if (!btn || btn.disabled) return
    const state = store.get()
    openColorPicker(btn, {
      role: 'title',
      label: '描边',
      theme: activeTheme(state),
      current: state.edgeFrame.color,
      overridden: state.edgeFrame.color !== DEFAULT_EDGE_FRAME.color,
      onPick: (color) => paintEdgeSwatch(btn, applyEdge({ color }).color),
      onReset: () => paintEdgeSwatch(btn, applyEdge({ color: DEFAULT_EDGE_FRAME.color }).color),
    })
  })
}

function handleRightAction(act: string): void {
  if (act === 'open-ratios') openRatioDrawer()
  if (act === 'upload') void openUpload()
  if (act === 'brand') void deriveBrandFromLogo()
  if (act === 'custom') openCustomSize()
}

// ------------------------------------------------------------------ actions

function applyRatio(id: string): void {
  const state = store.get()
  const preset = findPreset(id)
  if (!preset) return
  const nextClass = presetClass(preset)
  const layoutId = nearestLayout(state.layoutId, nextClass)
  store.set({ ratioId: id, customSize: null, layoutId })
  if (layoutId !== state.layoutId) {
    toast(
      `该画幅不支持「${findLayout(state.layoutId).label}」，已切到「${findLayout(layoutId).label}」`,
    )
    // The layout fallback changed the limits shown in the left panel.
    rebuildLeft()
  }
  closeDrawer()
  requestAnimationFrame(fitStage)
}

/**
 * Pick and ingest image files. Returns the assets that were created, so callers
 * can bind one straight into a slot.
 */
async function pickFiles(): Promise<BrandAsset[]> {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.multiple = true

  const files = await new Promise<File[]>((resolve) => {
    input.addEventListener('change', () => resolve(Array.from(input.files ?? [])))
    // A cancelled picker never fires change; the dialog stays open instead.
    input.addEventListener('cancel', () => resolve([]))
    input.click()
  })

  const created: BrandAsset[] = []
  for (const file of files) {
    try {
      const probe = await ingestFile(file, 'product')
      const asset = { ...probe.asset, role: suggestRole(probe.asset) }
      await putAsset(asset)
      assets = [...assets, asset]
      created.push(asset)
    } catch (err) {
      toast(`读取失败：${(err as Error).message}`, 'error')
    }
  }

  reindex()
  rebuildRight()
  if (created.length) toast(`已加入 ${created.length} 张素材`)
  return created
}

async function openUpload(): Promise<void> {
  await pickFiles()
}

async function removeAsset(id: string): Promise<void> {
  const state = store.get()
  const usedBy = Object.entries(state.assets).filter(([, v]) => v === id)
  if (usedBy.length) {
    const ok = window.confirm(
      `这些图位正在引用该素材（${usedBy.map(([slot]) => slot).join(' / ')}）。删除后图位会变空，继续？`,
    )
    if (!ok) return
  }
  await deleteAsset(id)
  assets = assets.filter((a) => a.id !== id)
  const clean = { ...state.assets }
  for (const [slot, aid] of Object.entries(clean)) {
    if (aid === id) delete clean[slot]
  }
  reindex()
  store.set({ assets: clean })
  toast('已删除素材')
}

async function deriveBrandFromLogo(): Promise<void> {
  const logo = assets.find((a) => a.role === 'logo') ?? assets[0]
  if (!logo) {
    toast('先上传一张 logo 或品牌图', 'warn')
    void openUpload()
    return
  }
  const img = await loadImage(logo.dataUrl)
  const color = sampleDominantColor(img)
  const dark = window.confirm(
    `从「${logo.name}」取到主色 ${color}。\n确定 → 深色品牌主题；取消 → 浅色品牌主题。`,
  )
  brandTheme = enforceBrandContrast(deriveBrandTheme({ color, family: dark ? 'dark' : 'light' }))
  lastBrandTheme = brandTheme
  const problems = validateTheme(brandTheme)
  store.set({ themeId: 'brand' })
  rebuildRight()
  toast(
    problems.length ? `品牌主题已生成，但 ${problems.length} 项校验未过` : '品牌主题已生成并选用',
    problems.length ? 'warn' : 'ok',
  )
}

function openCustomSize(): void {
  const drawer = document.getElementById('drawer')
  if (!drawer) return
  const current = frameOf(store.get())

  drawer.hidden = false
  drawer.dataset.open = 'true'
  drawer.innerHTML = `
    <div class="drawer__panel">
      <button class="drawer__close" data-act="close-drawer" type="button" aria-label="关闭">
        <span aria-hidden="true">×</span><span class="visually-hidden">关闭</span>
      </button>
      <div class="drawer__head">
        <h2>自定义尺寸</h2>
        <span class="hint">短边小于 120px 时只支持精简版式</span>
      </div>
      <div class="drawer__body">
        <form class="size-form" id="size-form">
          <label class="field">
            <span class="field__label">宽度（px）</span>
            <input type="number" id="size-w" min="40" step="1" value="${current.w}" />
          </label>
          <label class="field">
            <span class="field__label">高度（px）</span>
            <input type="number" id="size-h" min="40" step="1" value="${current.h}" />
          </label>
          <div class="size-form__presets">
            ${[
              ['竖版 1080×1440', 1080, 1440],
              ['方图 1080×1080', 1080, 1080],
              ['横版 1920×1080', 1920, 1080],
              ['超宽 2560×1080', 2560, 1080],
              ['长图 1080×4320', 1080, 4320],
            ]
              .map(
                ([label, w, h]) =>
                  `<button class="btn btn--ghost" type="button" data-size-w="${w}" data-size-h="${h}">${label}</button>`,
              )
              .join('')}
          </div>
          <div class="size-form__foot">
            <span class="hint" id="size-preview"></span>
            <button class="btn btn--primary" type="submit">应用</button>
          </div>
        </form>
      </div>
    </div>
  `

  const wInput = drawer.querySelector<HTMLInputElement>('#size-w')
  const hInput = drawer.querySelector<HTMLInputElement>('#size-h')
  const preview = drawer.querySelector<HTMLElement>('#size-preview')

  const updatePreview = (): void => {
    const w = Number(wInput?.value)
    const h = Number(hInput?.value)
    if (!preview) return
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 40 || h < 40) {
      preview.textContent = '宽高都需要大于 40'
      return
    }
    preview.textContent = `${ratioLabel(w, h)} · ${classify(w, h)} · ${w}×${h}`
  }
  wInput?.addEventListener('input', updatePreview)
  hInput?.addEventListener('input', updatePreview)
  updatePreview()

  drawer.querySelectorAll<HTMLElement>('[data-size-w]').forEach((el) => {
    el.addEventListener('click', () => {
      if (wInput) wInput.value = el.dataset.sizeW ?? ''
      if (hInput) hInput.value = el.dataset.sizeH ?? ''
      updatePreview()
    })
  })

  drawer.querySelector('[data-act="close-drawer"]')?.addEventListener('click', closeDrawer)

  drawer.querySelector<HTMLFormElement>('#size-form')?.addEventListener('submit', (ev) => {
    ev.preventDefault()
    const nw = Math.round(Number(wInput?.value))
    const nh = Math.round(Number(hInput?.value))
    if (!Number.isFinite(nw) || !Number.isFinite(nh) || nw < 40 || nh < 40) {
      toast('尺寸需要两个大于 40 的数字', 'error')
      return
    }
    const custom = { w: nw, h: nh }
    const frame = frameOf({ ...store.get(), customSize: custom })
    const layoutId = nearestLayout(store.get().layoutId, frame.ratioClass)
    store.set({ customSize: custom, layoutId })
    closeDrawer()
    rebuildRight()
    requestAnimationFrame(fitStage)
    toast(`已切换到 ${nw} × ${nh}`)
  })

  wInput?.focus()
  wInput?.select()
}

// ------------------------------------------------------------------ ratio drawer

function openRatioDrawer(): void {
  const drawer = document.getElementById('drawer')
  if (!drawer) return
  const state = store.get()
  drawer.hidden = false
  drawer.dataset.open = 'true'

  const renderList = (query: string): string => {
    const results = searchPresets(query)
    if (!results.length) return '<p class="empty">没有匹配的画幅。试试「抖音」「A4」「728」。</p>'
    if (query.trim()) {
      return `<section class="rgroup"><div class="rgroup__head"><b>搜索结果</b><span>${results.length} 个</span></div>
        <div class="drawer__grid">${results.map((p) => ratioCard(p, state)).join('')}</div></section>`
    }
    return RATIO_GROUPS.map((g) => {
      const items = results.filter((p) => p.group === g.id)
      if (!items.length) return ''
      return `<section class="rgroup">
        <div class="rgroup__head"><b>${g.label}</b><span>${g.note} · ${items.length}</span></div>
        <div class="drawer__grid">${items.map((p) => ratioCard(p, state)).join('')}</div>
      </section>`
    }).join('')
  }

  drawer.innerHTML = `
    <div class="drawer__panel">
      <button class="drawer__close" data-act="close-drawer" type="button" aria-label="关闭">
        <span aria-hidden="true">×</span><span class="visually-hidden">关闭</span>
      </button>
      <div class="drawer__head">
        <h2>选择画幅</h2>
        <input type="search" id="ratio-search" placeholder="搜索：抖音 / A4 / 728 / 公众号" />
      </div>
      <div class="drawer__body" id="ratio-list">${renderList('')}</div>
    </div>
  `
  drawer.querySelector('[data-act="close-drawer"]')?.addEventListener('click', closeDrawer)
  const search = drawer.querySelector<HTMLInputElement>('#ratio-search')
  search?.addEventListener('input', () => {
    const list = drawer.querySelector('#ratio-list')
    if (list) list.innerHTML = renderList(search.value)
    bindRatioCards(drawer)
  })
  bindRatioCards(drawer)
  search?.focus()
}

function ratioCard(p: RatioPreset, state: AppState): string {
  const on = p.id === state.ratioId
  const star = favoriteIds(state).includes(p.id)
  return `<button class="rcard${on ? ' rcard--on' : ''}" data-ratio="${p.id}" type="button">
    <span class="rcard__shape" style="${shapeStyle(p)}"></span>
    <span class="rcard__body">
      <b>${escapeHtml(p.label)}</b>
      <span class="rcard__size">${p.w} × ${p.h}</span>
      <span class="rcard__note">${escapeHtml(p.note)}</span>
      <span class="rcard__tags"><i>${ratioLabel(p.w, p.h)}</i><i>${presetClass(p)}</i>${
        star ? '<i class="rcard__star">常用</i>' : ''
      }</span>
    </span>
  </button>`
}

function bindRatioCards(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('[data-ratio]').forEach((el) => {
    el.addEventListener('click', () => applyRatio(el.dataset.ratio ?? ''))
  })
}

function closeDrawer(): void {
  const drawer = document.getElementById('drawer')
  if (drawer) {
    drawer.hidden = true
    drawer.dataset.open = 'false'
  }
}

// ------------------------------------------------------------------ drops

function bindSlotDrops(article: HTMLElement): void {
  article.querySelectorAll<HTMLElement>('[data-slot]').forEach((slot) => {
    slot.addEventListener('dragover', (ev) => {
      ev.preventDefault()
      slot.classList.add('drop-on')
    })
    slot.addEventListener('dragleave', () => slot.classList.remove('drop-on'))
    slot.addEventListener('drop', (ev) => {
      ev.preventDefault()
      slot.classList.remove('drop-on')
      const dt = (ev as DragEvent).dataTransfer
      const id = dt?.getData('text/asset-id') || dt?.getData('text/plain')
      if (!id || !assetById(id)) return
      const key = slot.dataset.slot ?? ''
      store.set({ assets: { ...store.get().assets, [key]: id } })
      toast(`已把素材放到「${key}」图位`)
    })
    slot.addEventListener('click', () => {
      const key = slot.dataset.slot ?? ''
      openSlotPicker(key)
    })
  })
}

/**
 * Slot picker: choose which asset fills a well.
 *
 * Clicking an empty well used to auto-bind `assets[0]`, which looks like nothing
 * happened when several images are loaded - the user cannot tell which one landed
 * or change their mind without clearing first. An explicit picker also offers
 * "上传新图" and "清空" in the same place.
 */
function openSlotPicker(slotKey: string): void {
  const drawer = document.getElementById('drawer')
  if (!drawer) return
  const bound = store.get().assets[slotKey]

  drawer.hidden = false
  drawer.dataset.open = 'true'
  drawer.innerHTML = `
    <div class="drawer__panel">
      <button class="drawer__close" data-act="close-drawer" type="button" aria-label="关闭">
        <span aria-hidden="true">×</span><span class="visually-hidden">关闭</span>
      </button>
      <div class="drawer__head">
        <h2>选择图片</h2>
        <span class="hint">图位「${escapeHtml(slotKey)}」</span>
      </div>
      <div class="drawer__body">
        ${
          assets.length
            ? `<div class="picker">${assets
                .map(
                  (a) => `<button class="picker__item${
                    a.id === bound ? ' picker__item--on' : ''
                  }" data-pick="${a.id}" type="button">
                    <span class="picker__thumb" style="background-image:url('${a.dataUrl}')"></span>
                    <span class="picker__name">${escapeHtml(a.name)}</span>
                    <span class="picker__meta">${roleLabel(a.role)} · ${a.w}×${a.h}</span>
                  </button>`,
                )
                .join('')}</div>`
            : '<p class="empty">还没有素材。先上传一张图片，再回到这里选择。</p>'
        }
        <div class="picker__foot">
          <button class="btn btn--ghost" data-act="upload-here" type="button">上传新图</button>
          ${
            bound
              ? '<button class="btn btn--ghost" data-act="clear-slot" type="button">清空该图位</button>'
              : ''
          }
        </div>
      </div>
    </div>
  `

  drawer.querySelector('[data-act="close-drawer"]')?.addEventListener('click', closeDrawer)

  drawer.querySelectorAll<HTMLElement>('[data-pick]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.pick ?? ''
      store.set({ assets: { ...store.get().assets, [slotKey]: id } })
      closeDrawer()
      toast('已放入图位')
    })
  })

  drawer.querySelector('[data-act="clear-slot"]')?.addEventListener('click', () => {
    const next = { ...store.get().assets }
    delete next[slotKey]
    store.set({ assets: next })
    closeDrawer()
    toast('已清空图位')
  })

  drawer.querySelector('[data-act="upload-here"]')?.addEventListener('click', async () => {
    closeDrawer()
    const created = await pickFiles()
    if (created.length) {
      store.set({ assets: { ...store.get().assets, [slotKey]: created[0]!.id } })
      toast('已上传并放入图位')
    }
  })
}

// ------------------------------------------------------------------ checks

function runChecks(): void {
  const box = document.getElementById('checks')
  if (!box) return
  const state = store.get()
  const frame = frameOf(state)
  const theme = activeTheme(state)
  const layout = findLayout(state.layoutId)
  const badge = themeBadge(theme)
  const scale = typeScale(frame)
  const fit = lastFit
  const effectiveBody = Math.round(scale.body * fit.fit * 10) / 10

  const rows: { ok: boolean | 'warn'; label: string; detail: string }[] = [
    {
      ok: badge.bodyOk,
      label: '正文对比度',
      detail: `${badge.body.toFixed(2)}:1 ${badge.bodyOk ? '达标' : '低于 4.5:1'}`,
    },
    {
      ok: badge.onAccentOk,
      label: '按钮对比度',
      detail: `${badge.onAccent.toFixed(2)}:1 ${badge.onAccentOk ? '达标' : '低于 3:1'}`,
    },
    {
      ok: effectiveBody >= 32 ? true : effectiveBody >= 24 ? 'warn' : false,
      label: '正文字号',
      detail: `${effectiveBody}px${fit.fit < 0.995 ? ` · 自适应 ${Math.round(fit.fit * 100)}%` : ''}`,
    },
    {
      ok: fit.grow > 1.005 ? true : 'warn',
      label: '标题饱满度',
      detail:
        fit.grow > 1.005
          ? `已放大 ${Math.round(fit.grow * 100)}%`
          : layout.growTitle
            ? '已到可用上限，可缩短标题再放大'
            : '该版式不自动放大标题',
    },
    {
      ok: fit.overflow ? false : fit.coverage >= 0.6 ? true : 'warn',
      label: '版面适配',
      detail: fit.overflow
        ? '内容溢出，建议换版式或压缩文案'
        : `填充 ${Math.round(fit.coverage * 100)}% · 最大空档 ${Math.round(fit.emptyBand * 100)}%`,
    },
    {
      ok: layout.classes.includes(frame.ratioClass),
      label: '版式适配',
      detail: layout.classes.includes(frame.ratioClass)
        ? `支持 ${frame.ratioClass}`
        : `不支持 ${frame.ratioClass}`,
    },
  ]

  // Custom text colours can make copy unreadable. Report the worst offender rather
  // than blocking: the user chose that colour deliberately, they just need to know.
  const overridden = Object.keys(state.colorOverrides) as ColorRole[]
  if (overridden.length) {
    const colors = resolveTextColors(theme, layout, state.colorOverrides)
    let worst: { role: ColorRole; ratio: number } | null = null
    for (const role of overridden) {
      const ratio = contrastRatio(colors[role], theme.tokens.paper)
      if (!worst || ratio < worst.ratio) worst = { role, ratio }
    }
    if (worst) {
      rows.push({
        ok: worst.ratio >= 4.5 ? true : worst.ratio >= 3 ? 'warn' : false,
        label: `自定义字色 ${overridden.length} 处`,
        detail: `最低 ${ROLE_LABEL[worst.role]} ${worst.ratio.toFixed(1)}:1${
          worst.ratio < 4.5 ? ' · 低于 4.5:1' : ''
        }`,
      })
    }
  }

  box.innerHTML = rows
    .map(
      (r) =>
        `<div class="check check--${r.ok === true ? 'ok' : r.ok === 'warn' ? 'warn' : 'bad'}">
          <span class="check__dot"></span>
          <span class="check__label">${r.label}</span>
          <span class="check__detail">${r.detail}</span>
        </div>`,
    )
    .join('')
}

// ------------------------------------------------------------------ export

/**
 * Output sizes offered for the current canvas.
 *
 * The multiplier means nothing to a designer - "2x of what?" is not a decision
 * anyone can make without doing arithmetic. So the rows are long-side targets with
 * the resulting pixel size spelled out, which is the number they can actually check
 * against "will this look sharp in the slide".
 *
 * 2K is the long side at 2000px and 3K at 3000px: the sizes that stop looking soft
 * once the image is placed in a document or projected. Neither is ever allowed
 * below the canvas's own size, so a 2560px canvas is never offered a "2K" that is
 * really a downscale.
 */
interface ExportChoice {
  id: string
  label: string
  note: string
  w: number
  h: number
}

function exportChoices(frame: Frame, printSize?: { w: number; h: number }): ExportChoice[] {
  const longest = Math.max(frame.w, frame.h)
  const atLongSide = (target: number): { w: number; h: number } => {
    const s = target / longest
    return { w: Math.round(frame.w * s), h: Math.round(frame.h * s) }
  }

  const choices: ExportChoice[] = [
    {
      id: '1x',
      label: '原始尺寸',
      note: '和画布一致，网页够用',
      w: frame.w,
      h: frame.h,
    },
  ]

  // Skip a target that would be within rounding of the previous row: two buttons
  // whose sizes differ by a few pixels read as a bug, not a choice.
  const lastLong = (): number => {
    const last = choices[choices.length - 1]!
    return Math.max(last.w, last.h)
  }
  const push = (id: string, target: number, label: string, note: string): void => {
    const size = atLongSide(target)
    if (Math.max(size.w, size.h) < lastLong() * 1.1) return
    choices.push({ id, label, note, ...size })
  }
  push('2k', 2000, '2K · 长边 2000px', '放进文档、PPT 不发虚')
  push('3k', 3000, '3K · 长边 3000px', '放大看细节仍清晰')

  if (printSize) {
    const printLong = Math.max(printSize.w, printSize.h)
    // A print preset whose 300dpi size is below what is already on offer adds a row
    // without adding pixels, so it is skipped rather than shown as a duplicate.
    if (printLong > lastLong() * 1.02) {
      choices.push({
        id: 'print',
        label: '印刷 300dpi',
        note: '交印厂用的实际像素',
        w: printSize.w,
        h: printSize.h,
      })
    }
  }
  return choices
}

async function doExportPng(choice?: ExportChoice): Promise<void> {
  const state = store.get()
  const frame = frameOf(state)
  const preset = findPreset(state.ratioId)

  const picked = choice ?? (await askExportChoice(frame, preset?.exportSize))
  if (!picked) return

  const problem = outputSizeProblem(picked.w, picked.h)
  if (problem) {
    toast(problem, 'error')
    return
  }

  try {
    toast(`正在导出 ${picked.w} × ${picked.h}…`)
    const blob = await exportPng(specOf(state, frame), picked.w, picked.h)
    downloadBlob(blob, `${state.layoutId}-${state.ratioId}-${picked.w}x${picked.h}.png`)
    toast(`已导出 ${picked.w} × ${picked.h}（${formatBytes(blob.size)}）`)
  } catch (err) {
    toast(`导出失败：${(err as Error).message}`, 'error')
  }
}

/** Everything `exportPng` needs, read from the current state. */
function specOf(state: AppState, frame: Frame): PosterSpec {
  return {
    layout: findLayout(state.layoutId),
    theme: activeTheme(state),
    copy: state.copy,
    frame,
    assets: state.assets,
    assetById,
    colorOverrides: state.colorOverrides,
    edgeFrame: state.edgeFrame,
  }
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

/**
 * Export size dialog.
 *
 * Replaces a `window.prompt` asking for a multiplier. A prompt cannot show the
 * resulting pixel size, cannot preview the aspect, and silently accepts nonsense
 * ("abc" became 1x). Each row here states what the file is for and what it will
 * measure, and the chosen row is remembered for the session so repeated exports
 * do not re-ask.
 */
let lastExportId: string | null = null

function askExportChoice(
  frame: Frame,
  printSize?: { w: number; h: number },
): Promise<ExportChoice | null> {
  return new Promise((resolve) => {
    const drawer = document.getElementById('drawer')
    if (!drawer) {
      resolve(null)
      return
    }
    const choices = exportChoices(frame, printSize)
    const suggested = choices.find((c) => c.id === lastExportId) ?? choices[1] ?? choices[0]!

    drawer.hidden = false
    drawer.dataset.open = 'true'
    drawer.innerHTML = `
      <div class="drawer__panel">
        <button class="drawer__close" data-act="close-drawer" type="button" aria-label="关闭">
          <span aria-hidden="true">×</span><span class="visually-hidden">关闭</span>
        </button>
        <div class="drawer__head">
          <h2>导出图片</h2>
          <span class="hint">画布 ${frame.w} × ${frame.h}</span>
        </div>
        <div class="drawer__body">
          <div class="export-list">
            ${choices
              .map(
                (c) => `<button class="export-card${
                  c.id === suggested.id ? ' export-card--on' : ''
                }" data-export="${c.id}" type="button">
                  <span class="export-card__body">
                    <b>${c.label}</b>
                    <span class="export-card__note">${c.note}</span>
                  </span>
                  <span class="export-card__size">${c.w} × ${c.h}</span>
                </button>`,
              )
              .join('')}
          </div>
          <div class="export-foot">
            <button class="btn btn--ghost" data-act="export-copy" type="button">复制到剪贴板（2 倍）</button>
          </div>
        </div>
      </div>
    `

    const finish = (value: ExportChoice | null): void => {
      closeDrawer()
      resolve(value)
    }

    drawer.querySelector('[data-act="close-drawer"]')?.addEventListener('click', () => finish(null))
    drawer.querySelectorAll<HTMLElement>('[data-export]').forEach((el) => {
      el.addEventListener('click', () => {
        const picked = choices.find((c) => c.id === el.dataset.export)
        if (!picked) return
        lastExportId = picked.id
        finish(picked)
      })
    })
    drawer.querySelector('[data-act="export-copy"]')?.addEventListener('click', () => {
      closeDrawer()
      void doCopyPng()
    })
  })
}

async function doCopyPng(): Promise<void> {
  const state = store.get()
  const frame = frameOf(state)
  const outW = frame.w * 2
  const outH = frame.h * 2
  try {
    await copyPng(specOf(state, frame), 2)
    toast(`已复制到剪贴板（${outW} × ${outH}）`)
  } catch (err) {
    toast(`复制失败：${(err as Error).message}`, 'error')
  }
}

async function doContactSheet(): Promise<void> {
  try {
    toast('正在生成联系表…')
    const blob = await exportContactSheet(store.get(), allThemes(), assetById, frameOf)
    downloadBlob(blob, `contact-${store.get().ratioId}.png`)
    toast('联系表已生成')
  } catch (err) {
    toast(`联系表失败：${(err as Error).message}`, 'error')
  }
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

function doExportJson(): void {
  const json = exportProject(store.get(), assets)
  downloadBlob(new Blob([json], { type: 'application/json' }), 'banner-project.json')
  toast('项目已导出')
}

function doImportJson(): void {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'application/json'
  input.addEventListener('change', async () => {
    const file = input.files?.[0]
    if (!file) return
    const text = await file.text()
    const result = importProject(text)
    if ('error' in result) {
      toast(result.error, 'error')
      return
    }
    for (const asset of result.assets) {
      await putAsset(asset)
      if (!assets.some((a) => a.id === asset.id)) assets = [...assets, asset]
    }
    reindex()
    store.set({
      ...defaultState(),
      ...result.state,
      edgeFrame: mergeEdgeFrame(result.state.edgeFrame),
    })
    renderAll()
    toast('项目已导入')
  })
  input.click()
}

// ------------------------------------------------------------------ workspace

/** The active document's display name, for the bar at the top of the left panel. */
function currentName(state: AppState): string {
  const id = getActiveId()
  const doc = listDocs().find((d) => d.id === id)
  return doc?.name ?? autoName(state.copy.title, listDocs())
}

function formatUpdatedAt(ms: number): string {
  const d = new Date(ms)
  const now = new Date()
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  if (sameDay) return `今天 ${hh}:${mm}`
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hh}:${mm}`
}

/**
 * Load a document into the canvas.
 *
 * The outgoing document needs no explicit save: every keystroke already wrote it,
 * which is what makes switching free of risk.
 */
/**
 * Load the active document, keeping session-level UI preferences.
 *
 * `Store.restore()` returns the saved document, and that payload includes view
 * state. Folding the panel and then creating or switching a document should not
 * unfold it, and a chosen zoom should survive too - those belong to how the person
 * is working, not to the poster they are working on.
 */
function restoreWithViewPrefs(): AppState {
  const current = store.get()
  const next = Store.restore(assets)
  return {
    ...next,
    leftCollapsed: current.leftCollapsed,
    leftView: current.leftView,
    zoom: current.zoom,
    showSlots: current.showSlots,
    outline: current.outline,
  }
}

function openDoc(id: string): void {
  const state = loadDoc(id)
  if (!state) {
    toast('这份作品读不出来', 'error')
    return
  }
  setActiveId(id)
  store.set(restoreWithViewPrefs(), { persist: false })
  renderAll()
  closeDrawer()
  toast(`已打开「${listDocs().find((d) => d.id === id)?.name ?? ''}」`)
}

function newDoc(): void {
  // Seeded from the current canvas so the user keeps their theme and layout choices;
  // the copy is the sample, which is the same starting point a cold boot gives.
  const seed: AppState = { ...defaultState(), themeId: store.get().themeId, layoutId: store.get().layoutId }
  const doc = createDoc(seed)
  setActiveId(doc.id)
  store.set(restoreWithViewPrefs(), { persist: false })
  renderAll()
  closeDrawer()
  toast(`已新建「${doc.name}」`)
}

function openHistory(): void {
  const drawer = document.getElementById('drawer')
  if (!drawer) return
  const docs = listDocs()
  const activeId = getActiveId()

  drawer.hidden = false
  drawer.dataset.open = 'true'
  drawer.innerHTML = `
    <div class="drawer__panel">
      <button class="drawer__close" data-act="close-drawer" type="button" aria-label="关闭">
        <span aria-hidden="true">×</span><span class="visually-hidden">关闭</span>
      </button>
      <div class="drawer__head">
        <h2>作品历史</h2>
        <span class="hint">${docs.length} 份 · 自动保存</span>
      </div>
      <div class="drawer__body">
        <div class="doclist">
          ${docs
            .map(
              (d) => `<div class="doclist__item${d.id === activeId ? ' doclist__item--on' : ''}">
                <button class="doclist__open" data-open-doc="${escapeAttr(d.id)}" type="button">
                  <span class="doclist__name">${escapeHtml(d.name)}</span>
                  <span class="doclist__meta">${formatUpdatedAt(d.updatedAt)}${
                    d.id === activeId ? ' · 当前' : ''
                  }</span>
                </button>
                <div class="doclist__acts">
                  <button class="doclist__act" data-dup-doc="${escapeAttr(d.id)}" type="button" title="复制一份">复制</button>
                  <button class="doclist__act" data-rename-doc="${escapeAttr(d.id)}" type="button" title="重命名">改名</button>
                  <button class="doclist__act doclist__act--del" data-del-doc="${escapeAttr(d.id)}" type="button" title="删除">删除</button>
                </div>
              </div>`,
            )
            .join('')}
        </div>
        <div class="picker__foot">
          <button class="btn btn--ghost" data-act="new-doc" type="button">新建作品</button>
        </div>
      </div>
    </div>
  `

  drawer.querySelector('[data-act="close-drawer"]')?.addEventListener('click', closeDrawer)
  drawer.querySelectorAll<HTMLElement>('[data-open-doc]').forEach((el) => {
    el.addEventListener('click', () => openDoc(el.dataset.openDoc ?? ''))
  })
  drawer.querySelectorAll<HTMLElement>('[data-dup-doc]').forEach((el) => {
    el.addEventListener('click', () => {
      const copy = duplicateDoc(el.dataset.dupDoc ?? '')
      if (!copy) {
        toast('复制失败', 'error')
        return
      }
      openDoc(copy.id)
      toast(`已复制为「${copy.name}」`)
    })
  })
  drawer.querySelectorAll<HTMLElement>('[data-rename-doc]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.renameDoc ?? ''
      const current = listDocs().find((d) => d.id === id)
      const name = window.prompt('作品名称', current?.name ?? '')
      if (name === null) return
      renameDoc(id, name)
      openHistory()
      renderLeft()
    })
  })
  drawer.querySelectorAll<HTMLElement>('[data-del-doc]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.delDoc ?? ''
      const target = listDocs().find((d) => d.id === id)
      if (listDocs().length <= 1) {
        toast('至少要保留一份作品', 'warn')
        return
      }
      if (!window.confirm(`删除「${target?.name ?? ''}」？此操作不可撤销。`)) return
      const wasActive = id === getActiveId()
      deleteDoc(id)
      if (wasActive) {
        store.set(restoreWithViewPrefs(), { persist: false })
        renderAll()
      }
      openHistory()
      toast('已删除')
    })
  })
  drawer.querySelectorAll<HTMLElement>('[data-act="new-doc"]').forEach((el) => {
    el.addEventListener('click', newDoc)
  })
}

// ------------------------------------------------------------------ presets

function applyPreset(id: string): void {
  const preset = PRESETS.find((p) => p.id === id)
  if (!preset) return
  const nextClass = presetClass(findPreset(preset.ratioId) ?? RATIO_PRESETS[0]!)
  const layoutId = nearestLayout(preset.layoutId, nextClass)
  store.set({
    // Recorded so the topbar select can echo the choice back on the next visit.
    presetId: preset.id,
    ratioId: preset.ratioId,
    customSize: null,
    layoutId,
    themeId: preset.themeId,
    copy: cloneCopy({ ...SAMPLE_COPY, ...preset.copy }),
  })
  // The preset rewrote the copy and possibly the layout, so the field markup and
  // limits both need regenerating.
  rebuildLeft()
  toast(`已套用「${preset.label}」`)
}

/** The preset the topbar select shows, without claiming it is active. */
const FALLBACK_PRESET_ID = 'manifesto'

/**
 * Build the preset select and echo the current choice.
 *
 * A native `<select>` is the right control here: eight single-choice options with
 * no thumbnails or search. The canvas picker is a custom drawer because it shows 65
 * cards; this does not need that machinery.
 */
function renderPresetSelect(): void {
  const sel = document.getElementById('preset-select') as HTMLSelectElement | null
  if (!sel) return
  if (!sel.options.length) {
    sel.innerHTML =
      '<option value="">自定义</option>' +
      PRESETS.map(
        (p) =>
          `<option value="${escapeAttr(p.id)}" title="${escapeAttr(p.note)}">${escapeHtml(
            p.label,
          )}</option>`,
      ).join('')
  }
  // `presetId === null` means nothing is applied. Showing the first preset in that
  // case is a starting point, not a claim about the current canvas - applying it
  // would overwrite the user's copy.
  sel.value = store.get().presetId ?? FALLBACK_PRESET_ID
}

/**
 * Echo the applied preset in the topbar select.
 *
 * The select mirrors `state.presetId`. Drift is decided in `Store.set`, which clears
 * the id whenever canvas/layout/theme change without a preset naming them, so this
 * only has to keep the DOM value in step.
 */
function syncPresetSelection(next: AppState): void {
  const sel = document.getElementById('preset-select') as HTMLSelectElement | null
  if (!sel) return
  sel.value = next.presetId ?? FALLBACK_PRESET_ID
}

// ------------------------------------------------------------------ account

function syncAccountButton(): void {
  const btn = document.getElementById('btn-account')
  if (!btn) return
  const current = session.read()
  if (!current) {
    btn.textContent = '登录'
    btn.title = ''
    return
  }
  btn.textContent = accountLabel(current.customer)
  btn.title = current.customer.name
    ? `${current.customer.name} · 查看账号`
    : '查看账号'
}

/** Drop whatever the login card was showing, including a finished "登录中…" submit. */
function resetLoginForm(): void {
  const form = document.getElementById('gate')
  if (form instanceof HTMLFormElement) form.reset()
  const error = document.getElementById('login-error')
  if (error) error.textContent = ''
  const submit = document.getElementById('login-submit') as HTMLButtonElement | null
  if (submit) {
    submit.disabled = false
    submit.textContent = '登录'
  }
}

/** Show the editor only while a customer session is stored. */
function applyAuth(): void {
  const app = document.getElementById('app')
  const wasIn = app?.dataset.auth === 'in'
  const authed = Boolean(session.read())
  if (app) app.dataset.auth = authed ? 'in' : 'out'
  if (!authed) {
    closeDrawer()
    if (wasIn) resetLoginForm()
  }
  syncAccountButton()
  if (authed && !wasIn) requestAnimationFrame(fitStage)
}

function openAccount(): void {
  const current = session.read()
  if (current) openSignedIn(current.customer)
}

function bindLoginForm(): void {
  const form = document.getElementById('gate')
  form?.addEventListener('submit', (ev) => {
    ev.preventDefault()
    const phone = (document.getElementById('login-phone') as HTMLInputElement | null)?.value ?? ''
    const password = (document.getElementById('login-password') as HTMLInputElement | null)?.value ?? ''
    void submitLogin(phone, password)
  })
}

async function submitLogin(phone: string, password: string): Promise<void> {
  const error = document.getElementById('login-error')
  const submit = document.getElementById('login-submit') as HTMLButtonElement | null
  if (error) error.textContent = ''
  if (submit) {
    submit.disabled = true
    submit.textContent = '登录中…'
  }
  try {
    const saved = await session.login(phone, password)
    applyAuth()
    resetLoginForm()
    toast(`已登录 ${accountLabel(saved.customer)}`)
  } catch (err) {
    const message = err instanceof LoginError ? err.message : '登录失败，请稍后再试'
    if (error) error.textContent = message
    else toast(message, 'error')
  } finally {
    if (submit && document.getElementById('app')?.dataset.auth !== 'in') {
      submit.disabled = false
      submit.textContent = '登录'
    }
  }
}

function openSignedIn(customer: CustomerProfile): void {
  const drawer = document.getElementById('drawer')
  if (!drawer) return
  const name = customer.name.trim()
  drawer.hidden = false
  drawer.dataset.open = 'true'
  drawer.innerHTML = `
    <div class="drawer__panel drawer__panel--narrow">
      <button class="drawer__close" data-act="close-drawer" type="button" aria-label="关闭">
        <span aria-hidden="true">×</span><span class="visually-hidden">关闭</span>
      </button>
      <div class="drawer__head">
        <h2>账号</h2>
      </div>
      <div class="drawer__body">
        <div class="account-card">
          <b>${escapeHtml(accountLabel(customer))}</b>
          ${name ? `<span>${escapeHtml(name)}</span>` : ''}
        </div>
        <p class="hint">退出后需要重新登录才能继续编辑。</p>
        <div class="login-actions">
          <button class="btn" id="btn-logout" type="button">退出登录</button>
        </div>
      </div>
    </div>
  `
  drawer.querySelector('[data-act="close-drawer"]')?.addEventListener('click', closeDrawer)
  drawer.querySelector('#btn-logout')?.addEventListener('click', () => confirmLogout(customer))
}

function confirmLogout(customer: CustomerProfile): void {
  const drawer = document.getElementById('drawer')
  if (!drawer) return
  drawer.hidden = false
  drawer.dataset.open = 'true'
  drawer.innerHTML = `
    <div class="drawer__panel drawer__panel--narrow">
      <button class="drawer__close" data-act="close-drawer" type="button" aria-label="关闭">
        <span aria-hidden="true">×</span><span class="visually-hidden">关闭</span>
      </button>
      <div class="drawer__head">
        <h2>退出登录</h2>
      </div>
      <div class="drawer__body">
        <p class="hint">确定退出 <b class="logout-account">${escapeHtml(accountLabel(customer))}</b>？退出后需要重新登录才能继续编辑。</p>
        <div class="login-actions">
          <button class="btn" id="btn-logout-cancel" type="button">取消</button>
          <button class="btn btn--primary" id="btn-logout-confirm" type="button">退出登录</button>
        </div>
      </div>
    </div>
  `
  drawer.querySelector('[data-act="close-drawer"]')?.addEventListener('click', closeDrawer)
  drawer.querySelector('#btn-logout-cancel')?.addEventListener('click', () => openSignedIn(customer))
  drawer.querySelector('#btn-logout-confirm')?.addEventListener('click', () => {
    const confirm = drawer.querySelector('#btn-logout-confirm') as HTMLButtonElement | null
    if (confirm) confirm.disabled = true
    void session.logout().then(() => {
      closeDrawer()
      applyAuth()
      toast('已退出')
    })
  })
  ;(drawer.querySelector('#btn-logout-cancel') as HTMLButtonElement | null)?.focus()
}

// ------------------------------------------------------------------ copilot

function copilotUrl(): string {
  const fromEnv = import.meta.env.VITE_ADMIN_API_BASE
  const base = (typeof fromEnv === 'string' && fromEnv.trim()) || DEFAULT_API_BASE
  return `${base.replace(/\/+$/, '')}/banner-copilot`
}

function appendCopilot(kind: 'user' | 'assistant' | 'note', text: string): HTMLElement {
  document.getElementById('copilot-hint')?.remove()
  const log = document.getElementById('copilot-log')
  const el = document.createElement('div')
  el.className = `copilot__msg copilot__msg--${kind}`
  el.textContent = text
  log?.appendChild(el)
  if (log) log.scrollTop = log.scrollHeight
  return el
}

function reflectCopilot(patch: Partial<AppState>): void {
  store.set(patch)
  const state = store.get()
  if ((patch.copy || patch.themeId) && !state.leftCollapsed && state.leftView === 'copy') {
    rebuildLeft()
  }
  if (patch.edgeFrame) syncEdgeControls()
}

function bindCopilot(): void {
  const form = document.getElementById('copilot-form') as HTMLFormElement | null
  const input = document.getElementById('copilot-input') as HTMLTextAreaElement | null
  const send = document.getElementById('copilot-send') as HTMLButtonElement | null
  const revert = document.getElementById('copilot-revert') as HTMLButtonElement | null
  if (!form || !input || !send || !revert) return

  const history: { role: 'user' | 'assistant'; content: string }[] = []
  let revertSnap: PosterSnapshot | null = null
  let busy = false

  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault()
      form.requestSubmit()
    }
  })

  revert.addEventListener('click', () => {
    if (!revertSnap || busy) return
    store.set(restorePosterPatch(revertSnap))
    const state = store.get()
    if (!state.leftCollapsed && state.leftView === 'copy') rebuildLeft()
    syncEdgeControls()
    revertSnap = null
    revert.disabled = true
    appendCopilot('note', '已撤销本轮修改')
  })

  form.addEventListener('submit', (ev) => {
    ev.preventDefault()
    const text = input.value.trim()
    if (!text || busy) return
    busy = true
    input.value = ''
    input.disabled = true
    send.disabled = true
    revert.disabled = true
    appendCopilot('user', text)
    const snap = capturePoster(store.get())
    let bubble: HTMLElement | null = null
    let changed = false
    void session
      .accessToken()
      .then((token) => {
        if (!token) throw new Error('请重新登录')
        return runPosterTurn({
          url: copilotUrl(),
          token,
          history,
          userText: text,
          state: () => store.get(),
          assets,
          brandAvailable: Boolean(brandTheme),
          apply: (patch) => {
            reflectCopilot(patch)
            changed = true
          },
          onText: (reply) => {
            if (!bubble) bubble = appendCopilot('assistant', reply)
            else bubble.textContent = reply
            const log = document.getElementById('copilot-log')
            if (log) log.scrollTop = log.scrollHeight
          },
          onNote: (note) => {
            if (note.startsWith('已更新')) changed = true
            appendCopilot('note', note)
          },
        })
      })
      .then((result) => {
        const assistant = result.assistant || (result.changed || changed ? '已更新海报。' : '')
        if (assistant) {
          if (!bubble) appendCopilot('assistant', assistant)
          else if (!bubble.textContent) bubble.textContent = assistant
          history.push({ role: 'user', content: text }, { role: 'assistant', content: assistant })
        }
        if (result.changed || changed) revertSnap = snap
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : '助手暂时不可用'
        appendCopilot('note', message)
        if (changed) revertSnap = snap
      })
      .finally(() => {
        busy = false
        input.disabled = false
        send.disabled = false
        revert.disabled = !revertSnap
        input.focus()
      })
  })
}

// ------------------------------------------------------------------ wiring

function renderAll(): void {
  mountPoster()
  renderLeft()
  renderRight()
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, '&quot;')
}

async function boot(): Promise<void> {
  mountLayoutStyles()

  setFontWarningSink((missing) => {
    toast(`缺少字体：${missing.join('、')}，已用回退字体渲染`, 'warn')
  })
  verifyFonts(FALLBACK_FONTS)

  try {
    assets = await loadAssets()
  } catch {
    assets = []
  }
  reindex()

  store.set(Store.restore(assets), { persist: false })

  store.subscribe((next, prev) => {
    mountPoster()
    // Never rebuild the panels wholesale on every store change: replacing their
    // markup destroys the focused input mid-keystroke and resets the panel scroll
    // (both reported as "the input blurs after one character"). Typing only needs
    // the read-only metrics and the checks refreshed in place.
    refreshLeftMeta()
    runChecks()
    syncPresetSelection(next)
    // Folding, unfolding, and switching sections all change the left panel's markup
    // itself, so those are the changes that must rebuild it.
    if (
      prev.leftCollapsed !== next.leftCollapsed ||
      prev.leftView !== next.leftView
    ) {
      rebuildLeft()
      requestAnimationFrame(fitStage)
    }
    if (rightPanelNeedsRebuild(prev, next)) rebuildRight()
  })

  renderAll()
  renderPresetSelect()

  document
    .getElementById('preset-select')
    ?.addEventListener('change', (ev) => {
      const id = (ev.target as HTMLSelectElement).value
      // "自定义" clears the echo without touching the canvas: the user wants to stop
      // being told a preset governs this design, not to lose their edits.
      if (!id) {
        store.set({ presetId: null })
        return
      }
      applyPreset(id)
    })

  document.getElementById('btn-export')?.addEventListener('click', () => void doExportPng())
  document.getElementById('btn-copy')?.addEventListener('click', () => void doCopyPng())
  document.getElementById('btn-account')?.addEventListener('click', openAccount)
  bindLoginForm()
  bindCopilot()
  session.subscribe(() => applyAuth())
  applyAuth()
  window.addEventListener('storage', (ev) => {
    if (ev.key === SESSION_STORAGE_KEY) applyAuth()
  })
  // A stored access token may already be inside its expiry window. A rejected
  // refresh clears the session and returns to the login gate.
  void session.refresh().finally(() => applyAuth())
  if (!session.read()) {
    ;(document.getElementById('login-phone') as HTMLInputElement | null)?.focus()
  }
  document.getElementById('btn-contact')?.addEventListener('click', () => void doContactSheet())
  document.getElementById('btn-export-json')?.addEventListener('click', doExportJson)
  document.getElementById('btn-import')?.addEventListener('click', doImportJson)

  // Dialogs close only via their own 关闭 button. Clicking the dimmed backdrop is
  // deliberately inert: a mis-click outside a form with unsaved width/height or a
  // scrolled preset list would discard the user's position and input.
  // (Escape is left unbound for the same reason - see the keydown handler below.)

  window.addEventListener('keydown', (ev) => {
    if (document.getElementById('app')?.dataset.auth !== 'in') return
    if ((ev.metaKey || ev.ctrlKey) && ev.shiftKey && ev.key.toLowerCase() === 'c') {
      ev.preventDefault()
      void doCopyPng()
    }
    // Dialogs are closed explicitly (their 关闭 button or an applied action);
    // Escape must not discard an in-progress size entry.
  })

  let resizeTimer = 0
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(fitStage, 120)
  })
}

boot().catch((err) => {
  console.error(err)
  const stage = document.getElementById('stage')
  if (stage) {
    stage.innerHTML = `<div class="boot-error">启动失败：${escapeHtml((err as Error).message)}</div>`
  }
})

declare global {
  interface Window {
    __banner?: {
      state: () => AppState
      render: (patch: Partial<AppState>) => void
      poster: () => HTMLElement | null
      presets: () => RatioPreset[]
      layouts: () => typeof LAYOUTS
      themes: () => Theme[]
      applyRatio: (id: string) => void
      setTheme: (id: string) => void
      setLayout: (id: string) => void
      /** Fully styled poster markup for off-screen review sheets. */
      renderToHtml: (layoutId: string, ratioId: string, themeId: string) => string | null
      /**
       * Export the current state at an explicit pixel size; used by the verify
       * scripts. The element argument is accepted and ignored - see the
       * implementation note.
       */
      exportElement: (
        el: HTMLElement | null,
        w: number,
        h: number,
        outW?: number,
        outH?: number,
      ) => Promise<Blob>
      /** Export the current state at an exact size, no frame arguments. */
      exportSpec: (outW: number, outH: number) => Promise<Blob>
      /** The ingested brand kit, independent of which panel is showing. */
      assets: () => BrandAsset[]
    }
  }
}

// A tiny handle for the fit checker, the review sheet, and manual console work.
window.__banner = {
  state: () => store.get(),
  render: (patch) => store.set(patch, { persist: false }),
  poster: () => document.getElementById('poster'),
  presets: () => RATIO_PRESETS,
  layouts: () => LAYOUTS,
  themes: () => allThemes(),
  /**
   * The ingested brand kit, independent of which panel is showing.
   *
   * The tray only exists while the assets section is open, so a check that just
   * wants to know "the upload landed" reads this instead of counting DOM nodes.
   */
  assets: () => assets,
  applyRatio,
  setTheme: (id) => store.set({ themeId: id }),
  setLayout: (id) => store.set({ layoutId: id }),
  renderToHtml: (layoutId, ratioId, themeId) => {
    const preset = findPreset(ratioId)
    if (!preset) return null
    const frame = {
      presetId: ratioId,
      w: preset.w,
      h: preset.h,
      ratioClass: presetClass(preset),
      isHorizontal: preset.w > preset.h,
    }
    const layout = findLayout(layoutId)
    const theme = findTheme(themeId, brandTheme ? [brandTheme] : [])
    const state = store.get()
    const { html, classes } = renderPoster({
      layout,
      theme,
      copy: state.copy,
      frame,
      assets: state.assets,
      assetById,
      colorOverrides: state.colorOverrides,
      edgeFrame: state.edgeFrame,
    })
    const colors = resolveTextColors(theme, layout, state.colorOverrides)
    return `<article class="${classes}" style="${themeVars(theme)};${frameVars(
      frame,
    )};${titleLineHeightVar(layout)};${textColorVars(colors)};width:${frame.w}px;height:${
      frame.h
    }px">${html}</article>`
  },
  /**
   * Export the current state at an explicit size.
   *
   * The first argument is accepted for backward compatibility with the checkers,
   * which pass the on-stage poster element. It is deliberately ignored: capturing
   * that node produced a stage-scaled render (800px of content inside a 1080px
   * canvas), which is exactly the softness this function was fixed to remove.
   */
  exportElement: async (_el: HTMLElement | null, w: number, h: number, outW?: number, outH?: number) => {
    const frame: Frame = {
      presetId: 'export',
      w,
      h,
      ratioClass: classify(w, h),
      isHorizontal: w > h,
    }
    return exportPng(specOf(store.get(), frame), outW ?? w, outH ?? h)
  },
  exportSpec: (outW: number, outH: number) =>
    exportPng(specOf(store.get(), frameOf(store.get())), outW, outH),
}
