/**
 * Shared helpers for the browser check scripts.
 *
 * The left panel is a rail plus a collapsible panel: when it is folded only the rail
 * is rendered, so a selector like `[data-copy="title"]` finds nothing until a section
 * is opened. `window.__banner.render()` already writes state and the subscriber
 * rebuilds the panel, so opening a section needs no DOM clicking and no test-only
 * backdoor in the app.
 */

/** Open the left panel on a section. `view` is 'copy' | 'assets' | 'history'. */
export async function openLeft(page, view = 'copy') {
  await page.waitForFunction(() => Boolean(window.__banner?.poster()))
  await page.evaluate((v) => window.__banner.render({ leftCollapsed: false, leftView: v }), view)
  await page.waitForFunction(
    (v) => {
      const ws = document.getElementById('workspace')
      return ws?.dataset.left === 'expanded' && ws?.dataset.view === v
    },
    view,
    { timeout: 5000 },
  )
  await page.waitForTimeout(120)
}

/** Fold the panel again, for a test that asserts the collapsed state. */
export async function collapseLeft(page) {
  await page.evaluate(() => window.__banner.render({ leftCollapsed: true }))
  await page.waitForTimeout(120)
}

/**
 * The id of the first uploaded asset.
 *
 * Scripts used to read this from the tray's data attribute, which only exists while
 * the assets section is open. Reading state instead keeps a check that only cares
 * about "an image was ingested" independent of which panel is showing.
 */
export async function firstAssetId(page) {
  return page.evaluate(() => {
    const ids = Object.values(window.__banner.state().assets).filter(Boolean)
    return ids.length ? ids[0] : null
  })
}

/** How many assets the current document has bound to slots. */
export async function assetCount(page) {
  return page.evaluate(
    () => Object.values(window.__banner.state().assets).filter(Boolean).length,
  )
}
