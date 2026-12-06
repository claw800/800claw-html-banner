#!/usr/bin/env node
/** Validate all shipped themes against the contrast and weight rules. */
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const THEMES = path.join(ROOT, 'src', 'themes')

const MIN_BODY = 4.5
const MIN_ON_ACCENT = 3
const WEIGHT_RANGE = [400, 700]

function hexToRgb(v) {
  const t = v.trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]{6}$/.test(t)) throw new Error(`bad hex ${v}`)
  return [0, 2, 4].map((i) => parseInt(t.slice(i, i + 2), 16))
}
function lum(v) {
  const ch = (raw) => {
    const s = raw / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const [r, g, b] = hexToRgb(v).map(ch)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(fg, bg) {
  const a = lum(fg)
  const b = lum(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

async function collect(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...(await collect(full)))
    else if (entry.name.endsWith('.json')) out.push(full)
  }
  return out
}

const files = await collect(THEMES)
let failed = 0
const rows = []

for (const file of files.sort()) {
  const theme = JSON.parse(await readFile(file, 'utf8'))
  const name = path.basename(file, '.json')
  const problems = []

  if (theme.id !== name) problems.push(`id (${theme.id}) != filename (${name})`)

  const body = contrast(theme.tokens.ink, theme.tokens.paper)
  if (body < MIN_BODY) problems.push(`body ${body.toFixed(2)}:1 < ${MIN_BODY}`)

  const onAccent = contrast(theme.tokens.accent_on, theme.tokens.accent)
  if (onAccent < MIN_ON_ACCENT) problems.push(`accent_on ${onAccent.toFixed(2)}:1 < ${MIN_ON_ACCENT}`)

  for (const key of ['display_weight', 'num_weight']) {
    const w = theme.type[key]
    if (!Number.isInteger(w) || w < WEIGHT_RANGE[0] || w > WEIGHT_RANGE[1]) {
      problems.push(`${key} ${w} outside ${WEIGHT_RANGE[0]}-${WEIGHT_RANGE[1]}`)
    }
  }

  if (problems.length) {
    failed += 1
    console.log(`FAIL  ${name}`)
    for (const p of problems) console.log(`      ${p}`)
  } else {
    rows.push({ name, body })
    console.log(`ok    ${name.padEnd(12)} body ${body.toFixed(2)}:1  on-accent ${onAccent.toFixed(2)}:1`)
  }
}

const lowest = rows.sort((a, b) => a.body - b.body)[0]
console.log(`\n${files.length} themes · ${failed} failed`)
if (lowest) console.log(`lowest body contrast: ${lowest.name} at ${lowest.body.toFixed(2)}:1`)
process.exit(failed ? 1 : 0)
