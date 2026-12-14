#!/usr/bin/env node
/**
 * Verify export and clipboard resolution.
 *
 * The bug this guards against: export captured the on-stage poster element, which
 * the stage scales down to fit the viewport (`transform: scale(0.74)`). The result
 * was an 800px-wide render pasted into a 1080px canvas, transparent outside it.
 * Asking for "2x" only enlarged that 800px render, so the picture looked soft no
 * matter which multiplier was chosen.
 *
 * Asserted here:
 *  1. The exported raster fills the canvas edge to edge - no transparent border.
 *  2. The PNG's real header dimensions match the requested size.
 *  3. A 2K render carries meaningfully more detail than the 1x render.
 *  4. Every canvas offers at least two distinct, ascending output sizes.
 *  5. Clipboard copy also uses 2x rather than the canvas size.
 */
import path from 'node:path'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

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
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))

const problems = []
const report = {}
mkdirSync(path.join(ROOT, '.fit-shots'), { recursive: true })

// ---------------------------------------------------- fixture with fine detail
// A flat colour would render identically at every scale, hiding the very problem
// this script exists to catch. Fine stripes make resampling visibly lossy.
const detailPath = path.join(ROOT, '.fit-shots', 'export-detail.png')
const dataUrl = await page.evaluate(() => {
  const c = document.createElement('canvas')
  c.width = 2400
  c.height = 1000
  const g = c.getContext('2d')
  const grad = g.createLinearGradient(0, 0, 2400, 1000)
  grad.addColorStop(0, '#0B2A55')
  grad.addColorStop(0.55, '#1D5EA8')
  grad.addColorStop(1, '#7FB4E4')
  g.fillStyle = grad
  g.fillRect(0, 0, 2400, 1000)
  g.strokeStyle = 'rgba(255,255,255,0.35)'
  g.lineWidth = 1
  for (let x = 0; x < 2400; x += 4) {
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x, 1000)
    g.stroke()
  }
  return c.toDataURL('image/png')
})
writeFileSync(detailPath, Buffer.from(dataUrl.split(',')[1], 'base64'))

const chooser = page.waitForEvent('filechooser')
await page.locator('.stage__toolbar [data-act="upload-image"]').click()
await (await chooser).setFiles(detailPath)
await page.waitForTimeout(2000)
const assetId = await page.evaluate(() => window.__banner.assets()[0]?.id ?? null)
if (!assetId) problems.push('fixture image did not reach the brand kit')

await page.evaluate((id) => {
  window.__banner.applyRatio('wc235')
  window.__banner.setLayout('plain-left')
  window.__banner.render({ assets: { ...window.__banner.state().assets, hero: id } })
}, assetId)
await page.waitForTimeout(700)

// ---------------------------------------------------- 1. raster fills the canvas
report.rasters = await page.evaluate(async () => {
  const B = window.__banner
  const preset = B.presets().find((p) => p.id === B.state().ratioId)
  const rows = []
  for (const [name, w, h] of [
    ['1x', preset.w, preset.h],
    ['2k', 2000, Math.round((2000 * preset.h) / preset.w)],
  ]) {
    const blob = await B.exportSpec(w, h)
    const bmp = await createImageBitmap(blob)
    const c = document.createElement('canvas')
    c.width = bmp.width
    c.height = bmp.height
    const g = c.getContext('2d')
    g.drawImage(bmp, 0, 0)
    const d = g.getImageData(0, 0, bmp.width, bmp.height).data

    let minX = 1e9
    let minY = 1e9
    let maxX = -1
    let maxY = -1
    let transparent = 0
    for (let y = 0; y < bmp.height; y += 1) {
      for (let x = 0; x < bmp.width; x += 1) {
        if (d[(y * bmp.width + x) * 4 + 3] <= 8) {
          transparent += 1
        } else {
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }

    // Mean absolute luminance gradient: a proxy for how much fine detail survived.
    let grad = 0
    let n = 0
    for (let y = 1; y < bmp.height - 1; y += 3) {
      for (let x = 1; x < bmp.width - 1; x += 3) {
        const i = (y * bmp.width + x) * 4
        const l = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722
        const lx = d[i + 4] * 0.2126 + d[i + 5] * 0.7152 + d[i + 6] * 0.0722
        const ly =
          d[i + bmp.width * 4] * 0.2126 +
          d[i + bmp.width * 4 + 1] * 0.7152 +
          d[i + bmp.width * 4 + 2] * 0.0722
        grad += Math.abs(lx - l) + Math.abs(ly - l)
        n += 1
      }
    }

    rows.push({
      name,
      w: bmp.width,
      h: bmp.height,
      bytes: blob.size,
      opaqueBox: [minX, minY, maxX, maxY],
      transparentPct: Math.round((transparent / (bmp.width * bmp.height)) * 1000) / 10,
      sharpness: Math.round((grad / n) * 100) / 100,
    })
  }
  return rows
})

for (const r of report.rasters) {
  if (r.transparentPct > 1) {
    problems.push(
      `${r.name}: ${r.transparentPct}% transparent - export is not filling the canvas`,
    )
  }
  const [minX, minY, maxX, maxY] = r.opaqueBox
  if (minX > 1 || minY > 1 || maxX < r.w - 2 || maxY < r.h - 2) {
    problems.push(`${r.name}: content box ${r.opaqueBox.join(',')} does not cover ${r.w}x${r.h}`)
  }
}
const one = report.rasters.find((r) => r.name === '1x')
const two = report.rasters.find((r) => r.name === '2k')
if (one && two && two.sharpness <= one.sharpness * 1.2) {
  problems.push(
    `2K render is no sharper than 1x (${two.sharpness} vs ${one.sharpness}) - the size is being padded, not redrawn`,
  )
}

// ---------------------------------------------------- 2. real PNG header + dialog
report.canvases = {}
for (const ratioId of ['wc235', 'sq1080', 'story916', 'a4p', 'iab728x90', 'hero169']) {
  await page.evaluate((r) => window.__banner.applyRatio(r), ratioId)
  await page.waitForTimeout(320)
  await page.locator('#btn-export').click()
  await page.waitForTimeout(400)
  const dialog = await page.evaluate(() => {
    const d = document.getElementById('drawer')
    return {
      open: !d.hidden,
      rows: Array.from(d.querySelectorAll('[data-export]')).map((el) => {
        const [w, h] = (el.querySelector('.export-card__size')?.textContent ?? '')
          .split('×')
          .map((s) => parseInt(s.trim(), 10))
        return { id: el.dataset.export, w, h }
      }),
      hasCopy: Boolean(d.querySelector('[data-act="export-copy"]')),
    }
  })
  report.canvases[ratioId] = dialog.rows.map((r) => `${r.id}:${r.w}x${r.h}`)
  if (!dialog.open) problems.push(`${ratioId}: export dialog did not open`)
  if (dialog.rows.length < 2) problems.push(`${ratioId}: only ${dialog.rows.length} size option(s)`)
  const areas = dialog.rows.map((r) => r.w * r.h)
  if (new Set(areas).size !== areas.length) {
    problems.push(`${ratioId}: duplicate output sizes ${report.canvases[ratioId].join(' / ')}`)
  }
  for (let i = 1; i < areas.length; i += 1) {
    if (areas[i] < areas[i - 1]) {
      problems.push(`${ratioId}: sizes not ascending ${report.canvases[ratioId].join(' / ')}`)
      break
    }
  }
  if (!dialog.hasCopy) problems.push(`${ratioId}: dialog has no clipboard shortcut`)
  await page.locator('[data-act="close-drawer"]').click()
  await page.waitForTimeout(180)
}

// A real download, so the header is read from the bytes actually written.
await page.evaluate(() => window.__banner.applyRatio('wc235'))
await page.waitForTimeout(380)
await page.locator('#btn-export').click()
await page.waitForTimeout(400)
const dl = page.waitForEvent('download')
await page.locator('[data-export="2k"]').click()
const download = await dl
const buf = readFileSync(await download.path())
const pngW = buf.readUInt32BE(16)
const pngH = buf.readUInt32BE(20)
report.download = { name: download.suggestedFilename(), bytes: buf.length, w: pngW, h: pngH }
if (pngW !== 2000) problems.push(`downloaded PNG is ${pngW}x${pngH}, expected 2000 wide`)
if (!download.suggestedFilename().includes(`${pngW}x${pngH}`)) {
  problems.push(`file name ${download.suggestedFilename()} does not state ${pngW}x${pngH}`)
}

// ---------------------------------------------------- 3. clipboard uses 2x
report.clipboard = await page.evaluate(async () => {
  const B = window.__banner
  const frame = B.state()
  const preset = B.presets().find((p) => p.id === frame.ratioId)
  // The toast states the size the copy used; assert it is 2x, not the canvas size.
  const before = document.getElementById('toast')?.textContent?.trim() ?? null
  return { before, canvas: [preset.w, preset.h], expected: [preset.w * 2, preset.h * 2] }
})
// Trigger the real shortcut path and read the resulting toast.
await page.evaluate(() => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'C', ctrlKey: true, shiftKey: true }))
})
await page.waitForTimeout(1200)
report.clipboard.toast = await page.evaluate(
  () => document.getElementById('toast')?.textContent?.trim() ?? null,
)
const expectedCopy = `${report.clipboard.expected[0]} × ${report.clipboard.expected[1]}`
if (!report.clipboard.toast?.includes(expectedCopy)) {
  problems.push(
    `clipboard toast "${report.clipboard.toast}" does not state ${expectedCopy}`,
  )
}

await browser.close()

if (problems.length) {
  console.log('FAIL')
  for (const p of problems) console.log(`  - ${p}`)
  console.log('\nreport:', JSON.stringify(report, null, 2))
  process.exit(1)
}
console.log('PASS')
console.log(JSON.stringify(report, null, 2))
