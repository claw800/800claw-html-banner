#!/usr/bin/env node
/**
 * Export fidelity spike.
 *
 * Renders a deliberately hard poster (gradient background, gradient CTA, rounded
 * corners, pseudo-element decor, pseudo-content, mixed custom fonts, and a bound
 * PNG) twice:
 *   A - modern-screenshot domToCanvas (the in-browser export path)
 *   B - Chromium's own compositor via page.screenshot (ground truth)
 * then compares them pixel by pixel.
 *
 * The point is to know, with numbers, whether the in-browser export can be the
 * primary path or whether the CDP path must take over.
 *
 * Usage: node scripts/spike-export.mjs
 */
import path from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { unlockEditor } from './lib/unlock-editor.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, '.fit-shots')
const CHROMES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
]

const W = 720
const H = 900

const { chromium } = await import('playwright')
const exe = CHROMES.find((p) => existsSync(p))
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) })
const page = await browser.newPage({ viewport: { width: W + 80, height: H + 80 } })
await unlockEditor(page)
await page.goto(process.env.BANNER_URL ?? 'http://127.0.0.1:5411/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => Boolean(window.__banner?.poster()))
await mkdir(OUT, { recursive: true })

// A PNG with alpha, generated in-page, so the asset path is exercised for real.
const probe = await page.evaluate(async ({ W, H }) => {
  // Build a small alpha PNG (a soft orange disc) as a data URL.
  const c = document.createElement('canvas')
  c.width = 240
  c.height = 240
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(120, 120, 10, 120, 120, 118)
  grad.addColorStop(0, 'rgba(255,160,60,1)')
  grad.addColorStop(1, 'rgba(255,106,0,0.15)')
  g.fillStyle = grad
  g.beginPath()
  g.arc(120, 120, 118, 0, Math.PI * 2)
  g.fill()
  const dataUrl = c.toDataURL('image/png')

  const host = document.createElement('div')
  host.id = 'spike-host'
  host.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;z-index:99999`

  const poster = document.createElement('article')
  poster.id = 'spike'
  poster.style.cssText = [
    `width:${W}px`,
    `height:${H}px`,
    'position:relative',
    'overflow:hidden',
    'font-family:"Noto Sans SC","Microsoft YaHei",sans-serif',
    'background:linear-gradient(128deg,#FFF3E6 0%,#FFE2C8 42%,#FFC9A0 100%)',
    'border-radius:22px',
    'isolation:isolate',
  ].join(';')

  // Decor via pseudo elements.
  const style = document.createElement('style')
  style.textContent = `
    #spike::before{content:'';position:absolute;inset:0;background-image:linear-gradient(to right,rgba(0,0,0,.06) 1px,transparent 1px),linear-gradient(to bottom,rgba(0,0,0,.06) 1px,transparent 1px);background-size:36px 36px;opacity:.5}
    #spike::after{content:'';position:absolute;width:340px;height:340px;right:-90px;bottom:-110px;border-radius:50%;background:radial-gradient(circle,rgba(199,70,0,.22),transparent 68%)}
    #spike h1{margin:0;font-size:58px;line-height:1.06;font-weight:600;letter-spacing:.02em;color:#2B2318;font-family:"HarmonyOS Sans SC","Noto Sans SC",sans-serif}
    #spike .chip{display:inline-block;padding:8px 16px;border-radius:999px;background:#C74600;color:#fff;font-size:20px;font-weight:600;box-shadow:0 6px 18px rgba(199,70,0,.32)}
    #spike .glass{backdrop-filter:blur(6px);background:rgba(255,255,255,.55);border:1px solid rgba(255,255,255,.7);border-radius:18px;padding:16px 20px;font-size:19px;color:#4A3B2A}
    #spike .serif{font-family:"Noto Serif SC",serif;font-size:24px;color:#5A4632}
  `
  document.head.appendChild(style)

  poster.innerHTML = `
    <div style="position:relative;z-index:2;padding:52px 48px;display:grid;gap:22px">
      <div style="font-size:17px;letter-spacing:.14em;color:#8A6A4A;font-weight:600">FIDELITY SPIKE · 保真探针</div>
      <h1>渐变 · 圆角<br>伪元素 · 混合字体</h1>
      <div class="serif">思源宋体：一层薄雾落在纸面上。</div>
      <div class="glass">玻璃拟态块：半透明 + 描边 + 模糊</div>
      <div><span class="chip">饱和按钮</span></div>
      <img src="${dataUrl}" width="168" height="168" style="display:block;border-radius:12px" />
      <div style="height:1px;background:repeating-linear-gradient(to right,#C74600 0 8px,transparent 8px 16px)"></div>
    </div>`
  host.appendChild(poster)
  document.body.appendChild(host)

  await document.fonts.ready
  return { ok: true }
}, { W, H })

if (!probe.ok) throw new Error('spike setup failed')

// A: the app's real export path, called through its own module graph so the
// result matches what users actually get from the Export button.
const aData = await page.evaluate(async ({ W, H }) => {
  const poster = document.getElementById('spike')
  // The app exposes exportPng through the same bundler graph the UI uses.
  const blob = await window.__banner.exportElement(poster, W, H, 1)
  return await new Promise((res) => {
    const reader = new FileReader()
    reader.onload = () => res(String(reader.result))
    reader.readAsDataURL(blob)
  })
}, { W, H })

// B: Chromium compositor, ground truth.
const bBuf = await page.locator('#spike').screenshot({ type: 'png' })

await writeFile(path.join(OUT, 'spike-modern.png'), Buffer.from(aData.split(',')[1], 'base64'))
await writeFile(path.join(OUT, 'spike-cdp.png'), bBuf)

// Compare in-page: decode both, count differing pixels.
const bData = `data:image/png;base64,${bBuf.toString('base64')}`
const diff = await page.evaluate(
  async ({ a, b, W, H }) => {
    const load = (src) =>
      new Promise((res, rej) => {
        const img = new Image()
        img.onload = () => res(img)
        img.onerror = rej
        img.src = src
      })
    const [ia, ib] = await Promise.all([load(a), load(b)])
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d', { willReadFrequently: true })

    ctx.drawImage(ia, 0, 0, W, H)
    const da = ctx.getImageData(0, 0, W, H).data
    ctx.clearRect(0, 0, W, H)
    ctx.drawImage(ib, 0, 0, W, H)
    const db = ctx.getImageData(0, 0, W, H).data

    let sum = 0
    let max = 0
    let over2 = 0
    const total = W * H
    for (let i = 0; i < da.length; i += 4) {
      const d =
        (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3
      sum += d
      if (d > max) max = d
      if (d > 2) over2 += 1
    }
    return { mean: sum / total, max, pctOver2: (over2 / total) * 100, total }
  },
  { a: aData, b: bData, W, H },
)

const verdict = diff.mean < 2 && diff.pctOver2 < 2 ? 'PASS' : 'FAIL'
const report = {
  generatedAt: new Date().toISOString(),
  canvas: `${W}x${H}`,
  pathA: 'modern-screenshot domToCanvas (in-browser)',
  pathB: 'Chromium page.screenshot (ground truth)',
  meanAbsDiff: Math.round(diff.mean * 1000) / 1000,
  maxAbsDiff: Math.round(diff.max * 1000) / 1000,
  pctPixelsOver2: Math.round(diff.pctOver2 * 100) / 100,
  verdict,
}

await writeFile(path.join(OUT, 'export-spike.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
await browser.close()
process.exit(verdict === 'PASS' ? 0 : 1)
