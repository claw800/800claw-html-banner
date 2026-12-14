#!/usr/bin/env node
/**
 * CDP export fallback: capture the live preview with Chromium's own compositor.
 *
 * The in-browser `modern-screenshot` path is the primary one and measures within
 * 0.18/255 of this. This script exists for the two cases where cloning the DOM
 * is the wrong tool: canvases too tall for a single canvas element, and any
 * future feature that reads remote images.
 *
 * Usage (needs `npm run dev` running):
 *   node scripts/export.mjs --ratio xhs34 --layout hero-center --theme warm
 *   node scripts/export.mjs --ratio a4p --scale 3.125 --out a4.png
 */
import path from 'node:path'
import { mkdir } from 'node:fs/promises'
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

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`)
  if (i === -1) return fallback
  return process.argv[i + 1] ?? fallback
}

const ratioId = arg('ratio', 'xhs34')
const layoutId = arg('layout', null)
const themeId = arg('theme', null)
const scale = Number(arg('scale', '1'))
const out = arg('out', path.join(ROOT, 'dist', `export-${ratioId}-${scale}x.png`))

const { chromium } = await import('playwright')
const exe = CHROMES.find((p) => existsSync(p))
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) })
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: scale })
await unlockEditor(page)
await page.goto(process.env.BANNER_URL ?? 'http://127.0.0.1:5411/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))

await page.evaluate(
  ({ ratioId, layoutId, themeId }) => {
    window.__banner.applyRatio(ratioId)
    if (layoutId) window.__banner.setLayout(layoutId)
    if (themeId) window.__banner.setTheme(themeId)
  },
  { ratioId, layoutId, themeId },
)
await page.waitForTimeout(300)

await mkdir(path.dirname(out), { recursive: true })
await page.locator('#poster').screenshot({ path: out, type: 'png' })
console.log(`exported: ${out}`)
await browser.close()
