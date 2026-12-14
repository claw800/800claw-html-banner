#!/usr/bin/env node
/**
 * Render a contact sheet of every layout supported by one ratio class into a
 * single PNG, for visual review.
 *
 * Usage:
 *   node scripts/sheet.mjs                     # default canvas, warm theme
 *   node scripts/sheet.mjs --ratio xhs34 --theme warm --out sheet.png
 */
import path from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { unlockEditor } from './lib/unlock-editor.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const CHROMES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
]

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`)
  if (i === -1) return fallback
  return process.argv[i + 1] ?? fallback
}

const ratioId = arg('ratio', 'xhs34')
const themeId = arg('theme', 'warm')
const layoutFilter = arg('layout', null)
const outPath = arg('out', path.join(ROOT, '.fit-shots', `sheet-${ratioId}-${themeId}.png`))

const { chromium } = await import('playwright')
const exe = CHROMES.find((p) => existsSync(p))
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
await unlockEditor(page)
await page.goto(process.env.BANNER_URL ?? 'http://127.0.0.1:5411/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))

await page.evaluate(
  ({ ratioId, themeId, layoutFilter }) => {
    window.__banner.applyRatio(ratioId)
    window.__banner.setTheme(themeId)

    const banner = window.__banner
    const state = banner.state()
    const preset = banner.presets().find((p) => p.id === ratioId)
    const classify = (w, h) => {
      const r = w / h
      if (h <= 260 && r >= 2.4) return 'strip'
      if (r < 0.4) return 'xtall'
      if (r < 0.62) return 'tall'
      if (r < 0.92) return 'portrait'
      if (r <= 1.08) return 'square'
      if (r <= 1.45) return 'landscape'
      if (r <= 2.4) return 'wide'
      return 'xwide'
    }
    const cls = classify(preset.w, preset.h)
    const usable = banner
      .layouts()
      .filter((l) => l.classes.includes(cls) && (!layoutFilter || l.id === layoutFilter))

    document.body.innerHTML = ''
    document.body.style.cssText = 'margin:0;background:#F2F0EC;font-family:system-ui'

    const head = document.createElement('div')
    head.style.cssText =
      'padding:18px 24px 6px;font:600 17px "Noto Sans SC",system-ui;color:#1F1D1A'
    head.textContent = `${usable.length} 版式 · ${preset.w}×${preset.h} · ${cls} · 主题 ${themeId}`
    document.body.appendChild(head)

    const grid = document.createElement('div')
    grid.style.cssText =
      'display:grid;grid-template-columns:repeat(4,1fr);gap:14px;padding:10px 24px 26px'
    document.body.appendChild(grid)

    const tileW = 320
    for (const layout of usable) {
      const wrap = document.createElement('div')
      wrap.style.cssText = 'display:grid;gap:6px'

      const frameBox = document.createElement('div')
      frameBox.style.cssText = `position:relative;width:${tileW}px;height:${Math.round(
        (tileW * preset.h) / preset.w,
      )}px;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.13);background:#fff`

      // Reuse the live renderer by asking the app for markup at this canvas.
      const html = banner.renderToHtml(layout.id, ratioId, themeId)
      if (html) {
        const inner = document.createElement('div')
        // The tile is a scaled clone of the authored canvas: the poster inside
        // keeps its authored px size so every variable resolves as it does in
        // the editor.
        inner.style.cssText = `position:absolute;top:0;left:0;width:${preset.w}px;height:${preset.h}px;transform:scale(${tileW / preset.w});transform-origin:top left`
        inner.innerHTML = html
        frameBox.appendChild(inner)
      }
      wrap.appendChild(frameBox)

      const label = document.createElement('div')
      label.style.cssText = 'font:600 12.5px "Noto Sans SC",system-ui;color:#1F1D1A'
      label.textContent = `${layout.label} · ${layout.id}`
      wrap.appendChild(label)

      const note = document.createElement('div')
      note.style.cssText = 'font:11px "Noto Sans SC",system-ui;color:#6E6A63;margin-top:-4px'
      note.textContent = layout.useFor
      wrap.appendChild(note)

      grid.appendChild(wrap)
    }
    void state
  },
  { ratioId, themeId, layoutFilter },
)

await page.waitForTimeout(400)
await page.screenshot({ path: outPath, fullPage: true })
console.log(`sheet: ${outPath}`)
await browser.close()
