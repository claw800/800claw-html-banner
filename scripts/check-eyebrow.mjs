#!/usr/bin/env node
/**
 * Verify the editorial eyebrow survives the export.
 *
 * The reported bug: the eyebrow looked right in the preview and wrapped in the copied
 * image. Measured cause: the label box was exactly as wide as its ink (59.5px in a
 * 59.5px box), leaving zero headroom. With no slack the line break is decided by
 * sub-pixel font metrics, and the two paths disagree - the preview measures the live
 * DOM, the export rasterises a clone through an SVG foreignObject and measures again.
 *
 * Two properties are checked, because fixing one at the cost of the other is the easy
 * mistake here:
 *
 *  1. Headroom. A normal eyebrow must have clear space in its box, so the break is not
 *     decided by a fraction of a pixel.
 *  2. No overflow. A genuinely over-long eyebrow must wrap or be clipped inside the
 *     canvas. A nowrap rule would satisfy (1) by pushing the text off the edge, which
 *     is worse than the original bug.
 */
import path from 'node:path'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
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
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))

const problems = []
const report = {}
mkdirSync(path.join(ROOT, '.fit-shots'), { recursive: true })

// A logo must be bound: the eyebrow shares its row with the logo through
// space-between, and that is the arrangement that produced zero headroom.
const logoPath = path.join(ROOT, '.fit-shots', 'brand-logo.png')
if (!existsSync(logoPath)) {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 640
    c.height = 180
    const g = c.getContext('2d')
    g.fillStyle = '#C74600'
    g.fillRect(0, 0, 640, 180)
    g.fillStyle = '#FFFFFF'
    g.font = 'bold 90px sans-serif'
    g.fillText('BRAND', 40, 125)
    return c.toDataURL('image/png')
  })
  writeFileSync(logoPath, Buffer.from(dataUrl.split(',')[1], 'base64'))
}

const chooser = page.waitForEvent('filechooser')
await page.locator('.stage__toolbar [data-act="upload-image"]').click()
await (await chooser).setFiles(logoPath)
await page.waitForTimeout(1800)
const assetId = await page.evaluate(() => window.__banner.assets()[0]?.id ?? null)
if (!assetId) problems.push('could not bind a logo to reproduce the two-child masthead')

/**
 * Measure the eyebrow in the preview and read the exported raster back.
 *
 * The raster check crops exactly the label's band rather than a fixed region: an
 * earlier version scrolled a 120px window and counted the full-width hairline below
 * the masthead as a second line of text, which reported a wrap that was not there.
 */
async function probe(eyebrow, ratioId, layout = 'editorial', selector = '.ed-mast .t-label') {
  return page.evaluate(
    async ({ eyebrow, ratioId, assetId, layout, selector }) => {
      const B = window.__banner
      B.applyRatio(ratioId)
      B.setLayout(layout)
      B.render({
        assets: { ...B.state().assets, logo: assetId },
        copy: { ...B.state().copy, eyebrow },
      })
      await new Promise((r) => setTimeout(r, 700))

      const poster = B.poster()
      const scale = poster.clientHeight / poster.getBoundingClientRect().height
      const label = poster.querySelector(selector)
      if (!label) return { error: 'no eyebrow label' }
      const pRect = poster.getBoundingClientRect()

      const range = document.createRange()
      range.selectNodeContents(label)
      const rects = Array.from(range.getClientRects()).filter((r) => r.height > 0)
      const inkW = rects.length
        ? (Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left))) * scale
        : 0
      const boxW = label.getBoundingClientRect().width * scale
      const previewLines = [...new Set(rects.map((r) => Math.round(r.top)))].length
      const lr = label.getBoundingClientRect()

      // Export and inspect only the label's own band.
      const preset = B.presets().find((p) => p.id === B.state().ratioId)
      const blob = await B.exportSpec(preset.w, preset.h)
      const bitmap = await createImageBitmap(blob)
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const g = canvas.getContext('2d')
      g.drawImage(bitmap, 0, 0)

      const cropX = Math.max(0, Math.floor((lr.left - pRect.left) * scale) - 2)
      const cropY = Math.max(0, Math.floor((lr.top - pRect.top) * scale) - 1)
      const cropW = Math.min(Math.ceil(lr.width * scale) + 4, bitmap.width - cropX)
      const cropH = Math.min(Math.ceil(lr.height * scale) + 2, bitmap.height - cropY)

      let exportLines = 0
      let exportInk = 0
      if (cropW > 1 && cropH > 1) {
        const d = g.getImageData(cropX, cropY, cropW, cropH).data
        const bg = [d[0], d[1], d[2]]
        const rows = []
        let minX = 1e9
        let maxX = -1
        for (let y = 0; y < cropH; y += 1) {
          let count = 0
          for (let x = 0; x < cropW; x += 1) {
            const i = (y * cropW + x) * 4
            const diff =
              Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2])
            if (diff > 55) {
              count += 1
              if (x < minX) minX = x
              if (x > maxX) maxX = x
            }
          }
          rows.push(count)
        }
        const bands = []
        let start = -1
        for (let y = 0; y < rows.length; y += 1) {
          if (rows[y] > 0) {
            if (start < 0) start = y
          } else if (start >= 0) {
            bands.push([start, y - 1])
            start = -1
          }
        }
        if (start >= 0) bands.push([start, rows.length - 1])
        exportLines = bands.length
        exportInk = maxX >= 0 ? maxX - minX + 1 : 0
      }

      return {
        chars: eyebrow.length,
        headroom: Math.round((boxW - inkW) * 10) / 10,
        boxW: Math.round(boxW),
        inkW: Math.round(inkW),
        previewLines,
        exportLines,
        exportInk,
        pastCanvas: Math.round((lr.right - pRect.left) * scale) > poster.clientWidth + 1,
        posterOverX: poster.scrollWidth - poster.clientWidth,
      }
    },
    { eyebrow, ratioId, assetId, layout, selector },
  )
}

// ---------------------------------------------------- a normal eyebrow
report.normal = {}
for (const ratioId of ['wc235', 'sq1080', 'hero169']) {
  const r = await probe('养虾匠 AI+', ratioId)
  report.normal[ratioId] = r
  if (r.error) {
    problems.push(`${ratioId}: ${r.error}`)
    continue
  }
  if (r.previewLines !== 1) problems.push(`${ratioId}: preview shows ${r.previewLines} lines`)
  if (r.exportLines !== 1) problems.push(`${ratioId}: export shows ${r.exportLines} lines`)
  // The whole point: slack in the box, so sub-pixel drift cannot decide the break.
  if (r.headroom < 40) {
    problems.push(`${ratioId}: only ${r.headroom}px of headroom - the break is still on a knife edge`)
  }
}

// ---------------------------------------------------- an over-long eyebrow
// Must wrap inside the canvas rather than run off it. This is the guard against a
// "fix" that holds one line by refusing to wrap.
report.long = await probe('养虾匠 AI+ 智能体托管宝官方旗舰店 2026 春季新品发布暨合作伙伴大会', 'wc235')
if (!report.long.error) {
  if (report.long.pastCanvas) problems.push('a long eyebrow runs past the canvas edge')
  if (report.long.posterOverX > 1) {
    problems.push(`a long eyebrow overflows horizontally by ${report.long.posterOverX}px`)
  }
}

// ---------------------------------------------------- stack, the same wrap on a different row
// "上下分带" puts the eyebrow in .st-rail. It used to be ink-tight, so copying the
// image wrapped the last glyph ("AI智能体托管宝" → "宝" on its own line) while the
// preview stayed on one line.
report.stack = {}
for (const ratioId of ['sq1080', 'wc235']) {
  const r = await probe('AI智能体托管宝', ratioId, 'stack', '.st-rail .t-eyebrow')
  report.stack[ratioId] = r
  if (r.error) {
    problems.push(`stack ${ratioId}: ${r.error}`)
    continue
  }
  if (r.previewLines !== 1) problems.push(`stack ${ratioId}: preview shows ${r.previewLines} lines`)
  if (r.exportLines !== 1) problems.push(`stack ${ratioId}: export shows ${r.exportLines} lines`)
  if (r.headroom < 40) {
    problems.push(`stack ${ratioId}: only ${r.headroom}px of headroom - the break is still on a knife edge`)
  }
}

report.stackLong = await probe(
  '养虾匠 AI+ 智能体托管宝官方旗舰店 2026 春季新品发布暨合作伙伴大会',
  'sq1080',
  'stack',
  '.st-rail .t-eyebrow',
)
if (!report.stackLong.error) {
  if (report.stackLong.pastCanvas) problems.push('a long stack eyebrow runs past the canvas edge')
  if (report.stackLong.posterOverX > 1) {
    problems.push(`a long stack eyebrow overflows horizontally by ${report.stackLong.posterOverX}px`)
  }
}

// ---------------------------------------------------- the data-row labels are untouched
// The same label class marks data rows in other layouts; growing it globally would
// stretch those across the column, so the change is scoped to the masthead.
report.dataRows = await page.evaluate(async () => {
  const B = window.__banner
  B.applyRatio('sq1080')
  B.setLayout('stack')
  B.render({
    copy: {
      ...B.state().copy,
      data: [
        { value: '48', label: '交付项目数量' },
        { value: '99', label: '按时交付率' },
      ],
    },
  })
  await new Promise((r) => setTimeout(r, 400))
  const poster = B.poster()
  const labels = Array.from(poster.querySelectorAll('.data-row .t-label'))
  return labels.map((el) => {
    const r = el.getBoundingClientRect()
    const p = el.parentElement.getBoundingClientRect()
    return { text: el.textContent.trim(), w: Math.round(r.width), parentW: Math.round(p.width) }
  })
})
for (const row of report.dataRows) {
  if (row.parentW > 0 && row.w >= row.parentW - 2) {
    problems.push(`data label "${row.text}" fills its row (${row.w}/${row.parentW})`)
  }
}

await page.screenshot({ path: path.join(ROOT, '.fit-shots', 'eyebrow-fixed.png') })
await browser.close()

if (problems.length) {
  console.log('FAIL')
  for (const p of problems) console.log(`  - ${p}`)
  console.log('\nreport:', JSON.stringify(report, null, 2))
  process.exit(1)
}
console.log('PASS')
console.log(JSON.stringify(report, null, 2))
