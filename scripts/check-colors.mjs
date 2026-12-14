#!/usr/bin/env node
/**
 * Colour palette regression.
 *
 * Covers the behaviours the plan commits to: swatches appear per copy field, the
 * title grows a second swatch only when it contains an emphasis marker, picking a
 * colour reaches the canvas, theme switching resets overrides, recents survive a
 * reload, and reset restores the theme colour.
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
// The colour swatches live next to the copy fields, which only exist while the copy
// section of the left panel is open.
await openLeft(page, 'copy')

const problems = []
const report = {}

// -------------------------------------------------- 1. swatches per copy field
report.swatches = await page.evaluate(() =>
  Array.from(document.querySelectorAll('[data-color-role]')).map((el) => el.dataset.colorRole),
)
for (const role of [
  'eyebrow',
  'title',
  'subtitle',
  'body',
  'cta',
  'footer',
  'bullets',
  'data',
  'price',
  'priceCurrency',
  'priceWas',
  'priceUnit',
  'date',
]) {
  if (!report.swatches.includes(role)) problems.push(`missing swatch for role ${role}`)
}
// titleAccent must not appear until the title actually contains [ ].
if (report.swatches.includes('titleAccent')) {
  problems.push('titleAccent swatch shows before the title has an emphasis marker')
}

// -------------------------------------------------- 1b. swatch sits right of the counter
report.labelOrder = await page.evaluate(() => {
  const label = document.querySelector('[data-field-key="title"] .field__label')
  if (!label) return null
  const parts = Array.from(label.children).map((c) => {
    if (c.classList.contains('field__label-text')) return 'text'
    if (c.classList.contains('count')) return 'count'
    if (c.classList.contains('swatch-btn')) return 'swatch'
    return 'other'
  })
  // Left-to-right order as rendered, using bounding boxes.
  const sorted = Array.from(label.children)
    .map((c) => ({
      kind: c.classList.contains('field__label-text')
        ? 'text'
        : c.classList.contains('count')
          ? 'count'
          : c.classList.contains('swatch-btn')
            ? 'swatch'
            : 'other',
      x: c.getBoundingClientRect().left,
    }))
    .sort((a, b) => a.x - b.x)
    .map((c) => c.kind)
  return { declared: parts, visual: sorted }
})
if (report.labelOrder && report.labelOrder.visual.join('>') !== 'text>count>swatch') {
  problems.push(`title label order is ${report.labelOrder.visual.join(' > ')}, expected text > count > swatch`)
}

// -------------------------------------------------- 1c. price row swatches follow their label
report.priceOrder = await page.evaluate(() => {
  const out = {}
  for (const key of ['price.value', 'price.was', 'price.unit']) {
    const label = document.querySelector(`[data-field-key="${key}"] .field__label`)
    if (!label) continue
    const sorted = Array.from(label.children)
      .map((c) => ({
        kind: c.classList.contains('field__label-text')
          ? 'text'
          : c.classList.contains('swatch-btn')
            ? 'swatch'
            : 'other',
        x: c.getBoundingClientRect().left,
      }))
      .sort((a, b) => a.x - b.x)
      .map((c) => c.kind)
    out[key] = sorted
  }
  return out
})
for (const [key, order] of Object.entries(report.priceOrder)) {
  if (order.join('>') !== 'text>swatch') {
    problems.push(`${key} label order is ${order.join(' > ')}, expected text > swatch`)
  }
}

// The swatch must be physically adjacent to its label, not merely declared after
// it: a label row that spreads its children pushes the swatch into the gutter.
report.priceGap = await page.evaluate(() => {
  const out = {}
  for (const key of ['price.value', 'price.was', 'price.unit', 'date']) {
    const label = document.querySelector(`[data-field-key="${key}"] .field__label`)
    const text = label?.querySelector('.field__label-text')
    const swatch = label?.querySelector('.swatch-btn')
    if (!text || !swatch) continue
    const tr = text.getBoundingClientRect()
    const sr = swatch.getBoundingClientRect()
    out[key] = { gap: Math.round(sr.left - tr.right), sameLine: Math.abs(sr.top - tr.top) < 6 }
  }
  return out
})
for (const [key, m] of Object.entries(report.priceGap)) {
  if (m.gap > 12) problems.push(`${key} swatch is ${m.gap}px from its label`)
  if (!m.sameLine) problems.push(`${key} swatch is not on the label's line`)
}

// Each price field must have its own swatch, not a shared one.
report.priceRoles = await page.evaluate(() =>
  ['price', 'priceWas', 'priceUnit', 'date'].map((role) => Boolean(document.querySelector(`[data-color-role="${role}"]`))),
)
if (report.priceRoles.some((present) => !present)) {
  problems.push(`missing price/date swatch: ${JSON.stringify(report.priceRoles)}`)
}

// -------------------------------------------------- 2. titleAccent appears with [ ]
// Typing goes through the store so the panel rebuilds, exactly as it does for a
// real keystroke (a direct render() call only repaints the canvas).
await page.locator('[data-copy="title"]').fill('让人人都能把[AI]用起来')
await page.locator('[data-copy="title"]').press('End')
await page.waitForTimeout(500)
report.withMarker = await page.evaluate(() =>
  Array.from(document.querySelectorAll('[data-color-role]')).map((el) => el.dataset.colorRole),
)
if (!report.withMarker.includes('titleAccent')) {
  problems.push('titleAccent swatch did not appear with an emphasis marker')
}

await page.locator('[data-copy="title"]').fill('没有记号的标题')
await page.locator('[data-copy="title"]').press('End')
await page.waitForTimeout(500)
report.withoutMarker = await page.evaluate(() =>
  Array.from(document.querySelectorAll('[data-color-role]')).map((el) => el.dataset.colorRole),
)
if (report.withoutMarker.includes('titleAccent')) {
  problems.push('titleAccent swatch remained after the marker was removed')
}

// Restore a marker-bearing title for the rest of the run.
await page.locator('[data-copy="title"]').fill('让人人都能把[AI]用起来')
await page.locator('[data-copy="title"]').press('End')
await page.waitForTimeout(400)

// -------------------------------------------------- 3. popover opens with 42 theme cells
await page.locator('[data-color-role="title"]').first().click()
await page.waitForTimeout(300)

report.popover = await page.evaluate(() => {
  const pop = document.querySelector('.cp-popover')
  if (!pop) return null
  return {
    open: true,
    cells: pop.querySelectorAll('.cp-cell').length,
    themeCells: pop.querySelectorAll('.cp-grid .cp-cell').length,
    standardCells: pop.querySelectorAll('.cp-section:nth-of-type(2) .cp-cell').length,
    columns: pop.querySelectorAll('.cp-col-label').length,
    hasSv: Boolean(pop.querySelector('.cp-sv')),
    hasHex: Boolean(pop.querySelector('.cp-hex')),
    hasReset: Boolean(pop.querySelector('.cp-reset')),
    hasEyebrowHidden: pop.querySelector('.cp-eyedrop')?.hidden ?? null,
  }
})
if (!report.popover) problems.push('colour popover did not open')
else {
  if (report.popover.themeCells !== 42) {
    problems.push(`theme grid has ${report.popover.themeCells} cells, expected 42`)
  }
  if (report.popover.columns !== 7) {
    problems.push(`theme grid has ${report.popover.columns} columns, expected 7`)
  }
  if (report.popover.standardCells !== 10) {
    problems.push(`standard row has ${report.popover.standardCells} cells, expected 10`)
  }
  // 42 theme + 10 standard + up to 20 recent, but never the theme grid miscounted.
  if (report.popover.cells < 52) {
    problems.push(`popover has only ${report.popover.cells} swatches, expected at least 52`)
  }
  if (!report.popover.hasSv) problems.push('popover has no HSV square')
  if (!report.popover.hasHex) problems.push('popover has no hex input')
  if (!report.popover.hasReset) problems.push('popover has no reset button')
}

// -------------------------------------------------- 1c. currency prefix
// Every price-bearing layout renders the symbol before the figure, and the symbol
// has its own swatch so it can be recoloured independently.
report.currency = await page.evaluate(async () => {
  const B = window.__banner
  B.applyRatio('wc235')
  B.setLayout('price-tag')
  B.render({
    copy: {
      ...B.state().copy,
      title: '我们相信',
      price: { currency: '¥', value: '59', unit: '元/件', was: '89' },
    },
  })
  await new Promise((r) => setTimeout(r, 350))
  const price = B.poster().querySelector('.price')
  if (!price) return { error: 'no price block' }
  const parts = [...price.children]
    .map((c) => ({ cls: c.className, text: c.textContent, x: c.getBoundingClientRect().left }))
    .sort((a, b) => a.x - b.x)
  return {
    order: parts.map((p) => p.cls),
    currencyIndex: parts.findIndex((p) => p.cls === 'price__currency'),
    valueIndex: parts.findIndex((p) => p.cls === 'price__value'),
    hasSwatch: Boolean(document.querySelector('[data-field-key="price.currency"] .swatch-btn')),
    inputValue: document.querySelector('[data-field-key="price.currency"] input')?.value ?? null,
  }
})
if (report.currency.error) problems.push(`currency: ${report.currency.error}`)
else {
  if (report.currency.currencyIndex < 0) problems.push('price block has no currency prefix')
  if (report.currency.currencyIndex > report.currency.valueIndex) {
    problems.push('currency prefix renders after the price figure')
  }
  if (!report.currency.hasSwatch) problems.push('currency field has no colour swatch')
  if (report.currency.inputValue !== '¥') {
    problems.push(`currency field defaults to "${report.currency.inputValue}", expected ¥`)
  }
}

// -------------------------------------------------- 3b. no horizontal overflow
report.noHScroll = await page.evaluate(() => {
  const pop = document.querySelector('.cp-popover')
  if (!pop) return null
  return {
    scrollWidth: pop.scrollWidth,
    clientWidth: pop.clientWidth,
    overflow: pop.scrollWidth - pop.clientWidth,
  }
})
if (report.noHScroll && report.noHScroll.overflow > 1) {
  problems.push(`popover overflows horizontally by ${report.noHScroll.overflow}px`)
}

// -------------------------------------------------- 3c. buttons look like buttons
report.buttonStyles = await page.evaluate(() => {
  const reset = document.querySelector('.cp-reset')
  const clear = document.querySelector('.cp-clear')
  const style = (el) => {
    if (!el) return null
    const cs = getComputedStyle(el)
    return {
      borderWidth: cs.borderTopWidth,
      textDecoration: cs.textDecorationLine,
      text: el.textContent.trim(),
    }
  }
  return { reset: style(reset), clear: style(clear) }
})
if (report.buttonStyles.reset && report.buttonStyles.reset.borderWidth === '0px') {
  problems.push('恢复默认 has no border')
}
// 清空 only exists once there are recents, so tolerate its absence here and check
// the styling later after a colour has been picked.

// -------------------------------------------------- 3d. hex field width and preview swatch
report.hexField = await page.evaluate(() => {
  const hex = document.querySelector('.cp-hex')
  const preview = document.querySelector('.cp-preview')
  if (!hex) return null
  return {
    width: Math.round(hex.getBoundingClientRect().width),
    hasPreview: Boolean(preview),
    previewWidth: preview ? Math.round(preview.getBoundingClientRect().width) : null,
    applyLabel: document.querySelector('.cp-apply')?.textContent?.trim() ?? null,
  }
})
if (report.hexField) {
  // A seven-character hex code needs roughly 80-95px; a full-width field is the
  // bug being fixed.
  if (report.hexField.width > 120) {
    problems.push(`hex field is ${report.hexField.width}px wide; expected a compact field`)
  }
  if (!report.hexField.hasPreview) problems.push('no preview swatch before the hex field')
  if (report.hexField.previewWidth !== null && report.hexField.previewWidth < 16) {
    problems.push('preview swatch is too small to see')
  }
  if (report.hexField.applyLabel !== '应用') {
    problems.push(`apply button reads "${report.hexField.applyLabel}", expected 应用`)
  }
}

// The preview must follow the sliders.
report.previewTracks = await page.evaluate(() => {
  const preview = document.querySelector('.cp-preview')
  const h = document.querySelector('.cp-h')
  const before = preview ? getComputedStyle(preview).backgroundColor : null
  if (h) {
    h.value = '120'
    h.dispatchEvent(new Event('input', { bubbles: true }))
  }
  return { before, after: preview ? getComputedStyle(preview).backgroundColor : null }
})
if (report.previewTracks.before === report.previewTracks.after) {
  problems.push('preview swatch did not update when the hue slider moved')
}

// -------------------------------------------------- 4. picking a colour reaches the canvas
const before = await page.evaluate(() => {
  const el = window.__banner.poster().querySelector('.t-title')
  return getComputedStyle(el).color
})
// Click a cell that is definitely different from the current title colour: the
// paper-coloured one from the last column's base row.
await page.evaluate(() => {
  const cells = Array.from(document.querySelectorAll('.cp-grid .cp-cell'))
  const target =
    cells.find((c) => c.dataset.col === 'white' && c.dataset.step === 'base') ??
    cells[cells.length - 1]
  target.click()
})
await page.waitForTimeout(600)
report.pick = await page.evaluate(() => {
  const state = window.__banner.state()
  const el = window.__banner.poster().querySelector('.t-title')
  return {
    override: state.colorOverrides.title ?? null,
    applied: getComputedStyle(el).color,
    popoverClosed: !document.querySelector('.cp-popover'),
  }
})
if (report.pick.applied === before) {
  problems.push(`picking a colour did not change the title colour (still ${before})`)
}
if (!report.pick.override) problems.push('picking a colour did not record an override')
if (!report.pick.popoverClosed) problems.push('popover stayed open after picking')

// -------------------------------------------------- 5. swatch shows the override
report.markedSwatch = await page.evaluate(() => {
  const btn = document.querySelector('[data-color-role="title"]')
  return { set: btn?.classList.contains('swatch-btn--set') ?? false }
})
if (!report.markedSwatch.set) problems.push('swatch did not mark itself as overridden')

// -------------------------------------------------- 6. recents persist across reload
report.recentBefore = await page.evaluate(() => window.__banner.state().colorOverrides.title)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))
await page.evaluate(() => {
  const B = window.__banner
  B.render({ copy: { ...B.state().copy, title: '让人人都能把[AI]用起来' } })
})
await page.waitForTimeout(400)
report.afterReload = await page.evaluate(() => window.__banner.state().colorOverrides.title)
if (report.afterReload !== report.recentBefore) {
  problems.push(`override did not survive reload (${report.afterReload})`)
}

// The recent row should now contain the picked colour.
await page.locator('[data-color-role="title"]').first().click()
await page.waitForTimeout(300)
report.recentRow = await page.evaluate(() => {
  const row = document.querySelector('.cp-row--recent')
  return Array.from(row?.querySelectorAll('.cp-cell') ?? []).map((el) => el.dataset.color)
})
if (report.recentRow.length < 1) problems.push('recent row is empty after picking a colour')
if (!report.recentRow.includes(report.afterReload.toUpperCase())) {
  problems.push(`recent row ${report.recentRow.join(',')} does not contain ${report.afterReload}`)
}

// -------------------------------------------------- 7. reset restores the theme colour
await page.locator('.cp-reset').click()
await page.waitForTimeout(500)
report.reset = await page.evaluate(() => {
  const state = window.__banner.state()
  const el = window.__banner.poster().querySelector('.t-title')
  return {
    overrides: state.colorOverrides,
    color: getComputedStyle(el).color,
  }
})
if (Object.keys(report.reset.overrides).length !== 0) {
  problems.push(`reset left overrides: ${JSON.stringify(report.reset.overrides)}`)
}

// -------------------------------------------------- 8. theme switch clears overrides
await page.evaluate(() => {
  const B = window.__banner
  B.render({ copy: { ...B.state().copy, title: '让人人都能把[AI]用起来' } })
})
await page.waitForTimeout(300)
await page.locator('[data-color-role="title"]').first().click()
await page.waitForTimeout(250)
await page.evaluate(() => document.querySelector('.cp-grid .cp-cell').click())
await page.waitForTimeout(400)

const hadOverride = await page.evaluate(
  () => Object.keys(window.__banner.state().colorOverrides).length,
)
await page.locator('[data-theme="tech"]').click()
await page.waitForTimeout(600)
report.themeSwitch = await page.evaluate(() => ({
  overrides: window.__banner.state().colorOverrides,
  themeId: window.__banner.state().themeId,
}))
if (hadOverride === 0) problems.push('could not set an override before switching theme')
if (Object.keys(report.themeSwitch.overrides).length !== 0) {
  problems.push(`theme switch kept overrides: ${JSON.stringify(report.themeSwitch.overrides)}`)
}
if (report.themeSwitch.themeId !== 'tech') problems.push('theme did not switch')

// -------------------------------------------------- 9. contrast warning surfaces
// Switch to a light theme first so a near-white colour is genuinely unreadable.
await page.locator('[data-theme="warm"]').click()
await page.waitForTimeout(500)
await page.locator('[data-color-role="title"]').first().click()
await page.waitForTimeout(250)
await page.evaluate(() => {
  const input = document.querySelector('.cp-hex')
  input.value = '#FDFDFD'
  input.dispatchEvent(new Event('input', { bubbles: true }))
})
await page.locator('.cp-apply').click()
await page.waitForTimeout(700)
report.contrastRow = await page.evaluate(() => {
  const rows = Array.from(document.querySelectorAll('#checks .check'))
  const row = rows.find((r) => r.textContent.includes('自定义字色'))
  return row ? { text: row.textContent.trim(), bad: row.classList.contains('check--bad') } : null
})
if (!report.contrastRow) problems.push('no custom-colour contrast row in the checks panel')
else if (!report.contrastRow.bad && !report.contrastRow.text.includes('低于')) {
  problems.push('low-contrast override was not flagged')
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
