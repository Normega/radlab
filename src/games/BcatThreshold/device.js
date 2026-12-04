// ── BCAT threshold: device check ────────────────────────────────────────────
//
// Pure and node-testable (device.test.mjs); readDeviceEnv() is the only part that touches the browser.
// The rule is the test build's (6_online_pilot/js/app.js, deviceProblem): no phones or tablets, a screen of
// at least 800 x 500. A physical keyboard cannot be detected; the texts ask for one and the practice needs
// it (W, S and the arrow keys). One addition: iPadOS Safari reports a Mac user agent, so a "Mac" with a
// multi-touch screen counts as a tablet.
//
// Touch only (pre-launch review, 2026-12-03): a device counts as touch-only when it has a touch screen and NO fine
// pointer at all, `(any-pointer: fine)`, not when its primary pointer is coarse, `(pointer: fine)`. A touch-screen
// laptop can report its touch screen as the primary pointer while its trackpad or mouse is right there; read by the
// primary pointer alone it was refused as a tablet. A phone has no fine pointer, and its user agent says so anyway.
// A tablet with a trackpad attached does have a fine pointer, and whether it also has a keyboard cannot be known, so
// a tablet is refused by its user agent (Android, iPad), and an iPad that reports a Mac by its touch points, whatever
// pointer it has: no Mac has a touch screen.

export const MIN_SCREEN = Object.freeze({ w: 800, h: 500 })

/**
 * @param {{ userAgent?: string, uaDataMobile?: boolean, hasTouch?: boolean, finePointer?: boolean,
 *           maxTouchPoints?: number, screenW?: number, screenH?: number }} env
 * @returns {null | 'mobile' | 'small_screen'}
 */
export function deviceProblem(env, min = MIN_SCREEN) {
  const ua = String(env.userAgent || '')
  const mobileUa = !!env.uaDataMobile || /Mobi|Android|iPhone|iPad|iPod/i.test(ua)
  const touchOnly = !!env.hasTouch && !env.finePointer   // finePointer: ANY fine pointer (readDeviceEnv)
  const iPadAsMac = /Macintosh/.test(ua) && Number(env.maxTouchPoints) > 1
  if (mobileUa || touchOnly || iPadAsMac) return 'mobile'
  if (Number(env.screenW) < min.w || Number(env.screenH) < min.h) return 'small_screen'
  return null
}

/** The facts deviceProblem needs, read from this browser. finePointer: any input is a fine pointer (`any-pointer`,
 *  or the primary `pointer` for a browser that does not know any-pointer); no matchMedia at all counts as fine. */
export function readDeviceEnv(w = globalThis.window) {
  const nav = w.navigator || {}
  const fine = typeof w.matchMedia === 'function'
    ? w.matchMedia('(any-pointer: fine)').matches || w.matchMedia('(pointer: fine)').matches
    : true
  return {
    userAgent: nav.userAgent || '',
    uaDataMobile: !!(nav.userAgentData && nav.userAgentData.mobile),
    hasTouch: 'ontouchstart' in w,
    finePointer: fine,
    maxTouchPoints: Number(nav.maxTouchPoints) || 0,
    screenW: w.screen ? w.screen.width : 0,
    screenH: w.screen ? w.screen.height : 0,
  }
}
