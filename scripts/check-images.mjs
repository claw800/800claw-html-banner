#!/usr/bin/env node
/**
 * Regression check for the image workflow and layout gating.
 *
 * Covers the two reported dead ends:
 *  1. Images could be uploaded but never reached the canvas.
 *  2. Layouts needing an image were disabled, so they could not be chosen at all.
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

// Build a genuinely valid PNG in the browser and save it to disk. Hand-written
// base64 fixtures are a common source of "upload silently failed" red herrings.
mkdirSync(path.join(ROOT, '.fit-shots'), { recursive: true })
const pngPath = path.join(ROOT, '.fit-shots', 'regression-image.png')
const dataUrl = await page.evaluate(() => {
  const c = document.createElement('canvas')
  c.width = 180
  c.height = 180
  const g = c.getContext('2d')
  const grad = g.createLinearGradient(0, 0, 180, 180)
  grad.addColorStop(0, '#FF6A00')
  grad.addColorStop(1, '#1E5AC4')
  g.fillStyle = grad
  g.fillRect(0, 0, 180, 180)
  g.fillStyle = '#ffffff'
  g.font = '600 22px sans-serif'
  g.fillText('TEST', 52, 100)
  return c.toDataURL('image/png')
})
writeFileSync(pngPath, Buffer.from(dataUrl.split(',')[1], 'base64'))
report.fixtureBytes = (await import('node:fs')).statSync(pngPath).size
if (report.fixtureBytes < 500) problems.push(`test PNG is only ${report.fixtureBytes} bytes`)

// ---------------------------------------------------- 1. layouts are not gated on images
report.gating = await page.evaluate(() => {
  const buttons = Array.from(document.querySelectorAll('[data-layout]'))
  return {
    total: buttons.length,
    disabled: buttons.filter((b) => b.getAttribute('aria-disabled') === 'true').length,
    imageLayouts: buttons
      .filter((b) => ['split', 'fullbleed', 'window', 'mosaic', 'duotone'].includes(b.dataset.layout))
      .map((b) => ({
        id: b.dataset.layout,
        disabled: b.getAttribute('aria-disabled') === 'true',
        hint: b.querySelector('.opt__need')?.textContent?.trim() ?? null,
      })),
  }
})

for (const l of report.gating.imageLayouts) {
  if (l.disabled) problems.push(`${l.id} is disabled when it needs an image`)
}
if (!report.gating.imageLayouts.some((l) => l.hint)) {
  problems.push('no layout shows a "还缺图片" hint')
}

// ---------------------------------------------------- 2. select an image layout with no images
await page.evaluate(() => window.__banner.setLayout('split'))
await page.waitForTimeout(300)
report.selected = await page.evaluate(() => window.__banner.state().layoutId)
if (report.selected !== 'split') problems.push(`could not select split (${report.selected})`)

// ---------------------------------------------------- 3. empty well is clickable
report.wellBefore = await page.evaluate(() => {
  const slot = window.__banner.poster().querySelector('[data-slot="hero"]')
  if (!slot) return null
  const r = slot.getBoundingClientRect()
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
  return {
    empty: slot.classList.contains('img-slot--empty'),
    topmostOwnsSlot: top ? top.closest('[data-slot]') === slot : false,
  }
})
if (!report.wellBefore) problems.push('split layout has no hero well')
else {
  if (!report.wellBefore.empty) problems.push('hero well is not in the empty state')
  if (!report.wellBefore.topmostOwnsSlot) problems.push('the hero well is covered and unclickable')
}

// ---------------------------------------------------- 4. every background layout has a clickable empty well
// `fullbleed` and `duotone` paint the picture as a full-canvas layer behind a
// scrim, and the text body covers the whole canvas. Before the empty-state rules,
// the placeholder was hidden under the scrim and the text layer swallowed the
// click, so the single image these layouts need could never be chosen.
report.backgroundWells = {}
for (const id of ['fullbleed', 'duotone']) {
  await page.evaluate((layout) => window.__banner.setLayout(layout), id)
  await page.waitForTimeout(400)
  report.backgroundWells[id] = await page.evaluate(() => {
    const poster = window.__banner.poster()
    const slot = poster.querySelector('[data-slot="hero"]')
    if (!slot) return { found: false }
    const r = slot.getBoundingClientRect()
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return {
      found: true,
      rootEmpty: poster.classList.contains('is-empty'),
      empty: slot.classList.contains('img-slot--empty'),
      box: [Math.round(r.width), Math.round(r.height)],
      topmostOwnsSlot: top ? top.closest('[data-slot]') === slot : false,
    }
  })
}
for (const [id, w] of Object.entries(report.backgroundWells)) {
  if (!w.found) {
    problems.push(`${id} has no hero well`)
    continue
  }
  if (!w.rootEmpty) problems.push(`${id} does not put is-empty on the poster root`)
  if (!w.empty) problems.push(`${id} hero well is not in the empty state`)
  if (w.box[0] < 100 || w.box[1] < 60) {
    problems.push(`${id} empty well collapsed to ${w.box.join('x')}`)
  }
  if (!w.topmostOwnsSlot) problems.push(`${id} empty well is covered and unclickable`)
}

// Choosing an image from the picker must fill the canvas again and restore the
// scrim, which the empty state switches off.
await page.evaluate(() => window.__banner.setLayout('duotone'))
await page.waitForTimeout(300)

// ---------------------------------------------------- 5. upload via toolbar
const chooser = page.waitForEvent('filechooser')
await page.locator('.stage__toolbar [data-act="upload-image"]').click()
const fc = await chooser
await fc.setFiles(pngPath)
await page.waitForTimeout(2000)

report.uploaded = await page.evaluate(() => ({
  // The tray only exists while the assets section is open, so the count comes from
  // the ingested brand kit rather than from DOM nodes.
  tray: window.__banner.assets().length,
  toast: document.getElementById('toast')?.textContent?.trim() ?? null,
  assetsInDb: null,
}))
if (report.uploaded.tray < 1) {
  problems.push(`uploaded image did not reach the tray (toast: ${report.uploaded.toast})`)
}

// ---------------------------------------------------- 6. click well -> picker -> choose
await page.evaluate(() => {
  window.__banner.poster().querySelector('[data-slot="hero"]')?.click()
})
await page.waitForTimeout(500)

report.picker = await page.evaluate(() => {
  const drawer = document.getElementById('drawer')
  return {
    open: !drawer.hidden,
    items: drawer.querySelectorAll('[data-pick]').length,
    hasUpload: Boolean(drawer.querySelector('[data-act="upload-here"]')),
  }
})
if (!report.picker.open) problems.push('clicking an empty well did not open the picker')
if (report.picker.items < 1) problems.push('picker lists no assets')

if (report.picker.open && report.picker.items > 0) {
  await page.locator('[data-pick]').first().click()
  await page.waitForTimeout(800)
}

report.bound = await page.evaluate(() => {
  const poster = window.__banner.poster()
  const slot = poster.querySelector('[data-slot="hero"]')
  const img = slot?.querySelector('img')
  const styles = img ? getComputedStyle(img) : null
  const r = img?.getBoundingClientRect()
  return {
    assets: window.__banner.state().assets,
    hasImg: Boolean(img),
    imgVisible: styles ? styles.display !== 'none' && styles.visibility !== 'hidden' : false,
    imgBox: r ? [Math.round(r.width), Math.round(r.height)] : null,
    natural: img ? [img.naturalWidth, img.naturalHeight] : null,
    drawerClosed: document.getElementById('drawer').hidden,
  }
})
if (!report.bound.hasImg) problems.push('the image never appeared in the canvas well')
if (report.bound.imgVisible === false) problems.push('the bound image is hidden')
if (report.bound.imgBox && (report.bound.imgBox[0] < 4 || report.bound.imgBox[1] < 4)) {
  problems.push(`the bound image has no visible box ${report.bound.imgBox.join('x')}`)
}
if (!report.bound.drawerClosed) problems.push('picker stayed open after choosing')

// The empty state must lift: a bound background photo brings the scrim back, and
// the poster stops advertising itself as empty.
report.afterBind = await page.evaluate(() => {
  const poster = window.__banner.poster()
  const scrim = poster.querySelector('.dt-veil')
  return {
    rootEmpty: poster.classList.contains('is-empty'),
    slotEmpty: poster.querySelector('[data-slot="hero"]')?.classList.contains('img-slot--empty'),
    veilVisible: scrim ? getComputedStyle(scrim).display !== 'none' : false,
  }
})
if (report.afterBind.rootEmpty) problems.push('is-empty stayed on the root after binding an image')
if (report.afterBind.slotEmpty) problems.push('hero well stayed empty after binding')
if (!report.afterBind.veilVisible) problems.push('the duotone veil did not come back after binding')

// ---------------------------------------------------- 6b. the toolbar can swap a bound picture
// A background layout paints type over the whole canvas, so the empty-well
// affordance disappears the moment a picture is bound. Without a persistent
// control the picture could never be changed again. Every picture slot therefore
// gets its own toolbar button, bound or not.
report.toolbarSlots = await page.evaluate(() => {
  const bar = document.querySelector('.stage__toolbar')
  const btn = bar?.querySelector('[data-slot-pick="hero"]')
  return {
    count: bar ? bar.querySelectorAll('[data-slot-pick]').length : 0,
    label: btn?.textContent?.trim() ?? null,
    markedSet: btn ? btn.classList.contains('stage__slot--set') : false,
  }
})
if (!report.toolbarSlots.count) problems.push('toolbar offers no button for the picture slot')
if (!report.toolbarSlots.markedSet) {
  problems.push('the bound slot button does not show its bound state')
}

// Reopening through the toolbar must offer the switch, with the current pick marked.
await page.locator('.stage__toolbar [data-slot-pick="hero"]').click()
await page.waitForTimeout(400)
report.switchBack = await page.evaluate(() => {
  const drawer = document.getElementById('drawer')
  const items = Array.from(drawer.querySelectorAll('[data-pick]'))
  return {
    open: !drawer.hidden,
    items: items.length,
    marked: items.filter((i) => i.classList.contains('picker__item--on')).length,
    hasClear: Boolean(drawer.querySelector('[data-act="clear-slot"]')),
  }
})
if (!report.switchBack.open) problems.push('the toolbar button could not reopen the picker')
if (report.switchBack.marked !== 1) {
  problems.push(`the current picture is not marked in the picker (${report.switchBack.marked})`)
}
if (!report.switchBack.hasClear) problems.push('a bound slot offers no way to clear it')
await page.evaluate(() => document.querySelector('[data-act="close-drawer"]')?.click())
await page.waitForTimeout(200)

// A multi-picture layout must expose every slot, and must not offer a logo button.
await page.evaluate(() => window.__banner.setLayout('mosaic'))
await page.waitForTimeout(400)
report.mosaicSlots = await page.evaluate(() =>
  Array.from(document.querySelectorAll('.stage__toolbar [data-slot-pick]')).map(
    (b) => b.dataset.slotPick,
  ),
)
for (const slot of ['a', 'b', 'c', 'd']) {
  if (!report.mosaicSlots.includes(slot)) problems.push(`mosaic has no toolbar button for ${slot}`)
}
if (report.mosaicSlots.includes('logo')) problems.push('the logo slot should not get a toolbar button')

// The toolbar grows to two rows on multi-slot layouts; it must not sit on the canvas.
report.toolbarClearance = await page.evaluate(() => {
  const bar = document.querySelector('.stage__toolbar')
  const br = bar.getBoundingClientRect()
  const pr = window.__banner.poster().getBoundingClientRect()
  return { barBottom: Math.round(br.bottom), canvasTop: Math.round(pr.top) }
})
if (report.toolbarClearance.barBottom > report.toolbarClearance.canvasTop) {
  problems.push(
    `toolbar overlaps the canvas by ${
      report.toolbarClearance.barBottom - report.toolbarClearance.canvasTop
    }px`,
  )
}

// Restore the layout the later checks assume.
await page.evaluate(() => window.__banner.setLayout('duotone'))
await page.waitForTimeout(300)

// ---------------------------------------------------- 7. toolbar requirement clears
report.toolbarAfter = await page.evaluate(() => {
  const bar = document.querySelector('.stage__toolbar')
  return { need: bar?.querySelector('.stage__need')?.textContent?.trim() ?? null }
})
if (report.toolbarAfter.need) {
  problems.push(`toolbar still reports a missing image: ${report.toolbarAfter.need}`)
}

// ---------------------------------------------------- 8. showSlots reveals wells on text layouts
await page.evaluate(() => window.__banner.setLayout('hero-center'))
await page.waitForTimeout(400)
report.heroCenterOff = await page.evaluate(
  () => window.__banner.poster().querySelectorAll('[data-slot]').length,
)
await page.evaluate(() => window.__banner.render({ showSlots: true }))
await page.waitForTimeout(500)
report.heroCenterOn = await page.evaluate(
  () => window.__banner.poster().querySelectorAll('[data-slot]').length,
)
report.textLayoutHasWell = await page.evaluate(() =>
  Boolean(window.__banner.poster().querySelector('[data-slot="hero"]')),
)
if (!report.textLayoutHasWell) problems.push('hero-center offers no image well with slots shown')
if (report.heroCenterOn <= report.heroCenterOff) {
  problems.push(
    `showSlots revealed nothing on hero-center (${report.heroCenterOff} -> ${report.heroCenterOn})`,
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
