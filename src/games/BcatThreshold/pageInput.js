// ── BCAT threshold: when a page's Continue counts ──────────────────────────
//
// Pure and node-testable (pageInput.test.mjs). Review item 10 (2026-11-19): Enter on a focused Continue button
// went straight through, so a participant who pressed Enter (or held it) could skip pages. The space bar is the
// pages' key (the window handler in BcatThreshold.jsx); a click counts only when it is a real pointer click.
//   - a click with detail 0 is one the browser made from the keyboard (Enter or Space on the focused button):
//     ignored. The space bar is handled once, by the window handler.
//   - nothing counts in the first MIN_PAGE_MS after the page appeared, so a double click or a key press meant for
//     the previous page cannot also continue this one.

export const MIN_PAGE_MS = 250

/** @param {{ detail: number, shownAt: number, now: number }} o  detail: the click event's (1 for the space bar) */
export function pageContinueAllowed({ detail, shownAt, now }) {
  if (!(detail > 0)) return false
  return now - shownAt >= MIN_PAGE_MS
}

/**
 * On the way to the trial screen: no text cursor (Norm, 2026-12-03: a blinking caret near the top left of the circle in
 * Part A test trials, Chrome, full screen). The stage's CSS (.bt-stage) already hides a caret and allows no selection;
 * this clears a selection left over from the page before (with caret browsing on, Chrome draws its caret at the
 * selection) and lets go of an element that still holds the focus. Safe for the task's keys: they are read on the
 * window (presenter.js), and an element's blur event does not bubble, so the window's blur listener does not hear it
 * and nothing is counted as leaving the window. Never throws.
 * @param {Document} [doc]
 */
export function clearStrayCaret(doc = globalThis.document) {
  if (!doc) return
  try { doc.getSelection?.()?.removeAllRanges() } catch { /* no selection to clear */ }
  const a = doc.activeElement
  if (a && a !== doc.body && a !== doc.documentElement && typeof a.blur === 'function') {
    try { a.blur() } catch { /* nothing holds the focus after all */ }
  }
}
