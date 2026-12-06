import { LAYOUTS } from '../registry'

/**
 * Layout CSS is authored as a string on each module, so it must be mounted once.
 *
 * Keeping the CSS next to the markup it describes is what lets a layout be read
 * top to bottom, but it means nothing applies until this runs. Without it every
 * layout renders as an unstyled stack of blocks - which is exactly the failure
 * this function exists to prevent.
 *
 * Variants that differ only in one class (the three plain-photo alignments) share
 * their stylesheet on purpose, so the same block arrives several times. Identical
 * blocks are mounted once: duplicate rules cost parse time and make the stylesheet
 * harder to read for no benefit.
 */
const STYLE_ID = 'layout-styles'

export function mountLayoutStyles(): void {
  if (typeof document === 'undefined') return
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (!el) {
    el = document.createElement('style')
    el.id = STYLE_ID
    document.head.appendChild(el)
  }
  if (el.dataset.mounted === 'true') return
  const unique = [...new Set(LAYOUTS.map((l) => l.css.trim()))]
  el.textContent = unique.join('\n\n')
  el.dataset.mounted = 'true'
}
