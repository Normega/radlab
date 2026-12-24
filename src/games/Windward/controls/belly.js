// Hands-free: the phone lies on the belly and its motion sensor feels it tilt as the
// breath comes and goes. Experimental. Which way it tilts depends on the person and on
// how the phone lies, so it is taught first: a finger is held on the glass through
// three in-breaths. No sensor on one phone is promised to behave like another's.
//
// Blind spots: heartbeats move a belly as well, so the signal is averaged over about
// one of them, which also hides pauses shorter than that; a chest that moves in place
// of the belly gives nothing to read; any shift of the body looks like breath.

import { createFlow } from './flow.js'
import { createTurns } from './turns.js'

export const BELLY = {
  smooth: 800,                                         // ms averaged, half of it still to come
  turns: { turn: 0.3, near: 0.08, still: 700 },        // shares of a taught breath
  teach: 3,                                            // in-breaths to teach with
  minHold: 700,
  agree: 0.6,                                          // how alike the taught breaths must be
  jolt: 2.5,                                           // breaths' worth of movement: the phone was moved
}
const LAG_MS = 2000
const NOTHING_MS = 12000                               // with no breath felt, something is wrong

const minus = (a, b) => a.map((v, i) => v - b[i])
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0)
const size = (a) => Math.sqrt(dot(a, a))
const mean = (list) => list[0].map((_, i) => list.reduce((sum, a) => sum + a[i], 0) / list.length)

// samples: [{ t, a: [x, y, z] }] with gravity left in; holds: [{ from, to }]
// -> { axis, zero } so that dot(a - zero, axis) goes 0 to 1 over an in-breath, or
//    { why }: 'few' held too little · 'still' nothing moved · 'mixed' no two alike
export function learn(samples, holds) {
  const near = (t) => samples.filter((s) => Math.abs(s.t - t) <= 200).map((s) => s.a)
  const rises = holds.filter((h) => h.to - h.from >= BELLY.minHold)
    .map((h) => ({ a: near(h.from), b: near(h.to) }))
    .filter(({ a, b }) => a.length > 2 && b.length > 2)
    .map(({ a, b }) => ({ zero: mean(a), rise: minus(mean(b), mean(a)) }))
  if (rises.length < BELLY.teach) return { why: 'few' }
  const rise = mean(rises.map((r) => r.rise))
  const reach = size(rise)
  if (reach < 0.03) return { why: 'still' }
  const alike = rises.every((r) => dot(r.rise, rise) / (size(r.rise) * reach) >= BELLY.agree)
  if (!alike) return { why: 'mixed' }
  return { axis: rise.map((v) => v / reach ** 2), zero: mean(rises.map((r) => r.zero)), reach }
}

export function createBelly(round) {
  const flow = createFlow(round, { lag: LAG_MS })
  let quiet = null                                     // since the last turn was felt
  const turns = createTurns(BELLY.turns, (type, pad, at) => { quiet = null; flow[type](pad, at) })
  let raw = []
  let lost = 0                                         // times the phone was moved
  let x = 0
  flow.belly = {
    get x() { return x },
    get lost() { return lost },
    // x: 0 at the bottom of a taught breath, 1 at the top
    feel(t, value) {
      if (raw.length && t <= raw.at(-1).t) return
      raw.push({ t, x: value })
      while (raw[0].t < t - BELLY.smooth) raw.shift()
      if (t - raw[0].t < BELLY.smooth * 0.8) return
      x = raw.reduce((sum, p) => sum + p.x, 0) / raw.length
      if (Math.abs(value - x) > BELLY.jolt) {
        lost++
        raw = []
        turns.clear()
        flow.letGo('moved', t)
        flow.tell('hold')
        return
      }
      turns.add((raw[0].t + t) / 2, x)
      quiet ??= t
      if (t - quiet >= NOTHING_MS) { quiet = null; flow.tell('hold') }
    },
  }
  return flow
}

export const project = ({ axis, zero }, a) => dot(minus(a, zero), axis)

// ── the phone's side of it ──────────────────────────────────────────────────
// 'ask' needs a press first (iPhones) · 'try' may just start · 'none' cannot
export function bellyAccess(win = globalThis.window) {
  const Motion = win?.DeviceMotionEvent
  if (!Motion || win.isSecureContext === false) return 'none'
  return typeof Motion.requestPermission === 'function' ? 'ask' : 'try'
}
// Must be called from a press. -> 'ok' | 'refused' | 'none'. A laptop has the event and
// no sensor behind it, so 'ok' means real numbers arrived.
export async function openBelly(win = globalThis.window, wait = 1500) {
  const access = bellyAccess(win)
  if (access === 'none') return 'none'
  if (access === 'ask') {
    try { if (await win.DeviceMotionEvent.requestPermission() !== 'granted') return 'refused' } catch { return 'refused' }
  }
  return new Promise((done) => {
    const finish = (how) => { win.removeEventListener('devicemotion', on); clearTimeout(id); done(how) }
    const on = (e) => { if (readMotion(e)) finish('ok') }
    const id = setTimeout(() => finish('none'), wait)
    win.addEventListener('devicemotion', on)
  })
}
export function readMotion(e) {
  const g = e.accelerationIncludingGravity
  return g && [g.x, g.y, g.z].every(Number.isFinite) ? [g.x, g.y, g.z] : null
}
