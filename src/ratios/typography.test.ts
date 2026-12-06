import { describe, expect, it } from 'vitest'
import { bodyFloor, referenceAxis, typeScale, MIN_BODY_PX, MIN_LABEL_PX } from '../ratios/typography'
import type { Frame } from '../poster/types'
import { classify, isHorizontalFrame } from '../ratios/classify'

function frameOf(w: number, h: number): Frame {
  return {
    presetId: 'test',
    w,
    h,
    ratioClass: classify(w, h),
    isHorizontal: isHorizontalFrame(w, h),
  }
}

describe('type scale', () => {
  it('keeps body size constant across canvases of the same width and class', () => {
    // A 1080x1080 post and a 1080x4320 long image are read at the same width, so
    // the body text must not change size between them.
    const square = typeScale(frameOf(1080, 1080))
    const tall = typeScale(frameOf(1080, 4320))
    expect(tall.body).toBe(square.body)
  })

  it('scales the title with the reference axis', () => {
    const small = typeScale(frameOf(800, 800))
    const large = typeScale(frameOf(1080, 1080))
    expect(large.title).toBeGreaterThan(small.title)
  })

  it('gives a hero a sane title size, not a width-scaled monster', () => {
    // Width-relative scaling would put a 130px title on a 1920-wide hero; the
    // clamped geometric mean keeps it near 68px.
    const hero = typeScale(frameOf(1920, 1080))
    expect(hero.title).toBeGreaterThan(40)
    expect(hero.title).toBeLessThan(90)
  })

  it('keeps a WeChat cover legible without turning it into a hero', () => {
    const cover = typeScale(frameOf(900, 383))
    expect(cover.body).toBeGreaterThanOrEqual(9)
    expect(cover.body).toBeLessThan(30)
  })

  it('respects absolute floors', () => {
    for (const [w, h] of [
      [120, 600],
      [300, 250],
      [320, 50],
      [1080, 1440],
      [2560, 1080],
    ]) {
      const t = typeScale(frameOf(w, h))
      expect(t.body, `${w}x${h}`).toBeGreaterThanOrEqual(MIN_BODY_PX)
      expect(t.label, `${w}x${h}`).toBeGreaterThanOrEqual(MIN_LABEL_PX)
    }
  })

  it('makes numbers larger than the title', () => {
    const t = typeScale(frameOf(1080, 1080))
    expect(t.num).toBeGreaterThan(t.title)
  })

  it('orders sub > body > label', () => {
    const t = typeScale(frameOf(1080, 1440))
    expect(t.sub).toBeGreaterThan(t.body)
    expect(t.body).toBeGreaterThan(t.label)
  })

  it('never returns a zero or negative padding', () => {
    for (const [w, h] of [
      [120, 50],
      [160, 600],
      [2560, 1080],
    ]) {
      const t = typeScale(frameOf(w, h))
      expect(t.pad, `${w}x${h}`).toBeGreaterThan(0)
      expect(t.gap, `${w}x${h}`).toBeGreaterThan(0)
    }
  })
})

describe('reference axis', () => {
  it('uses width for tall and square canvases', () => {
    expect(referenceAxis(frameOf(1080, 1440))).toBe(1080)
    expect(referenceAxis(frameOf(1080, 1080))).toBe(1080)
  })

  it('clamps wide canvases to the short side times 1.6', () => {
    const axis = referenceAxis(frameOf(2560, 1080))
    expect(axis).toBeLessThanOrEqual(1080 * 1.6 + 0.5)
    expect(axis).toBeGreaterThanOrEqual(1080)
  })

  it('uses height for horizontal banners', () => {
    expect(referenceAxis(frameOf(728, 90))).toBe(90)
  })

  it('uses width for a narrow vertical banner', () => {
    expect(referenceAxis(frameOf(160, 600))).toBe(160)
  })
})

describe('bodyFloor', () => {
  it('matches the resolved body size', () => {
    for (const [w, h] of [
      [1080, 1080],
      [1080, 1920],
      [1920, 1080],
      [728, 90],
    ]) {
      const frame = frameOf(w, h)
      expect(bodyFloor(frame), `${w}x${h}`).toBe(typeScale(frame).body)
    }
  })
})
