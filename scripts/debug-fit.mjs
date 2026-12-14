#!/usr/bin/env node
/** Dump the tallest overflowing boxes for one (layout, ratio) pair. */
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

const layoutId = process.argv[2] ?? 'series'
const ratioId = process.argv[3] ?? 'ultra219'

const { chromium } = await import('playwright')
const exe = CHROMES.find((p) => existsSync(p))
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
await unlockEditor(page)
await page.goto(process.env.BANNER_URL ?? 'http://127.0.0.1:5411/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))

const out = await page.evaluate(
  ({ layoutId, ratioId }) => {
    window.__banner.setLayout(layoutId)
    window.__banner.applyRatio(ratioId)
    const poster = window.__banner.poster()
    const pr = poster.getBoundingClientRect()
    const scaleY = poster.clientHeight / pr.height
    const rows = []
    const walk = (node, depth) => {
      for (const el of node.children) {
        const r = el.getBoundingClientRect()
        if (!r.height) continue
        const top = (r.top - pr.top) * scaleY
        const bottom = (r.bottom - pr.top) * scaleY
        if (bottom > poster.clientHeight + 2) {
          rows.push({
            depth,
            tag: el.tagName.toLowerCase(),
            cls: el.className.toString().slice(0, 60),
            top: Math.round(top),
            bottom: Math.round(bottom),
            h: Math.round(r.height * scaleY),
          })
        }
        walk(el, depth + 1)
      }
    }
    walk(poster, 0)
    const cs = getComputedStyle(poster)
    return {
      client: poster.clientHeight,
      scroll: poster.scrollHeight,
      vars: {
        body: cs.getPropertyValue('--fs-body').trim(),
        title: cs.getPropertyValue('--fs-title').trim(),
        pad: cs.getPropertyValue('--pad').trim(),
        gap: cs.getPropertyValue('--gap').trim(),
      },
      rows: rows.sort((a, b) => a.depth - b.depth).slice(0, 14),
    }
  },
  { layoutId, ratioId },
)

console.log(JSON.stringify(out, null, 2))
await browser.close()
