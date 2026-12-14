#!/usr/bin/env node
/**
 * Render one canvas across many themes, to check a theme family reads correctly
 * on multiple layouts at once.
 *
 * Usage:
 *   node scripts/sheet-themes.mjs --ratio xhs34 --layout kpi
 *   node scripts/sheet-themes.mjs --ratio sq1080 --layout podium --group default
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
const layoutId = arg('layout', 'kpi')
const outPath = arg('out', path.join(ROOT, '.fit-shots', `themes-${layoutId}-${ratioId}.png`))

const { chromium } = await import('playwright')
const exe = CHROMES.find((p) => existsSync(p))
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
await unlockEditor(page)
await page.goto(process.env.BANNER_URL ?? 'http://127.0.0.1:5411/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))

await page.evaluate(
  ({ ratioId, layoutId }) => {
    const banner = window.__banner
    banner.applyRatio(ratioId)
    banner.setLayout(layoutId)
    const preset = banner.presets().find((p) => p.id === ratioId)
    const themes = banner.themes()

    document.body.innerHTML = ''
    document.body.style.cssText = 'margin:0;background:#F2F0EC;font-family:system-ui'

    const head = document.createElement('div')
    head.style.cssText = 'padding:18px 24px 6px;font:600 17px "Noto Sans SC",system-ui;color:#1F1D1A'
    head.textContent = `${themes.length} 主题 · 版式 ${layoutId} · ${preset.w}×${preset.h}`
    document.body.appendChild(head)

    const grid = document.createElement('div')
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:14px;padding:10px 24px 26px'
    document.body.appendChild(grid)

    const tileW = 320
    for (const theme of themes) {
      const wrap = document.createElement('div')
      wrap.style.cssText = 'display:grid;gap:5px'

      const box = document.createElement('div')
      box.style.cssText = `position:relative;width:${tileW}px;height:${Math.round(
        (tileW * preset.h) / preset.w,
      )}px;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.13);background:#fff`

      const html = banner.renderToHtml(layoutId, ratioId, theme.id)
      if (html) {
        const inner = document.createElement('div')
        inner.style.cssText = `position:absolute;top:0;left:0;width:${preset.w}px;height:${preset.h}px;transform:scale(${tileW / preset.w});transform-origin:top left`
        inner.innerHTML = html
        box.appendChild(inner)
      }
      wrap.appendChild(box)

      const label = document.createElement('div')
      label.style.cssText = 'font:600 12.5px "Noto Sans SC",system-ui;color:#1F1D1A'
      label.textContent = `${theme.label['zh-CN']} · ${theme.id}`
      wrap.appendChild(label)

      grid.appendChild(wrap)
    }
  },
  { ratioId, layoutId },
)

await page.waitForTimeout(400)
await page.screenshot({ path: outPath, fullPage: true })
console.log(`sheet: ${outPath}`)
await browser.close()
