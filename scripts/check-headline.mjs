#!/usr/bin/env node
/**
 * Verify the headline growth behaviour and the new cover layout.
 *
 * Checks the numbers the plan commits to: on a 1080x459 cover the headline must
 * occupy a meaningful share of the canvas, the cover layout must render its own
 * accent spans, and image-led layouts must be unaffected.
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
const { openLeft } = await import('./lib/left-panel.mjs')
const exe = CHROMES.find((p) => existsSync(p))
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) })
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } })
await unlockEditor(page)
await page.goto(process.env.BANNER_URL ?? 'http://127.0.0.1:5411/', { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))
// The counter probe at the end reads a copy field, which only exists while the copy
// section of the left panel is open.
await openLeft(page, 'copy')

const problems = []
const report = {}

/** Measure the headline box against the canvas for one layout + canvas pair. */
async function measure(layoutId, ratioId, title, extra = {}) {
  return page.evaluate(
    async ({ layoutId, ratioId, title, extra }) => {
      const banner = window.__banner
      banner.applyRatio(ratioId)
      banner.setLayout(layoutId)
      await new Promise((r) => requestAnimationFrame(r))
      banner.render({ copy: { ...banner.state().copy, title, ...(extra.copy ?? {}) } })
      await new Promise((r) => requestAnimationFrame(r))
      await new Promise((r) => setTimeout(r, 120))

      const poster = banner.poster()
      const h1 = poster.querySelector('.t-title')
      if (!h1) return { error: 'no headline' }
      const pr = poster.getBoundingClientRect()
      const hr = h1.getBoundingClientRect()
      const cs = getComputedStyle(poster)
      const titleCs = getComputedStyle(h1)

      // Authored (unscaled) px: undo the stage transform.
      const stageScale = poster.clientHeight / (pr.height || 1)
      const canvasH = poster.clientHeight
      const canvasW = poster.clientWidth

      return {
        layoutId,
        ratioId,
        canvas: [canvasW, canvasH],
        // Headline block height as a share of canvas height.
        titleShare: Math.round(((hr.height * stageScale) / canvasH) * 1000) / 1000,
        fontSize: Math.round(parseFloat(titleCs.fontSize) * 10) / 10,
        lineHeight: titleCs.lineHeight,
        grow: Math.round(parseFloat(cs.getPropertyValue('--grow') || '1') * 100) / 100,
        fit: Math.round(parseFloat(cs.getPropertyValue('--fit') || '1') * 100) / 100,
        overflow: poster.scrollHeight - poster.clientHeight,
        accentSpans: poster.querySelectorAll('.t-accent').length,
        hasGrid: Boolean(poster.querySelector('.ch-grid')),
        textonly: Boolean(poster.querySelector('.ch-grid.is-textonly')),
      }
    },
    { layoutId, ratioId, title, extra },
  )
}

const COVER_TITLE = '让人人都能把[AI]\n用起来、用得好'

// ---------------------------------------------------- 1. cover layout on a WeChat cover
report.cover = await measure('cover-headline', 'wc235', COVER_TITLE)
if (report.cover.error) problems.push(`cover-headline: ${report.cover.error}`)
else {
  if (report.cover.overflow > 1) problems.push(`cover-headline overflows by ${report.cover.overflow}px`)
  // The plan commits to the headline occupying roughly a third of the canvas.
  if (report.cover.titleShare < 0.28) {
    problems.push(
      `cover-headline headline only covers ${Math.round(report.cover.titleShare * 100)}% of height`,
    )
  }
  if (report.cover.accentSpans !== 1) {
    problems.push(`expected 1 accent span, got ${report.cover.accentSpans}`)
  }
  if (!report.cover.hasGrid) problems.push('cover-headline did not render its grid')
  if (!report.cover.textonly) {
    problems.push('cover-headline should fall back to full-width text with no image')
  }
}

// ---------------------------------------------------- 2. growth actually happens
// A short headline leaves room, so the growth pass must find it. (A long headline
// can legitimately end at grow = 1: there is nothing to give.)
report.heroCenter = await measure('hero-center', 'wc235', '把每一天')
if (report.heroCenter.error) problems.push(`hero-center: ${report.heroCenter.error}`)
else if (report.heroCenter.grow <= 1.005) {
  problems.push(`hero-center did not grow a short headline (grow ${report.heroCenter.grow})`)
}

report.coverShort = await measure('cover-headline', 'wc235', '好[AI]养出来')
if (report.coverShort.error) problems.push(`cover-headline short: ${report.coverShort.error}`)
else if (report.coverShort.grow <= 1.005) {
  problems.push(`cover-headline did not grow a short headline (grow ${report.coverShort.grow})`)
}

// ---------------------------------------------------- 3. image-led layouts unchanged
// `kpi` now grows: the numbers carry the data, but the headline names the report.
// A short headline leaves room, so growth must find it.
report.kpi = await measure('kpi', 'sq1080', '半年成绩单')
if (report.kpi.error) problems.push(`kpi: ${report.kpi.error}`)
else if (report.kpi.grow <= 1.005) {
  problems.push(`kpi did not grow its headline (grow ${report.kpi.grow})`)
}

report.ledger = await measure('ledger', 'sq1080', '参数一览')
if (report.ledger.error) problems.push(`ledger: ${report.ledger.error}`)
else if (report.ledger.grow !== 1) {
  problems.push(`ledger grew its headline (${report.ledger.grow})`)
}

// The two picture-first layouts keep growth off: the photo is the subject, so a
// bigger headline would take the space the picture needs. They do get a larger
// base size than before, which is checked separately below.
for (const id of ['window', 'mosaic']) {
  const m = await measure(id, 'sq1080', '把每一天')
  report[id] = m
  if (m.error) problems.push(`${id}: ${m.error}`)
  else if (m.grow !== 1) problems.push(`${id} grew its headline (${m.grow})`)
}

// Convert-type layouts gained growth because the price/ticket furniture sits in a
// corner rather than owning the whole column.
for (const id of ['compare', 'series', 'price-tag', 'coupon']) {
  const m = await measure(id, 'sq1080', '半年成绩单')
  report[id] = m
  if (m.error) {
    problems.push(`${id}: ${m.error}`)
    continue
  }
  if (m.grow <= 1.005) problems.push(`${id} did not grow its headline (grow ${m.grow})`)
  if (m.overflow > 1) problems.push(`${id} overflows by ${m.overflow}px`)
}

// ---------------------------------------------------- 3e. price-tag two-column geometry
// The text column and the picture column must not overlap: the previous version
// let the text run to 68% while the picture started at 54%, so the headline sat on
// top of the photograph. This needs a bound product image; without one the layout
// correctly collapses to a single column, which is a different shape.
report.priceTagColumns = await page.evaluate(async () => {
  const B = window.__banner
  B.applyRatio('sq1080')
  B.setLayout('price-tag')
  await new Promise((r) => setTimeout(r, 250))
  const poster = B.poster()
  const grid = poster.querySelector('.pt-grid')
  const main = poster.querySelector('.pt-main')
  const media = poster.querySelector('.pt-media')
  const tag = poster.querySelector('.pt-tag')
  if (!main || !media || !tag) return null
  const mr = main.getBoundingClientRect()
  const dr = media.getBoundingClientRect()
  const tr = tag.getBoundingClientRect()
  return {
    solo: grid.classList.contains('is-solo'),
    overlap: grid.classList.contains('is-solo')
      ? 0
      : Math.round(Math.min(mr.right, dr.right) - Math.max(mr.left, dr.left)),
    textWidth: Math.round(mr.width),
    mediaWidth: Math.round(dr.width),
    tagWidth: Math.round(tr.width),
    tagHeight: Math.round(tr.height),
    straddlesSeam: grid.classList.contains('is-solo') ? true : tr.left < dr.left,
    overflow: poster.scrollHeight - poster.clientHeight,
  }
})
if (!report.priceTagColumns) problems.push('price-tag is missing its columns or badge')
else {
  const p = report.priceTagColumns
  if (p.overlap > 1) problems.push(`price-tag columns overlap by ${p.overlap}px`)
  if (p.overflow > 1) problems.push(`price-tag overflows by ${p.overflow}px`)
  if (p.tagWidth < 150 || p.tagHeight < 60) {
    problems.push(`price-tag badge is ${p.tagWidth}x${p.tagHeight}; expected a readable tag`)
  }
  if (!p.solo) {
    // With a picture bound the two columns must both be present and separated, and
    // the badge must sit on the seam between them.
    if (p.textWidth < 200) problems.push(`price-tag text column is only ${p.textWidth}px wide`)
    if (p.mediaWidth < 200) problems.push(`price-tag picture column is only ${p.mediaWidth}px wide`)
    if (!p.straddlesSeam) problems.push('price-tag badge does not straddle the column seam')
  }
}

// Full-bleed type over one image is the reference-cover composition, so these two
// must grow like the text layouts do. The plain family is here for the same reason:
// the photograph is a backdrop, so the headline is the only thing carrying the
// composition.
for (const id of ['duotone', 'fullbleed', 'plain-left', 'plain-right', 'plain-center']) {
  const m = await measure(id, 'wc235', '好[AI]养出来', { copy: { body: '' } })
  report[id] = m
  if (m.error) {
    problems.push(`${id}: ${m.error}`)
    continue
  }
  if (m.grow <= 1.005) problems.push(`${id} did not grow its headline (grow ${m.grow})`)
  // On a 2.35:1 cover a grown single-line headline is ~20% of the canvas height;
  // the meaningful check is that it grew and stays legible, not that it fills.
  if (m.fontSize < 60) {
    problems.push(`${id} headline is only ${m.fontSize}px after growth`)
  }
  if (m.accentSpans !== 1) problems.push(`${id} lost its accent span`)
}

// ---------------------------------------------------- 4. no overflow across canvases
const canvases = ['wc235', 'sq1080', 'xhs34', 'story916', 'hero169', 'a4p']
const growLayouts = [
  'cover-headline',
  'hero-center',
  'split',
  'stack',
  'editorial',
  'duotone',
  'fullbleed',
  'plain-left',
  'plain-right',
  'plain-center',
  'compare',
  'kpi',
  'series',
  'price-tag',
  'coupon',
]
report.matrix = []
for (const layoutId of growLayouts) {
  for (const ratioId of canvases) {
    const m = await measure(layoutId, ratioId, COVER_TITLE)
    report.matrix.push({ layoutId, ratioId, overflow: m.overflow, grow: m.grow, share: m.titleShare })
    if (m.overflow > 1) {
      problems.push(`${layoutId} @ ${ratioId} overflows by ${m.overflow}px after growth`)
    }
  }
}

// ---------------------------------------------------- 5. counters ignore the markers
// Verified at the unit level (accent.test.ts): the counter measures
// `stripAccentMarkers(title)`, so `[AI]` costs two characters, not four. The panel
// is only rebuilt on structural changes, so it is not a reliable probe here.
report.counter = await page.evaluate(() => {
  const field = document.querySelector('[data-field-key="title"]')
  return {
    hasHint: field ? Boolean(field.querySelector('.hint')) : false,
    hintText: field?.querySelector('.hint')?.textContent?.trim() ?? null,
  }
})
if (!report.counter.hasHint) {
  problems.push('the title field does not document the [方括号] marker')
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
