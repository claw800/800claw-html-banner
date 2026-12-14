#!/usr/bin/env node
/**
 * Regression check for the three reported defects:
 *
 *  1. A layout that needs an image had no way to supply one.
 *  2. The custom-size dialog rendered as two disconnected blocks.
 *  3. The "更多" dialog overflowed the viewport with no working scroll.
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
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
await unlockEditor(page)
await page.goto(process.env.BANNER_URL ?? 'http://127.0.0.1:5411/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))

const problems = []
const report = {}

// ------------------------------------------------------- 1. image entry point exists
// A layout that requires an image must render a clickable well.
await page.evaluate(() => window.__banner.setLayout('split'))
await page.waitForTimeout(200)

report.requiredSlot = await page.evaluate(() => {
  const poster = window.__banner.poster()
  const empty = poster.querySelectorAll('.img-slot--empty').length
  const slots = Array.from(poster.querySelectorAll('[data-slot]')).map((el) => ({
    slot: el.dataset.slot,
    bound: el.dataset.bound,
    empty: el.classList.contains('img-slot--empty'),
  }))
  return { emptyCount: empty, slots }
})
if (report.requiredSlot.emptyCount < 1) {
  problems.push('split layout renders no clickable image well for its required image')
}
if (!report.requiredSlot.slots.some((s) => s.slot === 'hero' && s.empty)) {
  problems.push('the required `hero` well is missing or not empty-state')
}

// The toolbar entry point must exist and name what is missing.
report.toolbar = await page.evaluate(() => {
  const bar = document.querySelector('.stage__toolbar')
  if (!bar) return null
  return {
    hasUpload: Boolean(bar.querySelector('[data-act="upload-image"]')),
    hasToggle: Boolean(bar.querySelector('[data-flag="showSlots"]')),
    need: bar.querySelector('.stage__need')?.textContent?.trim() ?? '',
  }
})
if (!report.toolbar) problems.push('no image toolbar above the canvas')
else {
  if (!report.toolbar.hasUpload) problems.push('toolbar has no upload button')
  if (!report.toolbar.hasToggle) problems.push('toolbar has no slot-outline toggle')
  if (!report.toolbar.need.includes('需要')) problems.push('toolbar does not name the missing image')
}

// Toggling slot outlines should reveal optional wells too.
const beforeToggle = await page.evaluate(
  () => window.__banner.poster().querySelectorAll('.img-slot--empty').length,
)
await page.locator('.stage__toolbar [data-flag="showSlots"]').check()
await page.waitForTimeout(200)
const afterToggle = await page.evaluate(
  () => window.__banner.poster().querySelectorAll('.img-slot--empty').length,
)
report.toggle = { beforeToggle, afterToggle }
if (afterToggle < beforeToggle) {
  problems.push(`enabling slot outlines hid wells (${beforeToggle} -> ${afterToggle})`)
}
await page.locator('.stage__toolbar [data-flag="showSlots"]').uncheck()

// ------------------------------------------------------- 2. custom size dialog is one panel
await page.locator('[data-act="custom"]').click()
await page.waitForTimeout(200)

report.sizeDialog = await page.evaluate(() => {
  const drawer = document.getElementById('drawer')
  const panel = drawer.querySelector('.drawer__panel')
  const head = drawer.querySelector('.drawer__head')
  const body = drawer.querySelector('.drawer__body')
  if (!panel || !head || !body) return { hasPanel: false }
  const pr = panel.getBoundingClientRect()
  const hr = head.getBoundingClientRect()
  const br = body.getBoundingClientRect()
  return {
    hasPanel: true,
    // The gap between the header's bottom and the body's top must be flush.
    gap: Math.round(br.top - hr.bottom),
    headInsidePanel: panel.contains(head),
    bodyInsidePanel: panel.contains(body),
    panelFits: pr.height <= window.innerHeight + 1,
  }
})
if (!report.sizeDialog.hasPanel) problems.push('custom-size dialog has no single panel wrapper')
else {
  if (Math.abs(report.sizeDialog.gap) > 2) {
    problems.push(`custom-size header and body are ${report.sizeDialog.gap}px apart (detached)`)
  }
  if (!report.sizeDialog.headInsidePanel || !report.sizeDialog.bodyInsidePanel) {
    problems.push('custom-size header/body are outside the panel')
  }
  if (!report.sizeDialog.panelFits) problems.push('custom-size panel is taller than the viewport')
}

await page.locator('[data-act="close-drawer"]').click()
await page.waitForTimeout(150)

// ------------------------------------------------------- 2c. close button pinned top-right
const closePos = async (label) => {
  const box = await page.evaluate(() => {
    const panel = document.querySelector('#drawer .drawer__panel')
    const btn = document.querySelector('#drawer .drawer__close')
    if (!panel || !btn) return null
    const pr = panel.getBoundingClientRect()
    const br = btn.getBoundingClientRect()
    return {
      // Distance from the panel's right and top edges.
      fromRight: Math.round(pr.right - br.right),
      fromTop: Math.round(br.top - pr.top),
      inside: br.right <= pr.right && br.top >= pr.top,
      visible: br.width > 0 && br.height > 0,
    }
  })
  if (!box) {
    problems.push(`${label}: close button not found`)
    return null
  }
  if (!box.inside) problems.push(`${label}: close button is outside the panel`)
  if (!box.visible) problems.push(`${label}: close button has no size`)
  if (box.fromRight > 24) problems.push(`${label}: close is ${box.fromRight}px from the right edge`)
  if (box.fromTop > 24) problems.push(`${label}: close is ${box.fromTop}px from the top edge`)
  return box
}

await page.locator('[data-act="custom"]').click()
await page.waitForTimeout(200)
report.closeSize = await closePos('custom size')
await page.locator('[data-act="close-drawer"]').click()
await page.waitForTimeout(150)

// ------------------------------------------------------- 2b. backdrop click must NOT close
// A mis-click outside the dialog must not discard an in-progress form.
await page.locator('[data-act="custom"]').click()
await page.waitForTimeout(200)
await page.fill('#size-w', '1234')
// Click the dimmed area well away from the panel.
await page.mouse.click(8, 8)
await page.waitForTimeout(150)
report.backdropClick = await page.evaluate(() => ({
  open: !document.getElementById('drawer').hidden,
  width: document.querySelector('#size-w')?.value,
}))
if (!report.backdropClick.open) problems.push('clicking the backdrop closed the dialog')
if (report.backdropClick.width !== '1234') {
  problems.push(`dialog input was lost on backdrop click (${report.backdropClick.width})`)
}

// Escape must not close it either.
await page.keyboard.press('Escape')
await page.waitForTimeout(150)
report.escapeKey = await page.evaluate(() => !document.getElementById('drawer').hidden)
if (!report.escapeKey) problems.push('Escape closed the dialog')

// Re-clicking the backdrop a few more times, including near the panel edge.
for (const [x, y] of [
  [1500 - 4, 900 - 4],
  [20, 450],
  [750, 12],
]) {
  await page.mouse.click(x, y)
}
await page.waitForTimeout(150)
report.backdropRepeated = await page.evaluate(() => !document.getElementById('drawer').hidden)
if (!report.backdropRepeated) problems.push('repeated backdrop clicks closed the dialog')

// The explicit close button still works.
await page.locator('[data-act="close-drawer"]').click()
await page.waitForTimeout(150)
report.closeButton = await page.evaluate(() => document.getElementById('drawer').hidden)
if (!report.closeButton) problems.push('the 关闭 button failed to close the dialog')

// ------------------------------------------------------- 3. 更多 dialog scrolls
await page.locator('[data-act="open-ratios"]').click()
await page.waitForTimeout(250)

report.moreDialog = await page.evaluate(() => {
  const drawer = document.getElementById('drawer')
  const panel = drawer.querySelector('.drawer__panel')
  const body = drawer.querySelector('.drawer__body')
  const pr = panel.getBoundingClientRect()
  return {
    panelHeight: Math.round(pr.height),
    panelTop: Math.round(pr.top),
    panelBottom: Math.round(pr.bottom),
    viewport: window.innerHeight,
    scrollHeight: body.scrollHeight,
    clientHeight: body.clientHeight,
    scrollable: body.scrollHeight > body.clientHeight,
    cards: drawer.querySelectorAll('.rcard').length,
  }
})
const md = report.moreDialog
if (md.panelTop < 0 || md.panelBottom > md.viewport + 1) {
  problems.push(
    `更多 dialog overflows the viewport (top ${md.panelTop}, bottom ${md.panelBottom}, viewport ${md.viewport})`,
  )
}
if (!md.scrollable) problems.push('更多 dialog body is not scrollable')
if (md.cards !== 65) problems.push(`更多 dialog shows ${md.cards} presets, expected 65`)

// Prove scrolling actually works by moving it.
const scrolled = await page.evaluate(async () => {
  const body = document.querySelector('#drawer .drawer__body')
  body.scrollTop = 400
  await new Promise((r) => requestAnimationFrame(r))
  return Math.round(body.scrollTop)
})
report.moreDialogScrolled = scrolled
if (scrolled < 100) problems.push(`更多 dialog did not scroll (scrollTop ${scrolled})`)

// The last group must be reachable.
const reachedBottom = await page.evaluate(async () => {
  const body = document.querySelector('#drawer .drawer__body')
  body.scrollTop = body.scrollHeight
  await new Promise((r) => requestAnimationFrame(r))
  const groups = body.querySelectorAll('.rgroup')
  const last = groups[groups.length - 1]
  const lr = last.getBoundingClientRect()
  const br = body.getBoundingClientRect()
  return { groups: groups.length, lastVisible: lr.bottom <= br.bottom + 2 }
})
report.moreDialogBottom = reachedBottom
if (!reachedBottom.lastVisible) problems.push('cannot scroll to the last preset group')

report.closeMore = await closePos('更多')

// The button must not move while the body scrolls.
const beforeScroll = await page.evaluate(() => {
  const b = document.querySelector('#drawer .drawer__close')
  const r = b.getBoundingClientRect()
  return { top: Math.round(r.top), right: Math.round(r.right) }
})
await page.evaluate(async () => {
  const body = document.querySelector('#drawer .drawer__body')
  body.scrollTop = body.scrollHeight
  await new Promise((r) => requestAnimationFrame(r))
})
const afterScroll = await page.evaluate(() => {
  const b = document.querySelector('#drawer .drawer__close')
  const r = b.getBoundingClientRect()
  return { top: Math.round(r.top), right: Math.round(r.right) }
})
report.closePinned = { beforeScroll, afterScroll }
if (beforeScroll.top !== afterScroll.top || beforeScroll.right !== afterScroll.right) {
  problems.push('close button moved while the dialog body scrolled')
}

// ------------------------------------------------------- 3b. 更多 also requires its close button
await page.mouse.click(6, 880)
await page.waitForTimeout(150)
report.moreBackdrop = await page.evaluate(() => !document.getElementById('drawer').hidden)
if (!report.moreBackdrop) problems.push('clicking the backdrop closed the 更多 dialog')

await page.locator('[data-act="close-drawer"]').click()
await page.waitForTimeout(150)
report.moreCloseButton = await page.evaluate(() => document.getElementById('drawer').hidden)
if (!report.moreCloseButton) problems.push('the 更多 dialog 关闭 button failed to close it')

await browser.close()

if (problems.length) {
  console.log('FAIL')
  for (const p of problems) console.log(`  - ${p}`)
  console.log('\nreport:', JSON.stringify(report, null, 2))
  process.exit(1)
}
console.log('PASS')
console.log(JSON.stringify(report, null, 2))
