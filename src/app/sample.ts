import type { CopyModel } from '../poster/types'

/** Sensible demo copy so a cold open already shows a usable poster. */
export const SAMPLE_COPY: CopyModel = {
  eyebrow: '2026 秋季新品',
  title: '把每一天\n过成一件小事',
  subtitle: '轻量记录本 · 三色可选',
  body: '一页一天，写下当下最想留住的那句话。纸张够厚，钢笔不洇，翻一整年也不散页。',
  bullets: ['180 天不脱页', '100g 米白纸', '三色可选'],
  data: [
    { value: '180', label: '页数' },
    { value: '100g', label: '纸张克重' },
    { value: '3', label: '配色' },
  ],
  cta: '立即购买',
  footer: '800claw · 记录系列',
  price: { currency: '¥', value: '59', unit: '', was: '89' },
  date: '11.28 20:00',
}

export function emptyCopy(): CopyModel {
  return {
    eyebrow: '',
    title: '',
    subtitle: '',
    body: '',
    bullets: [],
    data: [],
    cta: '',
    footer: '',
    price: { currency: '¥', value: '', unit: '', was: '' },
    date: '',
  }
}

export function cloneCopy(copy: CopyModel): CopyModel {
  return {
    ...copy,
    bullets: [...copy.bullets],
    data: copy.data.map((d) => ({ ...d })),
    price: { ...copy.price },
  }
}
