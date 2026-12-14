#!/usr/bin/env node
/**
 * Regression check for the right-rail reorganisation and the custom-size dialog.
 *
 * Asserts the section order (canvas -> theme -> layout), that the ratio shortcuts
 * are the short list plus 更多, that swatches paint their own theme colours, and
 * that 自定义尺寸 actually applies a size (it used to silently do nothing).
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

const problems = []
const report = {}

// ---------------------------------------------------------------- 1. section order
report.sections = await page.evaluate(() =>
  // The check section renders its heading directly in the group, without the
  // group__head wrapper the others use, so select any direct h2 child.
  Array.from(document.querySelectorAll('#panel-right > .group > h2, #panel-right > .group > .group__head > h2')).map(
    (el) => el.textContent,
  ),
)
// The asset tray moved to the left rail, so the right panel holds only the decisions
// that shape the poster: canvas, theme, layout, then the pre-flight checks.
const expected = ['画幅', '主题', '版式', '发布前检查']
if (report.sections.join(',') !== expected.join(',')) {
  problems.push(`section order is ${report.sections.join(' / ')}, expected ${expected.join(' / ')}`)
}

// ---------------------------------------------------------------- 2. ratio shortcuts
report.chips = await page.evaluate(() =>
  Array.from(document.querySelectorAll('#panel-right .favbar .chip')).map((el) =>
    el.textContent.trim(),
  ),
)
const wantChips = [
  '公众号封面 2x',
  '公众号横图 2:1',
  '小红书 3:4',
  '详情首屏 3:4',
  '方图 1:1',
  '竖屏 9:16',
  '网站首屏 16:9',
  '更多',
]
if (report.chips.join('|') !== wantChips.join('|')) {
  problems.push(`ratio chips are ${report.chips.join(' / ')}`)
}

// The old design had a big selected-canvas card at the top of the section.
report.hasRatioCurrentCard = await page.evaluate(
  () => Boolean(document.querySelector('#panel-right .ratio-current')),
)
if (report.hasRatioCurrentCard) problems.push('the large selected-canvas card is still present')

// Shortcut chips must not render the little ratio glyph on the left.
report.chipHasShape = await page.evaluate(
  () => Boolean(document.querySelector('#panel-right .favbar .chip__shape')),
)
if (report.chipHasShape) problems.push('ratio chips still carry a shape glyph')

// ---------------------------------------------------------------- 3. swatches paint themselves
report.swatch = await page.evaluate(() => {
  const el = document.querySelector('#panel-right .swatch[data-theme="warm"]')
  if (!el) return null
  const cs = getComputedStyle(el)
  return {
    background: cs.backgroundColor,
    color: cs.color,
    hasDots: Boolean(el.querySelector('.swatch__dots')),
    hasBadge: Boolean(el.querySelector('.swatch__badge')),
    name: el.querySelector('.swatch__name')?.textContent,
  }
})
// warm paper is #FFFDF9 -> rgb(255, 253, 249)
if (!report.swatch) problems.push('warm swatch not found')
else {
  if (report.swatch.background !== 'rgb(255, 253, 249)') {
    problems.push(`swatch background is ${report.swatch.background}, expected the theme paper`)
  }
  if (report.swatch.color !== 'rgb(43, 35, 24)') {
    problems.push(`swatch text colour is ${report.swatch.color}, expected the theme ink`)
  }
  if (report.swatch.hasDots) problems.push('swatch still shows the old colour-dot strip')
  if (report.swatch.hasBadge) problems.push('swatch still shows the contrast number badge')
}

// ---------------------------------------------------------------- 4. custom size applies
await page.locator('[data-act="custom"]').click()
const dialogOpen = await page.evaluate(() => !document.getElementById('drawer').hidden)
if (!dialogOpen) problems.push('自定义尺寸 did not open a dialog')

await page.fill('#size-w', '1500')
await page.fill('#size-h', '600')
report.sizePreview = await page.textContent('#size-preview')
await page.locator('#size-form button[type="submit"]').click()
await page.waitForTimeout(300)

report.custom = await page.evaluate(() => {
  const state = window.__banner.state()
  const poster = window.__banner.poster()
  return {
    customSize: state.customSize,
    posterW: poster ? poster.style.width : null,
    posterH: poster ? poster.style.height : null,
    drawerClosed: document.getElementById('drawer').hidden,
  }
})
if (!report.custom.customSize || report.custom.customSize.w !== 1500) {
  problems.push(`custom size not applied: ${JSON.stringify(report.custom.customSize)}`)
}
if (report.custom.posterW !== '1500px' || report.custom.posterH !== '600px') {
  problems.push(`poster is ${report.custom.posterW}x${report.custom.posterH}, expected 1500x600`)
}
if (!report.custom.drawerClosed) problems.push('size dialog stayed open after applying')

// ---------------------------------------------------------------- 5. field heights
report.fieldHeights = await page.evaluate(() => {
  const title = document.querySelector('[data-copy="title"]')
  const bullets = document.querySelector('[data-copy-list="bullets"]')
  return {
    title: title ? Math.round(title.getBoundingClientRect().height) : null,
    bullets: bullets ? Math.round(bullets.getBoundingClientRect().height) : null,
  }
})
if (
  report.fieldHeights.title !== null &&
  report.fieldHeights.bullets !== null &&
  Math.abs(report.fieldHeights.title - report.fieldHeights.bullets) > 2
) {
  problems.push(
    `title box ${report.fieldHeights.title}px vs bullet list ${report.fieldHeights.bullets}px`,
  )
}

// ---------------------------------------------------------------- 6. 更多 opens the modal
await page.locator('[data-act="open-ratios"]').click()
report.moreModal = await page.evaluate(() => {
  const drawer = document.getElementById('drawer')
  return {
    open: !drawer.hidden,
    cards: drawer.querySelectorAll('.rcard').length,
    shapes: drawer.querySelectorAll('.rcard__shape').length,
  }
})
if (!report.moreModal.open) problems.push('更多 did not open the ratio modal')
if (report.moreModal.cards !== 65) {
  problems.push(`modal shows ${report.moreModal.cards} presets, expected 65`)
}
if (report.moreModal.shapes !== 65) {
  problems.push('modal lost its ratio shape glyphs (they should stay there)')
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
