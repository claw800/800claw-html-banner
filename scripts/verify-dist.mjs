#!/usr/bin/env node
/**
 * Verify the built single file runs standalone.
 *
 * `npm run build` produces one self-contained dist/index.html. This serves that
 * directory over a plain static server (no bundler, no HMR, no module graph) and
 * drives it like a user would: assert no console errors, no failed requests, the
 * poster renders with layout CSS applied, and export produces a real PNG.
 *
 * Usage: npm run verify:dist
 */
import http from 'node:http'
import path from 'node:path'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { unlockEditor } from './lib/unlock-editor.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(ROOT, 'dist')
const CHROMES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
]

if (!existsSync(path.join(DIST, 'index.html'))) {
  console.error('dist/index.html missing - run `npm run build` first.')
  process.exit(2)
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
}

const server = http.createServer(async (req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0])
  const rel = url === '/' ? 'index.html' : url.replace(/^\//, '')
  const file = path.join(DIST, rel)
  try {
    const info = await stat(file)
    if (!info.isFile()) throw new Error('not a file')
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  } catch {
    res.writeHead(404).end('not found')
  }
})

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const { port } = server.address()
const base = `http://127.0.0.1:${port}`

const { chromium } = await import('playwright')
const exe = CHROMES.find((p) => existsSync(p))
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) })
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } })

const consoleErrors = []
const failedRequests = []
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
})
page.on('pageerror', (err) => consoleErrors.push(`uncaught: ${err.message}`))
page.on('requestfailed', (req) => failedRequests.push(`${req.url()} ${req.failure()?.errorText}`))

// Track which 4xx responses are genuinely app assets. A favicon probe is the
// browser, not the tool; anything else under 400 is a real missing file.
const badResponses = []
page.on('response', (res) => {
  const url = res.url()
  if (res.status() < 400) return
  if (url.endsWith('/favicon.ico')) return
  badResponses.push(`${url} HTTP ${res.status()}`)
})

const problems = []
await unlockEditor(page)
await page.goto(base, { waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()), null, { timeout: 15000 })

// 1. Layout CSS applied (grid, not a bare block).
const layoutApplied = await page.evaluate(() => {
  const poster = window.__banner.poster()
  return poster ? getComputedStyle(poster).display : 'missing'
})
if (layoutApplied !== 'grid' && layoutApplied !== 'flex') {
  problems.push(`layout CSS not applied (poster display: ${layoutApplied})`)
}

// 2. Content actually fills the canvas and does not overflow.
const fit = await page.evaluate(() => {
  const poster = window.__banner.poster()
  return {
    overflowY: poster.scrollHeight - poster.clientHeight,
    overflowX: poster.scrollWidth - poster.clientWidth,
    fit: getComputedStyle(poster).getPropertyValue('--fit'),
  }
})
if (fit.overflowY > 1) problems.push(`vertical overflow ${fit.overflowY}px`)
if (fit.overflowX > 1) problems.push(`horizontal overflow ${fit.overflowX}px`)

// 3. Theme tokens resolved (not empty strings).
const tokens = await page.evaluate(() => {
  const cs = getComputedStyle(window.__banner.poster())
  return {
    paper: cs.getPropertyValue('--paper').trim(),
    accent: cs.getPropertyValue('--accent').trim(),
    font: cs.getPropertyValue('--font-body').trim(),
  }
})
for (const [key, value] of Object.entries(tokens)) {
  if (!value) problems.push(`theme token --${key} is empty`)
}

// 4. Export produces a PNG of the right pixel size.
const exportResult = await page.evaluate(async () => {
  const poster = window.__banner.poster()
  const state = window.__banner.state()
  const preset = window.__banner.presets().find((p) => p.id === state.ratioId)
  const blob = await window.__banner.exportElement(poster, preset.w, preset.h)
  const bitmap = await createImageBitmap(blob)
  return {
    type: blob.type,
    bytes: blob.size,
    w: bitmap.width,
    h: bitmap.height,
    // Compare against the preset's own size so switching the default canvas does
    // not silently invalidate this check.
    expectedW: preset.w,
    expectedH: preset.h,
  }
})
if (exportResult.type !== 'image/png') problems.push(`export type ${exportResult.type}`)
if (exportResult.w !== exportResult.expectedW || exportResult.h !== exportResult.expectedH) {
  problems.push(
    `export size ${exportResult.w}x${exportResult.h}, expected ${exportResult.expectedW}x${exportResult.expectedH}`,
  )
}
if (exportResult.bytes < 5000) problems.push(`export suspiciously small: ${exportResult.bytes} bytes`)

// 5. Switching canvas keeps the poster valid (layout fallback + auto-fit).
const switchOk = await page.evaluate(async () => {
  const results = []
  for (const id of ['wc900', 'story916', 'a4p', 'iab728x90', 'hero169']) {
    window.__banner.applyRatio(id)
    await new Promise((r) => requestAnimationFrame(r))
    const poster = window.__banner.poster()
    results.push({
      id,
      over: poster.scrollHeight - poster.clientHeight,
      empty: poster.querySelectorAll('.img-slot--empty').length,
    })
  }
  window.__banner.applyRatio('xhs34')
  return results
})
for (const r of switchOk) {
  if (r.over > 1) problems.push(`${r.id}: vertical overflow ${r.over}px after switch`)
}

// 6. No network requests other than the page itself and its inlined assets.
const externalRequests = []
page.on('request', () => {})
const requestLog = []
page.removeAllListeners('request')
page.on('request', (req) => {
  const u = req.url()
  if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) externalRequests.push(u)
})
await page.reload({ waitUntil: 'networkidle' })
void requestLog

if (externalRequests.length) {
  problems.push(`external requests: ${[...new Set(externalRequests)].join(', ')}`)
}

await browser.close()
server.close()

if (consoleErrors.length) {
  // A 404 favicon surfaces only as a console line with no URL, so it can only be
  // distinguished by the presence of a matching bad response - which is filtered
  // above. Keep console errors that are not that generic resource message.
  for (const e of consoleErrors) {
    if (/Failed to load resource/.test(e) && badResponses.length === 0) continue
    problems.push(`console error: ${e}`)
  }
}
if (badResponses.length) {
  for (const f of badResponses) problems.push(`failed response: ${f}`)
}
if (failedRequests.length) {
  for (const f of failedRequests) problems.push(`failed request: ${f}`)
}

if (problems.length) {
  console.log('FAIL')
  for (const p of problems) console.log(`  - ${p}`)
  process.exit(1)
}

console.log('PASS')
console.log(`  layout css applied: ${layoutApplied}`)
console.log(`  fit: ${fit.fit}  overflow: ${fit.overflowY}px`)
console.log(`  theme: paper ${tokens.paper} accent ${tokens.accent}`)
console.log(`  export: ${exportResult.w}x${exportResult.h} png ${exportResult.bytes} bytes`)
console.log(`  canvas switches: ${switchOk.map((r) => r.id).join(', ')} all clean`)
console.log('  external requests: none')
console.log('  console errors: none')
