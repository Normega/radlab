// The game's sound, as a screen uses it. This file looks after the awkward part: one
// audio context that may only start from a press, that a phone call or a hidden page can
// take away, and that should cost nothing when there is nothing to hear.

import { bedFor } from './beds.js'
import { BELLS, bellTimes } from './bells.js'
import { cardTime, readAnchor } from './clock.js'
import { seeded } from './dsp.js'
import { createEngine } from './engine.js'
import { PAPER } from './paper.js'

const AHEAD_S = 30, TEND_MS = 8000     // beds are planned this far ahead, this often
const IDLE_MS = 20000                  // with nothing to play for this long, let the card sleep
const LATE_MS = 80                     // a bell later than this is left out, not rung late
const STALE_MS = 400                   // the same for paper, which nobody is timing
const STUCK_MS = 700
const PRESSES = ['pointerup', 'touchend', 'keydown', 'click']

const bellOf = (name) => (name.startsWith('bell.') ? name.slice(5) : null)

export function createSound({
  now = () => performance.now(),
  makeContext = () => new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }),
  win = typeof window === 'undefined' ? null : window,
  rand = seeded((Math.random() * 2 ** 32) >>> 0),
} = {}) {
  let ctx = null, engine = null, stuck = false, closed = false
  let set = { on: true, bells: true, bed: true, throughSilent: false }
  let place = null, radio = false, puff = null
  let ring = null                      // { bells: [{ bell, ms, h }], far }
  let waiting = []                     // paper asked for while the card was waking
  let quietSince = null
  let tendTimer = 0, warmTimer = 0, stuckTimer = 0, sleepTimer = 0
  let speakingTill = 0

  const running = () => !!ctx && ctx.state === 'running' && !stuck
  const hidden = () => !!win?.document?.hidden

  // Phones keep Web Audio under the silent switch unless told otherwise. 'ambient' obeys the
  // switch and leaves the player's own music alone. 'playback' does neither.
  function askPhone() {
    const session = win?.navigator?.audioSession
    if (session) try { session.type = set.throughSilent ? 'playback' : 'ambient' } catch (_) { /* older phones */ }
  }

  function open() {
    try { ctx = makeContext() } catch (_) { ctx = null }
    if (!ctx) return false
    stuck = false
    engine = createEngine(ctx, ctx.destination, rand)
    engine.turn('bells', set.bells); engine.turn('bed', set.bed); engine.turn('out', set.on)
    const mine = ctx
    ctx.onstatechange = () => { if (mine === ctx) changed() }
    if (ctx.state === 'running') changed()
    return true
  }

  function drop() {
    const old = ctx
    clearTimeout(warmTimer); clearTimeout(stuckTimer)
    ctx = null; engine = null
    if (old) { old.onstatechange = null; try { old.close()?.catch?.(() => {}) } catch (_) { /* closed */ } }
  }

  function wake() {
    if (closed || !ctx || !set.on || hidden()) return
    clearTimeout(sleepTimer)
    quietSince = null
    if (ctx.state === 'running') return
    try { ctx.resume()?.catch?.(() => {}) } catch (_) { /* the next press asks again */ }
  }

  // A phone call can hand back a card that says it is running and is not. Its clock tells.
  function checkMoving() {
    clearTimeout(stuckTimer)
    const seen = ctx?.currentTime, mine = ctx
    stuckTimer = setTimeout(() => {
      if (mine && mine === ctx && ctx.state === 'running' && ctx.currentTime === seen) stuck = true
    }, STUCK_MS)
  }

  function changed() {
    if (running()) {
      checkMoving()
      const t = now()
      waiting.splice(0).forEach((w) => { if (t - w.asked < STALE_MS) sound(w.name, w.opts) })
      if (ring) ringNow()
      surround()
      if (puff) engine.breeze(puff)
      warmSoon()
      tend()
    } else if (ring) {
      // The card stopped with bells still to come. Take them off it: they would ring late.
      ring.bells.forEach((b) => { b.h?.stop(); b.h = null })
    }
  }

  // What should be heard around the player, whatever was going on before.
  function surround() {
    if (!running()) return
    engine.bed(set.bed && set.on ? place : null)
    engine.radio(radio && set.on)
  }

  function warmSoon() {
    clearTimeout(warmTimer)
    const idle = win?.requestIdleCallback ?? ((fn) => setTimeout(fn, 60))
    warmTimer = setTimeout(() => idle(() => { if (running() && engine.warm()) warmSoon() }), 30)
  }

  function tend() {
    clearTimeout(tendTimer)
    if (!running()) return
    engine.extend(ctx.currentTime + AHEAD_S)
    if (ring && ring.bells.at(-1).ms < now() - 2000) ring = null
    if (engine.busy() || ring || speakingTill > now()) quietSince = null
    else quietSince ??= now()
    if (quietSince !== null && now() - quietSince >= IDLE_MS) { ctx.suspend()?.catch?.(() => {}); return }
    tendTimer = setTimeout(tend, TEND_MS)
  }

  const when = (ms) => Math.max(ctx.currentTime, cardTime(readAnchor(ctx, now()), ms))

  function sound(name, { at, parts, far } = {}) {
    if (at !== undefined && now() - at > STALE_MS) return
    const t = at === undefined ? ctx.currentTime : when(at)
    const bell = bellOf(name)
    if (bell) { if (set.bells) engine.bell(bell, t, { far }) } else engine.paper(name, t, { parts })
    if (name === 'stamp' && set.bells) engine.bell('stamp', t + 0.02)
  }

  function ringNow() {
    // One meeting of the clocks for the whole kite, so its bells keep exact step.
    const anchor = readAnchor(ctx, now())
    ring.bells.forEach((b) => {
      if (b.h || now() - b.ms > LATE_MS) return
      b.h = engine.bell(b.bell, Math.max(ctx.currentTime, cardTime(anchor, b.ms)), { far: ring.far })
    })
  }

  function onPress() {
    if (!ctx || !set.on || hidden() || running()) return
    if (stuck || ctx.state === 'closed') { drop(); open() }
    wake()
  }
  function onHide() {
    if (!ctx) return
    if (hidden()) {
      api.quiet()
      puff = null; engine.breeze(null)
      api.over()
      engine.turn('out', false)
      clearTimeout(sleepTimer)
      sleepTimer = setTimeout(() => { if (hidden()) ctx?.suspend()?.catch?.(() => {}) }, 120)
    } else { engine.turn('out', set.on); wake() }
  }
  PRESSES.forEach((p) => win?.addEventListener(p, onPress, { capture: true, passive: true }))
  win?.document?.addEventListener('visibilitychange', onHide)

  const api = {
    // Call from any press. The first one that finds sound switched on starts the card.
    unlock() {
      if (closed || !set.on) return false
      askPhone()
      if (stuck || ctx?.state === 'closed') drop()
      if (!ctx && !open()) return false
      // Some older phones only count it as started once something has been played.
      const blip = ctx.createBufferSource()
      blip.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
      blip.connect(ctx.destination); blip.start()
      wake()
      return true
    },

    // Any of on, bells, bed, throughSilent.
    set(next) {
      const was = set
      set = { ...set, ...next }
      if (set.throughSilent !== was.throughSilent) askPhone()
      if (!engine) return
      if (set.bells !== was.bells) engine.turn('bells', set.bells)
      if (set.bed !== was.bed) engine.turn('bed', set.bed)
      if (set.on !== was.on) {
        engine.turn('out', set.on)
        clearTimeout(sleepTimer)
        if (set.on) wake()
        else sleepTimer = setTimeout(() => { if (!set.on) ctx?.suspend()?.catch?.(() => {}) }, 150)
      }
      surround()
    },
    settings: () => ({ ...set }),

    // One sound. at: when it should be heard, in event time; now, if left out.
    // parts: for 'flight' only, the kite that was made. -> false if there is nobody to hear it
    play(name, opts = {}) {
      if (!(bellOf(name) ? BELLS[bellOf(name)] : PAPER[name])) throw new Error(`windward: no sound ${name}`)
      if (!ctx || !set.on || hidden()) return false
      if (running()) sound(name, opts)
      else { waiting.push({ name, opts, asked: now() }); wake() }
      return true
    },

    // The bells of one kite. schedule: from guideSchedule(). begunAt: the begin press's
    // time. All are placed at once, so a slow page cannot make one late.
    ring(schedule, begunAt, { far = false } = {}) {
      // A bell already ringing from the last kite is left to die away.
      ring?.bells.forEach((b) => { if (b.ms > now()) b.h?.stop() })
      ring = null
      if (!ctx || !set.on || hidden()) return
      ring = { far, bells: bellTimes(schedule).map((b) => ({ bell: b.bell, ms: begunAt + b.at, h: null })) }
      if (running()) ringNow(); else wake()
    },
    // No more bells: stop, dizzy, a kite let go.
    quiet() { ring?.bells.forEach((b) => b.h?.stop()); ring = null },

    // The bed for a place, or null for none. Fades from one to the next.
    bed(where) { place = where ? bedFor(where) : null; wake(); surround() },

    // The breeze that goes with a held button: 'in', 'out', or null when it is let go.
    breeze(kind) {
      puff = kind ?? null
      if (running()) engine.breeze(puff); else if (puff) wake()
    },

    // The operator's set: on warms it up, off switches it off. tune() turns the dial.
    radio(on) { radio = !!on; wake(); surround() },
    tune() { return api.play('radioTune') },

    // For listen/'s createRadio({ context: sound.context, out: sound.voiceOut }): the card, and
    // where a voice goes in. Both are null until a press has started the sound.
    context: () => ctx,
    voiceOut: () => engine?.voices ?? null,
    // Everything else steps back from one moment to another, in event time: the first word
    // and the last. over() ends it early, for a voice that was cut short.
    under(from, to) {
      if (!running()) return
      const anchor = readAnchor(ctx, now())
      speakingTill = to
      engine.duck(cardTime(anchor, from), cardTime(anchor, to))
    },
    over() { speakingTill = 0; engine?.unduck() },

    // Everything goes quiet, quickly and without a click. It can be used again at once.
    stop() {
      place = null; radio = false; puff = null; waiting = []
      ring = null
      speakingTill = 0
      engine?.stop()
    },

    // For good: the page is leaving.
    close() {
      if (closed) return
      closed = true
      api.stop()
      ;[tendTimer, warmTimer, stuckTimer, sleepTimer].forEach(clearTimeout)
      PRESSES.forEach((p) => win?.removeEventListener(p, onPress, { capture: true }))
      win?.document?.removeEventListener('visibilitychange', onHide)
      const old = ctx
      if (old) setTimeout(() => { if (ctx === old) drop() }, 120)
    },

    state: () => ({ started: !!ctx, running: running(), hidden: hidden(), sounding: engine?.live.size ?? 0 }),
  }
  return api
}
