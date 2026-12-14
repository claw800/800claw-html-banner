#!/usr/bin/env node
/**
 * Print-size export check: verify the exact 300dpi pixel output for every print
 * preset, driven through the app's real export path.
 *
 * 794 * 3.125 = 2481.25, so a naive multiplier lands on 2481x3509 while A4 at
 * 300dpi is exactly 2480x3508. This asserts the explicit resample wins.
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

const { chromium } = await import('playwright')
const exe = CHROMES.find((p) => existsSync(p))
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) })
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } })
await unlockEditor(page)
await page.goto(process.env.BANNER_URL ?? 'http://127.0.0.1:5411/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))

const results = await page.evaluate(async () => {
  const banner = window.__banner
  const printPresets = banner.presets().filter((p) => p.group === 'print')
  const out = []
  for (const preset of printPresets) {
    banner.applyRatio(preset.id)
    await new Promise((r) => requestAnimationFrame(r))
    const poster = banner.poster()
    const target = preset.exportSize
    // Use a small scale for the render, then let the exporter resample to the
    // exact print size, which is what the UI does.
    const blob = await banner.exportElement(poster, preset.w, preset.h, target.w, target.h)
    const bitmap = await createImageBitmap(blob)
    out.push({
      id: preset.id,
      expected: [target.w, target.h],
      actual: [bitmap.width, bitmap.height],
      ok: bitmap.width === target.w && bitmap.height === target.h,
    })
  }
  return out
})

await browser.close()

const failures = results.filter((r) => !r.ok)
for (const r of results) {
  console.log(
    `${r.ok ? 'ok  ' : 'FAIL'}  ${r.id.padEnd(12)} expected ${r.expected.join('x').padEnd(11)} actual ${r.actual.join('x')}`,
  )
}
console.log(`\n${results.length} print presets · ${failures.length} failed`)
process.exit(failures.length ? 1 : 0)
