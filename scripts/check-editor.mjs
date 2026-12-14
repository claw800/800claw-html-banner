#!/usr/bin/env node
/**
 * Regression check for the "input blurs after one character" bug.
 *
 * The panels used to be rebuilt from the store subscription on every change, so
 * replacing innerHTML destroyed the focused input and reset the scroll. This
 * drives real typing and asserts that focus, caret, value and scroll all survive.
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
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
await unlockEditor(page)
await page.goto(process.env.BANNER_URL ?? 'http://127.0.0.1:5411/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))
// The panel folds by default; the copy fields only exist once its section is open.
await openLeft(page, 'copy')

const problems = []
const report = {}

// ---------------------------------------------------------------- 1. typing keeps focus
const title = page.locator('[data-copy="title"]')
await title.click()
await title.press('End')
await page.keyboard.type('ABC', { delay: 40 })

const afterType = await page.evaluate(() => {
  const el = document.querySelector('[data-copy="title"]')
  return {
    focused: document.activeElement === el,
    value: el.value,
    caret: el.selectionStart,
  }
})
report.typing = afterType
if (!afterType.focused) problems.push('title input lost focus after typing')
if (!afterType.value.includes('ABC')) problems.push(`typing did not reach the field (${afterType.value})`)
if (afterType.caret === null || afterType.caret === undefined) problems.push('caret position was lost')

// ---------------------------------------------------------------- 2. counter updates live
const counter = await page.evaluate(() => {
  const el = document.querySelector('[data-field-key="title"] [data-counter-key="title"]')
  return el ? el.textContent : null
})
report.counter = counter
if (!counter || !/^\d+\/\d+$/.test(counter)) problems.push(`counter did not render (${counter})`)

// ---------------------------------------------------------------- 3. poster reflects the edit
const posterHasText = await page.evaluate(() => {
  const poster = window.__banner.poster()
  return poster.textContent.includes('ABC')
})
if (!posterHasText) problems.push('poster did not update with the typed text')

// ---------------------------------------------------------------- 4. scroll survives typing
const scrolled = await page.evaluate(async () => {
  const panel = document.getElementById('panel-left')
  panel.scrollTop = panel.scrollHeight
  await new Promise((r) => requestAnimationFrame(r))
  const footer = document.querySelector('[data-copy="footer"]')
  footer.scrollIntoView({ block: 'center' })
  const before = panel.scrollTop
  footer.focus()
  return { before, focusedIsFooter: document.activeElement === footer }
})

await page.keyboard.type('XYZ', { delay: 40 })

const afterScroll = await page.evaluate(() => {
  const panel = document.getElementById('panel-left')
  const footer = document.querySelector('[data-copy="footer"]')
  return {
    scrollTop: Math.round(panel.scrollTop),
    focusedIsFooter: document.activeElement === footer,
    footerValue: footer.value,
  }
})
report.scroll = { ...scrolled, ...afterScroll }
if (!afterScroll.focusedIsFooter) problems.push('footer input lost focus after typing')
if (!afterScroll.footerValue.includes('XYZ')) problems.push('typing did not reach the footer field')
if (Math.abs(afterScroll.scrollTop - scrolled.before) > 40) {
  problems.push(`panel scroll jumped from ${scrolled.before} to ${afterScroll.scrollTop}`)
}

// ---------------------------------------------------------------- 5. layout switch still rebuilds
await page.locator('[data-layout="stack"]').click()
const limitsAfterLayout = await page.evaluate(() => {
  const el = document.querySelector('[data-field-key="title"] [data-counter-key="title"]')
  return el ? el.textContent : null
})
report.layoutSwitch = limitsAfterLayout
if (!limitsAfterLayout) problems.push('left panel lost its fields after switching layout')

// ---------------------------------------------------------------- 6. canvas rounded corners
const radius = await page.locator('.stage__scaler').evaluate((el) => getComputedStyle(el).borderRadius)
report.canvasRadius = radius
if (radius === '2px' || radius === '0px') problems.push(`canvas still has a sharp/near-square radius: ${radius}`)

// ---------------------------------------------------------------- 7. default canvas
const defaultRatio = await page.evaluate(() => window.__banner.state().ratioId)
report.defaultRatio = defaultRatio
if (defaultRatio !== 'wc235') problems.push(`default canvas is ${defaultRatio}, expected wc235`)

// ---------------------------------------------------------------- 7b. copy field order
// The footer sits directly under the subtitle: both are short single-line supporting
// lines that get written together, while body and CTA are the longer, later parts of
// the composition. Ordering them this way keeps the top of the panel to the things
// most posters always have.
const fieldOrder = await page.evaluate(() =>
  Array.from(document.querySelectorAll('#panel-left [data-copy]')).map((el) => el.dataset.copy),
)
report.fieldOrder = fieldOrder
const expectedFields = [
  'eyebrow',
  'title',
  'subtitle',
  'footer',
  'body',
  'cta',
  'price.currency',
  'price.value',
  'price.was',
  'price.unit',
  'date',
]
if (JSON.stringify(fieldOrder) !== JSON.stringify(expectedFields)) {
  problems.push(`copy field order is ${fieldOrder.join(' / ')}`)
}

// ---------------------------------------------------------------- 8. preset select
// The combination presets moved from the left rail into the topbar, so the order
// check reads the select's option list instead of a grid of buttons.
const presetSelect = await page.evaluate(() => {
  const sel = document.getElementById('preset-select')
  if (!sel) return null
  return {
    options: Array.from(sel.options).map((o) => ({ value: o.value, label: o.textContent.trim() })),
    value: sel.value,
    inTopbar: Boolean(sel.closest('.topbar')),
    leftOfContact: (() => {
      const contact = document.getElementById('btn-contact')
      if (!contact) return null
      return sel.getBoundingClientRect().right <= contact.getBoundingClientRect().left + 1
    })(),
    legacyGrid: Boolean(document.querySelector('#presets .preset')),
  }
})
report.presetSelect = presetSelect
if (!presetSelect) {
  problems.push('topbar has no #preset-select')
} else {
  if (!presetSelect.inTopbar) problems.push('preset select is not in the topbar')
  if (presetSelect.leftOfContact === false) problems.push('preset select is not left of 联系表')
  if (presetSelect.legacyGrid) problems.push('the old left-rail preset grid is still rendered')
  const labels = presetSelect.options.filter((o) => o.value).map((o) => o.label)
  if (labels[0] !== '品牌宣言') problems.push(`first preset is ${labels[0]}`)
  if (labels[1] !== '电商大促') problems.push(`second preset is ${labels[1]}`)
  if (labels.length !== 8) problems.push(`select has ${labels.length} presets, expected 8`)
  // Nothing applied yet, so the select shows the starting point without claiming it.
  if (presetSelect.value !== 'manifesto') {
    problems.push(`cold-start select shows ${presetSelect.value}, expected manifesto`)
  }
}

// ---------------------------------------------------------------- 9. preset is remembered
// Applying a preset must survive a reload; choosing it is a durable preference.
await page.selectOption('#preset-select', 'stats')
await page.waitForTimeout(500)
const afterApply = await page.evaluate(() => ({
  presetId: window.__banner.state().presetId,
  layoutId: window.__banner.state().layoutId,
  select: document.getElementById('preset-select').value,
}))
report.presetApplied = afterApply
if (afterApply.presetId !== 'stats') problems.push(`presetId is ${afterApply.presetId} after applying stats`)
if (afterApply.layoutId !== 'kpi') problems.push(`layout is ${afterApply.layoutId}, expected kpi from the stats preset`)
if (afterApply.select !== 'stats') problems.push(`select shows ${afterApply.select} right after applying stats`)

await page.reload({ waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))
const afterReload = await page.evaluate(() => ({
  presetId: window.__banner.state().presetId,
  select: document.getElementById('preset-select').value,
}))
report.presetRemembered = afterReload
if (afterReload.presetId !== 'stats') {
  problems.push(`preset not remembered after reload (${afterReload.presetId})`)
}
if (afterReload.select !== 'stats') {
  problems.push(`select shows ${afterReload.select} after reload, expected stats`)
}

// ---------------------------------------------------------------- 10. drift clears the echo
// Changing the layout by hand means the preset no longer describes the poster; the
// select must stop claiming it.
await page.evaluate(() => window.__banner.setLayout('frame'))
await page.waitForTimeout(400)
const afterDrift = await page.evaluate(() => ({
  select: document.getElementById('preset-select').value,
  presetId: window.__banner.state().presetId,
  layoutId: window.__banner.state().layoutId,
}))
report.presetDrift = afterDrift
if (afterDrift.select === 'stats') {
  problems.push('select still claims the stats preset after the layout was changed')
}
if (afterDrift.presetId !== null) {
  problems.push(`presetId is ${afterDrift.presetId} after a manual layout change, expected null`)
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
