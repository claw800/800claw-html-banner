let sink: ((missing: string[]) => void) | null = null

export function setFontWarningSink(fn: (missing: string[]) => void): void {
  sink = fn
}

/**
 * Probe each family at a couple of weights. `document.fonts.check` only answers
 * for fonts the document has actually loaded, so we ask for a string that forces
 * a load attempt; a missing family resolves to a fallback and reports false.
 *
 * This is advisory only - the poster always renders, just with the fallback
 * chain from base.css - so a failure never blocks the tool.
 */
export function verifyFonts(families: string[]): string[] {
  const missing: string[] = []
  for (const family of families) {
    const ok = [400, 500, 600].some((weight) =>
      document.fonts.check(`${weight} 16px "${family}"`, '中文Aa1'),
    )
    if (!ok) missing.push(family)
  }
  if (missing.length && sink) sink(missing)
  return missing
}

/** Wait for pending font loads before an export so text is never boxed. */
export async function ensureFontsReady(): Promise<void> {
  try {
    await document.fonts.ready
  } catch {
    // Non-fatal: export proceeds with whatever has loaded.
  }
}
