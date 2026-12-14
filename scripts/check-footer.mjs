#!/usr/bin/env node
/**
 * Verify the footer stays on one line.
 *
 * The bug this guards against: `.sign` defaulted to `flex: 0 1 auto`, so when it
 * shared a flex row with a rule (or with a CTA plus a rule), the browser shrank it
 * below its content width and the text wrapped. `editorial` and `window` showed it
 * visibly; every other layout was compressed by the same amount without wrapping,
 * which is why "it only happens in 刊头编辑" was misleading.
 *
 * Measured with a Range rather than `scrollWidth`: `letter-spacing` adds a trailing
 * gap that makes `scrollWidth` exceed `clientWidth` even when the text fits, so
 * `scrollWidth` reports a false positive here.
 */
import path from 'node:path'
import { existsSync } from 'node:fs'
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
const report = []

/** 24 characters - long enough that the old flex shrinking wrapped it. */
const LONG_FOOTER = '@ AI 智能体托管宝 · 老师的专属小助教'

// Every layout that renders a footer at all, plus the two that put a rule beside it.
const LAYOUTS = await page.evaluate(() => window.__banner.layouts().map((l) => l.id))
const CANVASES = ['wc235', 'sq1080', 'xhs34', 'hero169']

for (const layoutId of LAYOUTS) {
  for (const ratioId of CANVASES) {
    const info = await page.evaluate(
      async ({ layoutId, ratioId, footer }) => {
        const B = window.__banner
        B.applyRatio(ratioId)
        B.setLayout(layoutId)
        B.render({ copy: { ...B.state().copy, footer } })
        await new Promise((r) => setTimeout(r, 260))
        const poster = B.poster()
        const sign = poster.querySelector('.sign')
        if (!sign) return { skipped: true }

        // `autoFit` may hide the whole group on canvases too small to hold it; that is
        // a deliberate degradation, not a wrap bug.
        const visible = sign.getBoundingClientRect().width > 0 && sign.offsetParent !== null
        if (!visible) return { skipped: true, hidden: true }

        const range = document.createRange()
        range.selectNodeContents(sign)
        const rects = Array.from(range.getClientRects()).filter((r) => r.height > 0)
        const lineTops = [...new Set(rects.map((r) => Math.round(r.top)))]
        const textW = rects.length
          ? Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left))
          : 0
        const boxW = sign.getBoundingClientRect().width
        const cs = getComputedStyle(sign)

        return {
          lines: lineTops.length,
          textW: Math.round(textW),
          boxW: Math.round(boxW),
          fits: textW <= boxW + 1.5,
          flex: `${cs.flexGrow} ${cs.flexShrink} ${cs.flexBasis}`,
          whiteSpace: cs.whiteSpace,
          overflowY: poster.scrollHeight - poster.clientHeight,
          overflowX: poster.scrollWidth - poster.clientWidth,
          text: sign.textContent.trim(),
        }
      },
      { layoutId, ratioId, footer: LONG_FOOTER },
    )

    if (info.skipped) continue
    report.push({ id: `${layoutId}/${ratioId}`, ...info })

    if (info.lines !== 1) {
      problems.push(`${layoutId}/${ratioId}: footer wraps onto ${info.lines} lines`)
    }
    if (!info.fits) {
      problems.push(
        `${layoutId}/${ratioId}: footer text ${info.textW}px exceeds its box ${info.boxW}px`,
      )
    }
    if (info.whiteSpace !== 'nowrap') {
      problems.push(`${layoutId}/${ratioId}: footer is ${info.whiteSpace}, expected nowrap`)
    }
    // The footer must not push the composition past the canvas either.
    if (info.overflowY > 1) problems.push(`${layoutId}/${ratioId}: vertical overflow ${info.overflowY}px`)
    if (info.overflowX > 1) problems.push(`${layoutId}/${ratioId}: horizontal overflow ${info.overflowX}px`)
  }
}

if (!report.length) problems.push('no layout rendered a footer - the fixture is wrong')

// A short footer must still render on the same line, guarding against a fix that
// only works for long text.
const shortCase = await page.evaluate(async () => {
  const B = window.__banner
  B.applyRatio('wc235')
  B.setLayout('editorial')
  B.render({ copy: { ...B.state().copy, footer: '800claw' } })
  await new Promise((r) => setTimeout(r, 300))
  const sign = B.poster().querySelector('.sign')
  const range = document.createRange()
  range.selectNodeContents(sign)
  const rects = Array.from(range.getClientRects()).filter((r) => r.height > 0)
  return {
    lines: [...new Set(rects.map((r) => Math.round(r.top)))].length,
    text: sign.textContent.trim(),
  }
})
if (shortCase.lines !== 1) problems.push('short footer also wraps')

await browser.close()

if (problems.length) {
  console.log('FAIL')
  for (const p of problems) console.log(`  - ${p}`)
  console.log(`\nchecked ${report.length} layout/canvas pairs`)
  process.exit(1)
}
console.log('PASS')
console.log(`  ${report.length} layout/canvas pairs, footer on one line everywhere`)
console.log(`  sample: ${JSON.stringify(report.find((r) => r.id === 'editorial/wc235'))}`)
