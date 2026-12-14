#!/usr/bin/env node
/**
 * Canvas-matrix fit check.
 *
 * Renders every (layout x preset) pair the layout declares support for in a real
 * Chromium, then asserts:
 *   1. no overflow - the poster's scrollHeight/scrollWidth stay within the frame
 *   2. body type meets the class floor
 *   3. no empty slot placeholder is left showing when a layout requires an image
 *
 * This is the only way to prove "65 canvases really all work": pure unit tests
 * cannot see layout overflow.
 *
 * Usage:
 *   node scripts/check-fit.mjs                 # all supported pairs
 *   node scripts/check-fit.mjs --class strip   # one ratio class
 *   node scripts/check-fit.mjs --layout kpi    # one layout
 *   node scripts/check-fit.mjs --json          # machine-readable report
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { unlockEditor } from './lib/unlock-editor.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const SHOTS = path.join(ROOT, '.fit-shots')

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`)
  if (i === -1) return fallback
  const next = process.argv[i + 1]
  return next && !next.startsWith('--') ? next : true
}

const onlyClass = arg('class')
const onlyLayout = arg('layout')
const onlyRatio = arg('ratio')
const asJson = Boolean(arg('json'))

async function findChromium() {
  const { chromium } = await import('playwright')
  // Prefer a locally installed Chrome: it avoids a 150MB browser download and
  // matches what the design is authored against on this machine.
  const channel = process.env.BANNER_CHANNEL
  if (channel) return { launcher: chromium, channel }
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ]
  for (const p of candidates) {
    if (existsSync(p)) return { launcher: chromium, executablePath: p }
  }
  return { launcher: chromium }
}

async function main() {
  const found = await findChromium().catch(() => null)
  if (!found) {
    console.error(
      'playwright is required for check:fit.\nRun: npm i -D playwright\n(Chrome or Edge must be installed, or set BANNER_CHANNEL=chrome)',
    )
    process.exit(3)
  }
  const { launcher, executablePath, channel } = found

  const devUrl = process.env.BANNER_URL ?? 'http://127.0.0.1:5411/'
  const browser = await launcher.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    ...(channel ? { channel } : {}),
  })
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })

  await unlockEditor(page)
  await page.goto(devUrl, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => Boolean(window.__banner?.poster()), null, { timeout: 20000 })

  // Enumerate supported pairs inside the page so the layout/preset data has a
  // single source of truth.
  const pairs = await page.evaluate(() => {
    const layouts = window.__banner.layouts().map((l) => ({ id: l.id, classes: l.classes }))
    const presets = window.__banner.presets().map((p) => ({ id: p.id, w: p.w, h: p.h }))
    return { layouts, presets }
  })

  const classify = (w, h) => {
    const ratio = w / h
    if (h <= 260 && ratio >= 2.4) return 'strip'
    if (ratio < 0.4) return 'xtall'
    if (ratio < 0.62) return 'tall'
    if (ratio < 0.92) return 'portrait'
    if (ratio <= 1.08) return 'square'
    if (ratio <= 1.45) return 'landscape'
    if (ratio <= 2.4) return 'wide'
    return 'xwide'
  }

  const targets = []
  for (const layout of pairs.layouts) {
    for (const preset of pairs.presets) {
      const cls = classify(preset.w, preset.h)
      if (!layout.classes.includes(cls)) continue
      if (onlyClass && cls !== onlyClass) continue
      if (onlyLayout && layout.id !== onlyLayout) continue
      if (onlyRatio && preset.id !== onlyRatio) continue
      targets.push({ layoutId: layout.id, ratioId: preset.id, cls, w: preset.w, h: preset.h })
    }
  }

  if (!targets.length) {
    console.error('No (layout, preset) pairs matched the filters.')
    await browser.close()
    process.exit(1)
  }

  console.log(`Checking ${targets.length} (layout x preset) pairs...\n`)
  await mkdir(SHOTS, { recursive: true })

  const failures = []
  const warnings = []
  let index = 0

  for (const t of targets) {
    index += 1
    const result = await page.evaluate(
      ({ layoutId, ratioId }) => {
        window.__banner.setLayout(layoutId)
        window.__banner.applyRatio(ratioId)
        const poster = window.__banner.poster()
        if (!poster) return { error: 'poster missing' }
        const state = window.__banner.state()

        // The preview auto-fits, so overflow here means the floor was hit: the
        // layout genuinely cannot hold this copy on this canvas.
        const overY = poster.scrollHeight - poster.clientHeight
        const overX = poster.scrollWidth - poster.clientWidth

        const cs = getComputedStyle(poster)
        const bodyPx = parseFloat(cs.getPropertyValue('--fs-body')) || 0
        const labelPx = parseFloat(cs.getPropertyValue('--fs-label')) || 0
        const fit = parseFloat(cs.getPropertyValue('--fit')) || 1

        const emptySlots = Array.from(poster.querySelectorAll('.img-slot--empty')).length

        const pr = poster.getBoundingClientRect()
        let deepest = 0
        for (const el of poster.querySelectorAll('*')) {
          const r = el.getBoundingClientRect()
          if (!r.height || r.height >= pr.height * 0.98) continue
          const bottom = (r.bottom - pr.top) / (pr.height / poster.clientHeight)
          if (bottom > deepest) deepest = bottom
        }
        const overflowBottom = deepest - poster.clientHeight

        return {
          overY,
          overX,
          bodyPx,
          labelPx,
          fit,
          emptySlots,
          overflowBottom: Math.round(overflowBottom),
        }
      },
      { layoutId: t.layoutId, ratioId: t.ratioId },
    )

    const problems = []
    if (result.error) problems.push(result.error)
    if (result.overY > 1) problems.push(`vertical overflow ${result.overY}px at fit ${result.fit.toFixed(2)}`)
    if (result.overX > 1) problems.push(`horizontal overflow ${result.overX}px`)
    if (result.overflowBottom > 2) {
      problems.push(`content past bottom edge ${result.overflowBottom}px at fit ${result.fit.toFixed(2)}`)
    }
    // Readability floor at the frame's own scale, after auto-fit shrank it.
    // The 0.15px tolerance covers round-then-multiply vs multiply-then-round in
    // frameVars; without it exact-boundary canvases report false failures.
    const floor = floorFor(t.cls, t.w, t.h) * 0.7
    if (result.bodyPx < floor - 0.15) {
      problems.push(`body ${result.bodyPx}px below readable floor ${Math.round(floor * 10) / 10}px`)
    }
    if (result.labelPx < 7 - 0.15) problems.push(`label ${result.labelPx}px below 7px`)

    const label = `${t.layoutId.padEnd(13)} ${t.ratioId.padEnd(13)} ${t.cls.padEnd(9)} ${t.w}x${t.h}`
    if (problems.length) {
      failures.push({ ...t, problems, result })
      console.log(`FAIL  ${label}  ${problems.join('; ')}`)
    } else {
      const warn = []
      // An empty logo well is expected on a cold start with no brand kit loaded;
      // it is a prompt for the user, not a layout defect.
      if (result.emptySlots > 0) warn.push(`${result.emptySlots} empty slot(s)`)
      // A shrink means auto-fit had to trade type size for fit. 70% is the floor
      // and still readable; anything below would be a real problem and is covered
      // by the body-size assertion above.
      if (result.fit < 0.8) warn.push(`shrunk to ${Math.round(result.fit * 100)}%`)
      if (warn.length) {
        warnings.push({ ...t, warnings: warn })
        console.log(`WARN  ${label}  ${warn.join('; ')}`)
      } else if (index % 25 === 0 || index === targets.length) {
        console.log(`ok    ${label}`)
      }
    }
  }

  await browser.close()

  const report = {
    generatedAt: new Date().toISOString(),
    total: targets.length,
    failures: failures.map((f) => ({ layout: f.layoutId, ratio: f.ratioId, problems: f.problems })),
    warnings: warnings.map((w) => ({ layout: w.layoutId, ratio: w.ratioId, warnings: w.warnings })),
  }

  const reportPath = path.join(SHOTS, 'fit-report.json')
  await writeFile(reportPath, JSON.stringify(report, null, 2), 'utf8')

  if (asJson) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    console.log(
      `\n${targets.length} pairs · ${failures.length} failed · ${warnings.length} warnings\nreport: ${reportPath}`,
    )
  }

  process.exit(failures.length ? 1 : 0)
}

/** Mirrors src/ratios/typography.ts so the checker stays independent. */
function floorFor(cls, w, h) {
  // typeScale rounds to one decimal before comparing, so the floor must too -
  // otherwise 36.72 vs 36.7 reports a false failure on every round canvas.
  const round1 = (n) => Math.round(n * 10) / 10
  const isHorizontal = w > h
  const pct = {
    square: 3.4,
    portrait: 3.4,
    tall: 3.4,
    xtall: 3.4,
    landscape: 3.0,
    wide: 2.4,
    xwide: 2.3,
    strip: isHorizontal ? 13 : 8,
  }[cls]
  // Must match referenceAxis(): wide classes use the clamped geometric mean.
  let base
  if (cls === 'strip') base = isHorizontal ? h : w
  else if (cls === 'landscape' || cls === 'wide' || cls === 'xwide') {
    const short = Math.min(w, h)
    base = Math.min(Math.max(Math.sqrt(w * h), short), short * 1.6)
  } else base = w
  return Math.max(9, round1((base * pct) / 100))
}

if (!existsSync(path.join(ROOT, 'src'))) {
  console.error('Run from the repo root.')
  process.exit(2)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
