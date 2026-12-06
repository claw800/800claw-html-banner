import type { Theme } from '../poster/types'
import warm from './default/warm.json'
import plain from './default/plain.json'
import fresh from './default/fresh.json'
import cute from './default/cute.json'
import tech from './default/tech.json'
import chalkboard from './extended/chalkboard.json'
import handdrawn from './extended/handdrawn.json'
import organic from './extended/organic.json'
import guochao from './extended/guochao.json'
import retro from './extended/retro.json'
import memphis from './extended/memphis.json'
import pixel from './extended/pixel.json'
import cyberpunk from './extended/cyberpunk.json'
import magazine from './extended/magazine.json'
import luxegray from './extended/luxegray.json'
import luxmetal from './extended/luxmetal.json'
import medical from './extended/medical.json'
import industrial from './extended/industrial.json'
import business from './extended/business.json'
import govformal from './extended/govformal.json'

/**
 * Order matters and lives in the data (`order`), not in this array: it encodes
 * teaching-scene fit, not the alphabet. Mirrors the weekly-report theme catalog
 * so the Chinese names and ordering stay familiar.
 */
export const THEMES: Theme[] = (
  [
    warm,
    plain,
    fresh,
    cute,
    tech,
    chalkboard,
    handdrawn,
    organic,
    guochao,
    retro,
    memphis,
    pixel,
    cyberpunk,
    magazine,
    luxegray,
    luxmetal,
    medical,
    industrial,
    business,
    govformal,
  ] as unknown as Theme[]
).sort((a, b) => a.order - b.order)

export const DEFAULT_THEME_ID = 'warm'

export function findTheme(id: string, extra: Theme[] = []): Theme {
  return (
    extra.find((t) => t.id === id) ??
    THEMES.find((t) => t.id === id) ??
    (THEMES.find((t) => t.id === DEFAULT_THEME_ID) as Theme)
  )
}

export function defaultThemes(): Theme[] {
  return THEMES.filter((t) => t.tier === 'default')
}

export function extendedThemes(): Theme[] {
  return THEMES.filter((t) => t.tier === 'extended')
}
