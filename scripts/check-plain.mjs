#!/usr/bin/env node
/**
 * Verify the three plain photo-background layouts.
 *
 * These exist because `fullbleed` and `duotone` both modify the picture - a scrim
 * in the first, a grayscale-plus-accent multiply in the second. The plain family
 * must leave the photograph untouched: no scrim, no tint, no veil, no decor layer
 * between the image and the type.
 *
 * What is actually asserted:
 *  1. All three alignments ship and each puts the copy column where it claims.
 *  2. The picture covers the whole canvas at `object-fit: cover`.
 *  3. No overlay layer sits between the media layer and the text layer.
 *  4. Nothing overflows on any canvas the family declares.
 *  5. The empty state is reachable: dashed well, visible pill, clickable - and the
 *     toolbar offers a persistent control once a picture is bound.
 */
import path from 'node:path'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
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

const PLAIN = [
  ['plain-left', 'left'],
  ['plain-right', 'right'],
  ['plain-center', 'center'],
]

// ---------------------------------------------------- 1. all three are registered
report.registered = await page.evaluate(() =>
  window.__banner
    .layouts()
    .filter((l) => l.id.startsWith('plain-'))
    .map((l) => ({ id: l.id, family: l.family, label: l.label })),
)
for (const [id] of PLAIN) {
  if (!report.registered.some((l) => l.id === id)) problems.push(`${id} is not registered`)
  const entry = report.registered.find((l) => l.id === id)
  if (entry && entry.family !== 'image') problems.push(`${id} is in family ${entry.family}`)
}

// ---------------------------------------------------- 2. fixture picture
mkdirSync(path.join(ROOT, '.fit-shots'), { recursive: true })
const pngPath = path.join(ROOT, '.fit-shots', 'plain-fixture.png')
if (!existsSync(pngPath)) {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 900
    c.height = 600
    const g = c.getContext('2d')
    const grad = g.createLinearGradient(0, 0, 900, 600)
    grad.addColorStop(0, '#123A6B')
    grad.addColorStop(1, '#9EC7E8')
    g.fillStyle = grad
    g.fillRect(0, 0, 900, 600)
    g.fillStyle = '#F2C14E'
    g.beginPath()
    g.arc(700, 180, 110, 0, Math.PI * 2)
    g.fill()
    return c.toDataURL('image/png')
  })
  writeFileSync(pngPath, Buffer.from(dataUrl.split(',')[1], 'base64'))
}

const chooser = page.waitForEvent('filechooser')
await page.locator('.stage__toolbar [data-act="upload-image"]').click()
await (await chooser).setFiles(pngPath)
await page.waitForTimeout(1800)
const assetId = await page.evaluate(() => window.__banner.assets()[0]?.id ?? null)
if (!assetId) problems.push('uploading the fixture did not add it to the brand kit')

// ---------------------------------------------------- 3. empty state is reachable
report.emptyState = {}
for (const [id] of PLAIN) {
  await page.evaluate(async (layout) => {
    const B = window.__banner
    B.applyRatio('sq1080')
    B.setLayout(layout)
    const next = { ...B.state().assets }
    delete next.hero
    B.render({ assets: next })
    await new Promise((r) => setTimeout(r, 400))
  }, id)
  report.emptyState[id] = await page.evaluate(() => {
    const poster = window.__banner.poster()
    const slot = poster.querySelector('[data-slot="hero"]')
    if (!slot) return { found: false }
    const r = slot.getBoundingClientRect()
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    const pill = getComputedStyle(slot, '::after')
    return {
      found: true,
      rootEmpty: poster.classList.contains('is-empty'),
      empty: slot.classList.contains('img-slot--empty'),
      box: [Math.round(r.width), Math.round(r.height)],
      topmostOwnsSlot: top ? top.closest('[data-slot]') === slot : false,
      pillContent: pill.content,
      pillVisible: pill.display !== 'none' && pill.content !== 'none',
      hasToolbarControl: Boolean(
        document.querySelector(`.stage__toolbar [data-slot-pick="hero"]`),
      ),
    }
  })
}
for (const [id, e] of Object.entries(report.emptyState)) {
  if (!e.found) {
    problems.push(`${id} has no hero well`)
    continue
  }
  if (!e.rootEmpty) problems.push(`${id} does not mark the poster root as empty`)
  if (!e.empty) problems.push(`${id} hero well is not in the empty state`)
  if (e.box[0] < 100 || e.box[1] < 100) {
    problems.push(`${id} empty well collapsed to ${e.box.join('x')}`)
  }
  if (!e.topmostOwnsSlot) problems.push(`${id} empty well is covered and unclickable`)
  // The in-canvas label is deliberately gone: the toolbar above the canvas names the
  // slot in both states, so a second floating label only covered the artwork. The
  // toolbar control is now the sole in-canvas affordance, so it is required.
  if (e.pillVisible) {
    problems.push(`${id} still draws an in-canvas label over the artwork (${e.pillContent})`)
  }
  if (!e.hasToolbarControl) problems.push(`${id} offers no toolbar control for the picture`)
}

// ---------------------------------------------------- 3b. the logo well must not read as a button
// With 显示图位 on, an empty logo well renders over the photograph. The shared empty
// style fills it with the pale accent tint, which on a dark photo looks exactly like
// a stray button sitting in the corner - it was reported as "the background switch
// button is still there". The outline is the affordance; the fill is not.
report.logoWells = {}
for (const [id] of PLAIN) {
  await page.evaluate(async (layout) => {
    const B = window.__banner
    B.applyRatio('wc235')
    B.setLayout(layout)
    B.render({ showSlots: true })
    await new Promise((r) => setTimeout(r, 350))
  }, id)
  report.logoWells[id] = await page.evaluate(() => {
    const logo = window.__banner.poster().querySelector('[data-slot="logo"]')
    if (!logo) return { found: false }
    const cs = getComputedStyle(logo)
    return {
      found: true,
      bg: cs.backgroundColor,
      borderStyle: cs.borderTopStyle,
      borderColor: cs.borderTopColor,
      width: Math.round(logo.getBoundingClientRect().width),
    }
  })
}
for (const [id, w] of Object.entries(report.logoWells)) {
  if (!w.found) {
    problems.push(`${id} renders no logo well with slots shown`)
    continue
  }
  // Transparent means "no fill". Anything opaque is the pale accent block.
  if (!/rgba?\(0, 0, 0, 0\)|transparent/.test(w.bg)) {
    problems.push(`${id} empty logo well is filled with ${w.bg} and reads as a button`)
  }
  if (w.borderStyle !== 'dashed') problems.push(`${id} empty logo well lost its dashed outline`)
}

// ---------------------------------------------------- 4. filled state per canvas
report.filled = []
const CANVASES = ['wc235', 'sq1080', 'story916', 'hero169', 'xhs34']
for (const [id, align] of PLAIN) {
  for (const ratio of CANVASES) {
    const info = await page.evaluate(
      async ({ layout, ratio, assetId }) => {
        const B = window.__banner
        B.applyRatio(ratio)
        B.setLayout(layout)
        // Explicit: `render()` merges into the previous state, so an earlier check
        // that turned slot outlines on would leave an empty logo well in the markup
        // and the overlay check would flag it as a layer.
        B.render({ assets: { ...B.state().assets, hero: assetId }, showSlots: false })
        await new Promise((r) => setTimeout(r, 350))
        const poster = B.poster()
        const col = poster.querySelector('.pl-col')
        const media = poster.querySelector('.pl-media')
        const img = poster.querySelector('.pl-media img')
        if (!col || !media) return { error: 'structure missing' }
        const pr = poster.getBoundingClientRect()
        const scale = poster.clientHeight / (pr.height || 1)
        const cr = col.getBoundingClientRect()
        const mr = media.getBoundingClientRect()

        // Anything that is not the media layer, the text layer, or a logo well is
        // an overlay. The whole point of this family is that the list stays empty.
        const overlays = Array.from(poster.children)
          .filter(
            (el) =>
              !el.classList.contains('pl-media') &&
              !el.classList.contains('pl-body') &&
              !el.querySelector('[class*="img-slot"]'),
          )
          .map((el) => el.className)
        // Pseudo-element layers on the media box would also cover the photo.
        const mediaAfter = getComputedStyle(media, '::after')
        const mediaBefore = getComputedStyle(media, '::before')

        return {
          textAlign: getComputedStyle(col).textAlign,
          leftPct: Math.round((((cr.left - pr.left) * scale) / poster.clientWidth) * 100),
          rightPct: Math.round((((cr.right - pr.left) * scale) / poster.clientWidth) * 100),
          coversWidth: Math.round(mr.width * scale) >= poster.clientWidth - 2,
          coversHeight: Math.round(mr.height * scale) >= poster.clientHeight - 2,
          objectFit: img ? getComputedStyle(img).objectFit : null,
          imgFilter: img ? getComputedStyle(img).filter : null,
          overlays,
          mediaPseudo: [
            mediaBefore.content !== 'none' ? 'before' : '',
            mediaAfter.content !== 'none' ? 'after' : '',
          ].filter(Boolean),
          overflowY: poster.scrollHeight - poster.clientHeight,
          overflowX: poster.scrollWidth - poster.clientWidth,
          rootEmpty: poster.classList.contains('is-empty'),
        }
      },
      { layout: id, ratio, assetId },
    )
    report.filled.push({ layout: id, ratio, align, ...info })
  }
}

for (const f of report.filled) {
  const tag = `${f.layout}/${f.ratio}`
  if (f.error) {
    problems.push(`${tag}: ${f.error}`)
    continue
  }
  if (f.textAlign !== f.align) problems.push(`${tag} text-align is ${f.textAlign}`)
  // The copy column must sit in the half it claims.
  if (f.align === 'left' && f.leftPct > 12) problems.push(`${tag} copy starts at ${f.leftPct}%`)
  if (f.align === 'right' && f.rightPct < 88) problems.push(`${tag} copy ends at ${f.rightPct}%`)
  if (f.align === 'center') {
    const mid = (f.leftPct + f.rightPct) / 2
    if (Math.abs(mid - 50) > 4) problems.push(`${tag} copy centre is at ${mid}%`)
  }
  if (!f.coversWidth || !f.coversHeight) problems.push(`${tag} picture does not fill the canvas`)
  if (f.objectFit !== 'cover') problems.push(`${tag} object-fit is ${f.objectFit}`)
  // The photo must arrive unmodified: no grayscale, no tint filter.
  if (f.imgFilter && f.imgFilter !== 'none') problems.push(`${tag} picture is filtered (${f.imgFilter})`)
  if (f.overlays.length) problems.push(`${tag} has overlay layers: ${f.overlays.join(',')}`)
  if (f.mediaPseudo.length) problems.push(`${tag} has pseudo layers: ${f.mediaPseudo.join(',')}`)
  if (f.overflowY > 1) problems.push(`${tag} overflows vertically by ${f.overflowY}px`)
  if (f.overflowX > 1) problems.push(`${tag} overflows horizontally by ${f.overflowX}px`)
  if (f.rootEmpty) problems.push(`${tag} still marked empty with a picture bound`)
}

// ---------------------------------------------------- 4a. extra inset on the copy side
// Left- and right-aligned variants carry a little more breathing room on the side
// the copy sits against. Expressed as a share of the body size rather than a fixed
// 10px, so it stays optically even across canvases. The opposite side must not move,
// and the centred variant must stay symmetric.
report.insets = {}
for (const [id, align] of PLAIN) {
  await page.evaluate(async (layout) => {
    window.__banner.applyRatio('wc235')
    window.__banner.setLayout(layout)
    await new Promise((r) => setTimeout(r, 320))
  }, id)
  const m = await page.evaluate(() => {
    const poster = window.__banner.poster()
    const body = poster.querySelector('.pl-body')
    const cs = getComputedStyle(body)
    const root = getComputedStyle(poster)
    return {
      pad: parseFloat(root.getPropertyValue('--pad')),
      fsBody: parseFloat(root.getPropertyValue('--fs-body')),
      left: parseFloat(cs.paddingLeft),
      right: parseFloat(cs.paddingRight),
    }
  })
  report.insets[id] = {
    pad: m.pad,
    left: Math.round((m.left - m.pad) * 10) / 10,
    right: Math.round((m.right - m.pad) * 10) / 10,
  }
  const extraLeft = m.left - m.pad
  const extraRight = m.right - m.pad
  if (align === 'left') {
    if (extraLeft < m.fsBody * 0.4) {
      problems.push(`${id}: extra left inset is only ${extraLeft.toFixed(1)}px`)
    }
    if (Math.abs(extraRight) > 0.5) problems.push(`${id}: right inset moved by ${extraRight.toFixed(1)}px`)
  }
  if (align === 'right') {
    if (extraRight < m.fsBody * 0.4) {
      problems.push(`${id}: extra right inset is only ${extraRight.toFixed(1)}px`)
    }
    if (Math.abs(extraLeft) > 0.5) problems.push(`${id}: left inset moved by ${extraLeft.toFixed(1)}px`)
  }
  if (align === 'center') {
    if (Math.abs(extraLeft) > 0.5 || Math.abs(extraRight) > 0.5) {
      problems.push(`${id}: centred variant is no longer symmetric`)
    }
  }
}

// ---------------------------------------------------- 4b. no stray band, with slots shown
// The reported bug appeared only in the editor, never in an export: every logo well
// was emitted with `style="class="x-logo""` (markup passed as the style argument), so
// the class never applied. The well then stopped being absolutely positioned and
// became an ordinary grid child - a full-width band across the bottom of the canvas.
// Exports never render optional wells, so the file looked fine while the preview did
// not. Checked with slot outlines ON, which is the only state that renders them.
report.bandCheck = []
for (const [id] of PLAIN) {
  for (const ratio of ['wc235', 'sq1080']) {
    const info = await page.evaluate(
      async ({ layout, ratio, assetId }) => {
        const B = window.__banner
        B.applyRatio(ratio)
        B.setLayout(layout)
        B.render({ assets: { ...B.state().assets, hero: assetId }, showSlots: true })
        await new Promise((r) => setTimeout(r, 350))
        const poster = B.poster()
        const pr = poster.getBoundingClientRect()
        const scale = poster.clientHeight / pr.height
        const logo = poster.querySelector('.img-slot--logo')

        // Any *logo* well wider than the canvas that still participates in flow is a
        // band. The hero well is excluded on purpose: it fills `.pl-media`, which is
        // absolutely positioned and spans the canvas, so it is supposed to be 100%
        // wide. The text layer is excluded for the same reason - it is what centres
        // the copy. Only wells that should have been taken out of flow are checked.
        const bands = Array.from(poster.querySelectorAll('.img-slot--logo'))
          .filter((el) => {
            const pos = getComputedStyle(el).position
            if (pos === 'absolute' || pos === 'fixed') return false
            const r = el.getBoundingClientRect()
            return (
              Math.round(r.width * scale) > poster.clientWidth * 0.9 && r.height * scale > 2
            )
          })
          .map((el) => el.className)

        // The CTA must size to its label, not to the column: a grid parent stretches
        // its children by default, which turned the button into a full-width bar.
        const cta = poster.querySelector('.t-cta')
        const col = poster.querySelector('.pl-col')
        const ctaFills = cta && col
          ? cta.getBoundingClientRect().width >= col.getBoundingClientRect().width - 1
          : false

        return {
          logoPosition: logo ? getComputedStyle(logo).position : null,
          logoStyle: logo?.getAttribute('style') ?? null,
          logoClasses: logo?.className ?? null,
          bands,
          ctaFills,
        }
      },
      { layout: id, ratio, assetId },
    )
    const tag = `${id}/${ratio}`
    report.bandCheck.push({ tag, ...info })
    if (info.logoStyle?.includes('class=')) problems.push(`${tag}: style attribute holds markup`)
    if (info.logoPosition !== 'absolute') {
      problems.push(`${tag}: logo well is ${info.logoPosition}, expected absolute`)
    }
    if (!info.logoClasses?.includes('pl-logo')) {
      problems.push(`${tag}: logo well never received its class`)
    }
    if (info.bands.length) problems.push(`${tag}: flow band ${info.bands.join(',')}`)
    if (info.ctaFills) problems.push(`${tag}: CTA stretched to the full column width`)
  }
}

// Restore the default so the later checks start from a clean state.
await page.evaluate(() => window.__banner.render({ showSlots: false }))
await page.waitForTimeout(200)

// ---------------------------------------------------- 5. switching still possible
report.switch = await page.evaluate(async (assetId) => {
  const B = window.__banner
  B.setLayout('plain-right')
  await new Promise((r) => setTimeout(r, 300))
  const btn = document.querySelector('.stage__toolbar [data-slot-pick="hero"]')
  if (!btn) return { hasButton: false }
  btn.click()
  await new Promise((r) => setTimeout(r, 350))
  const drawer = document.getElementById('drawer')
  const result = {
    hasButton: true,
    markedSet: btn.classList.contains('stage__slot--set'),
    drawerOpen: !drawer.hidden,
    items: drawer.querySelectorAll('[data-pick]').length,
    marked: drawer.querySelectorAll('.picker__item--on').length,
    hasClear: Boolean(drawer.querySelector('[data-act="clear-slot"]')),
    bound: B.state().assets.hero === assetId,
  }
  document.querySelector('[data-act="close-drawer"]')?.click()
  return result
}, assetId)
if (!report.switch.hasButton) problems.push('no toolbar control after binding a picture')
if (report.switch.hasButton) {
  if (!report.switch.markedSet) problems.push('the toolbar control does not show the bound state')
  if (!report.switch.drawerOpen) problems.push('the toolbar control cannot reopen the picker')
  if (report.switch.marked !== 1) problems.push('the current picture is not marked in the picker')
  if (!report.switch.hasClear) problems.push('the picker offers no way to clear the slot')
}

await browser.close()

if (problems.length) {
  console.log('FAIL')
  for (const p of problems) console.log(`  - ${p}`)
  console.log('\nreport:', JSON.stringify(report, null, 2))
  process.exit(1)
}
console.log('PASS')
console.log(
  JSON.stringify(
    {
      registered: report.registered.map((r) => r.id),
      insets: report.insets,
      logoWells: report.logoWells,
      emptyState: Object.fromEntries(
        Object.entries(report.emptyState).map(([k, v]) => [
          k,
          { box: v.box, inCanvasLabel: v.pillVisible },
        ]),
      ),
      filled: report.filled.map((f) => ({
        id: `${f.layout}/${f.ratio}`,
        align: f.textAlign,
        col: [f.leftPct, f.rightPct],
        overlays: f.overlays.length + f.mediaPseudo.length,
      })),
      switch: report.switch,
    },
    null,
    2,
  ),
)
