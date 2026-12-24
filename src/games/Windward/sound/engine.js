// Every sound as Web Audio nodes, for one context. It knows nothing of pages, presses or
// clocks other than the context's, so the same code runs live and offline (measure.mjs).

import { BEDS, makeNear, planBed } from './beds.js'
import { makeBell } from './bells.js'
import { fromDb, pinkLoop } from './dsp.js'
import { DUCK, LEVELS } from './levels.js'
import { PAPER, makePaper } from './paper.js'

const FADE = 0.08              // a stop is this long: quick, and no click
const BED_IN = 2.5, BED_OUT = 1.6
const SHAPES = 5               // kites are heard in this many widths, narrow to wide
const WIND_S = 14
const BLEND = 2
const RISE = Float32Array.from({ length: 33 }, (_, i) => Math.sin(i / 32 * Math.PI / 2))
const FALL = RISE.slice().reverse()

// Brings the breeze to LEVELS.breeze. Found by measure.mjs.
const BREEZE_TRIM = -24.8

export function createEngine(ctx, dest, rand) {
  // Paper and bells hold nothing above 8 kHz, so half the card's rate is enough: half the
  // work and half the memory.
  const rate = ctx.sampleRate >= 44100 ? ctx.sampleRate / 2 : ctx.sampleRate
  const live = new Set()       // everything started and not yet over
  const made = new Map()
  const last = new Map()

  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g }
  const out = gain(1, dest)
  const voices = gain(1, out)
  const under = gain(1, out)   // steps back for a voice
  const paper = gain(1, under)
  const bedOut = gain(1, under)
  const air = gain(1, under)
  const bellDuck = gain(1, out)
  const bells = gain(1, bellDuck)
  // Kitewright's echo, on the bells alone.
  const delay = ctx.createDelay(1)
  delay.delayTime.value = 0.23
  const back = gain(0.32, delay)
  bells.connect(delay); delay.connect(back); delay.connect(gain(0.22, bellDuck))

  const keep = (key, make) => {
    if (!made.has(key)) {
      const x = make()
      const b = ctx.createBuffer(1, x.length, rate)
      b.copyToChannel(x, 0)
      made.set(key, b)
    }
    return made.get(key)
  }
  const wind = () => keep('wind', () => pinkLoop(WIND_S, rate, rand))

  // Moves a control from wherever it is now, without a step. Only this kind of curve is
  // used anywhere: it can be cancelled part way in every browser without a jump.
  const glide = (param, to, at, len) => {
    param.cancelScheduledValues(at)
    param.setTargetAtTime(to, at, len / 6)
  }

  function start(buffer, bus, at, { side = 0, level = 1 } = {}) {
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const g = gain(level)
    src.connect(g)
    let pan = null
    if (side && ctx.createStereoPanner) { pan = ctx.createStereoPanner(); pan.pan.value = side; g.connect(pan); pan.connect(bus) } else g.connect(bus)
    const h = {
      at, end: at + buffer.duration,
      stop(when = ctx.currentTime) {
        if (!live.has(h)) return
        glide(g.gain, 0, when, FADE)
        try { src.stop(when + FADE) } catch (_) { /* over already */ }
      },
    }
    src.onended = () => { live.delete(h); src.disconnect(); g.disconnect(); pan?.disconnect() }
    live.add(h)
    src.start(Math.max(at, ctx.currentTime))
    return h
  }

  // ── paper ──
  const widthOf = (parts) => {
    const p = Array.isArray(parts) ? { rest: parts[0], in: parts[1], pause: parts[2], out: parts[3] } : parts
    if (!p) return 2
    const wide = (p.rest ?? 0) + (p.pause ?? 0), all = wide + (p.in ?? 0) + (p.out ?? 0)
    return all > 0 ? Math.min(SHAPES - 1, Math.floor(wide / all * SHAPES)) : 2
  }
  const takeKey = (name, take, width) => `${name}.${width ?? ''}.${take}`
  const makeTake = (name, take, width) => keep(takeKey(name, take, width), () =>
    makePaper(name, rate, rand, width === undefined ? undefined : { parts: [width * 10 + 5, (100 - width * 20 - 10) / 2, width * 10 + 5, (100 - width * 20 - 10) / 2] }))
  function playPaper(name, at, { parts } = {}) {
    const width = name === 'flight' ? widthOf(parts) : undefined
    const takes = name === 'flight' ? 2 : PAPER[name].takes
    let take = Math.floor(rand() * takes)
    if (take === last.get(name)) take = (take + 1) % takes
    last.set(name, take)
    return start(makeTake(name, take, width), paper, at)
  }

  // ── bells ──
  const bellBuffer = (name) => keep(`bell.${name}`, () => makeBell(name, rate))
  let farBus = null
  function playBell(name, at, { far = false } = {}) {
    if (far && !farBus) {
      farBus = ctx.createBiquadFilter()
      farBus.type = 'lowpass'; farBus.frequency.value = 900; farBus.Q.value = 0.5
      farBus.connect(gain(fromDb(LEVELS.farBell - LEVELS.bell), bells))
    }
    return start(bellBuffer(name), far ? farBus : bells, at)
  }

  // ── beds, and the radio's carrier, which is one more bed ──
  function openBed(place, bus, at, fadeIn) {
    const recipe = BEDS[place]
    const g = gain(0, bus)
    g.gain.setValueAtTime(0, at)
    g.gain.setTargetAtTime(fromDb(recipe.trim), at, fadeIn / 3)
    // Two streams of wind, each a chain of pieces cut from one recording at random places
    // and speeds, every piece blended into the next. So nothing comes round again.
    const streams = [{ to: gain(1), next: at, first: true }, { to: gain(1), next: at, first: true }]
    const pieces = new Set()
    const blow = (s, until) => {
      while (s.next < until) {
        const len = 7 + 5 * rand()
        const src = ctx.createBufferSource(), pg = gain(0, s.to)
        src.buffer = wind(); src.loop = true; src.playbackRate.value = 0.88 + 0.24 * rand()
        if (s.first) pg.gain.setValueAtTime(1, s.next)
        else pg.gain.setValueCurveAtTime(RISE, s.next, BLEND)
        pg.gain.setValueCurveAtTime(FALL, s.next + len, BLEND)
        src.connect(pg)
        src.start(s.next, rand() * WIND_S)
        src.stop(s.next + len + BLEND)
        src.onended = () => { pieces.delete(src); src.disconnect(); pg.disconnect() }
        pieces.add(src)
        s.next += len; s.first = false
      }
    }
    const layers = recipe.air.map((a, k) => {
      const f = ctx.createBiquadFilter()
      f.type = a.type === 'low' ? 'lowpass' : 'bandpass'
      f.Q.value = a.type === 'low' ? 0 : a.q
      f.frequency.value = Math.sqrt(a.hz[0] * a.hz[1])
      const lg = gain(fromDb(a.db))
      streams[k % 2].to.connect(f); f.connect(lg)
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null
      if (pan) { pan.pan.value = a.side; lg.connect(pan); pan.connect(g) } else lg.connect(g)
      return { f, lg, pan }
    })
    const state = {}
    let done = at, over = false
    const near = new Set()
    const b = {
      place,
      extend(until) {
        if (over || until <= done) return
        streams.forEach((s) => blow(s, until))
        const plan = planBed(place, rand, done, until, state)
        for (const m of plan.moves) {
          layers[m.layer].f.frequency.setTargetAtTime(m.hz, m.at, m.glide)
          layers[m.layer].lg.gain.setTargetAtTime(fromDb(m.db), m.at, m.glide)
        }
        for (const n of plan.near) {
          const take = Math.floor(rand() * 4)
          const buf = keep(`near.${n.name}.${take}`, () => makeNear(n.name, rate, rand, -50))
          near.add(start(buf, g, n.at, { side: n.side, level: fromDb(n.lufs + 50 - recipe.trim) }))
        }
        done = until
      },
      close(when, len) {
        if (over) return
        over = true
        glide(g.gain, 0, when, len)
        near.forEach((h) => h.stop(when + (h.at > when ? 0 : len)))
        pieces.forEach((p) => p.stop(when + len + 0.05))
        const end = ctx.createBufferSource()
        end.buffer = wind()
        end.onended = () => { layers.forEach(({ f, lg, pan }) => { f.disconnect(); lg.disconnect(); pan?.disconnect() }); streams.forEach((s) => s.to.disconnect()); g.disconnect() }
        end.start(when); end.stop(when + len + 0.1)
      },
    }
    return b
  }
  let bed = null, set = null

  // ── the breeze that goes with a held button ──
  let puff = null
  function endPuff(at, tau) {
    if (!puff) return
    const { src, g, f } = puff
    puff = null
    g.gain.setTargetAtTime(0, at, tau)
    src.stop(at + tau * 7)
    src.onended = () => { f.disconnect(); g.disconnect() }
  }

  return {
    ctx, rate, live,
    busy: () => live.size > 0 || !!bed || !!set || !!puff,

    paper: playPaper,
    bell: playBell,

    // Makes the next thing not yet made. Called in spare moments. -> false when done
    warm() {
      const jobs = [
        ...['in', 'pause', 'out', 'rest', 'stamp'].map((n) => [`bell.${n}`, () => bellBuffer(n)]),
        ...Object.keys(PAPER).filter((n) => n !== 'flight').flatMap((n) => [0, 1].map((t) => [takeKey(n, t), () => makeTake(n, t)])),
        ...Array.from({ length: SHAPES }, (_, w) => w).flatMap((w) => [0, 1].map((t) => [takeKey('flight', t, w), () => makeTake('flight', t, w)])),
        ...Object.entries(PAPER).filter(([, p]) => p.takes > 2).flatMap(([n, p]) => Array.from({ length: p.takes - 2 }, (_, t) => [takeKey(n, t + 2), () => makeTake(n, t + 2)])),
      ]
      const next = jobs.find(([key]) => !made.has(key))
      next?.[1]()
      return !!next
    },

    bed(place, at = ctx.currentTime) {
      if (bed?.place === place) return
      bed?.close(at, BED_OUT)
      bed = place ? openBed(place, bedOut, at, BED_IN) : null
      bed?.extend(at + 30)
    },
    // on: the switch, then the set warms for about three seconds.
    radio(on, at = ctx.currentTime) {
      if (on === !!set) return
      playPaper('radioSwitch', at)
      if (on) { set = openBed('radio', bedOut, at + 0.2, 3.2); set.extend(at + 30) } else { set.close(at, 0.35); set = null }
    },
    tune(at = ctx.currentTime) { return playPaper('radioTune', at) },
    // Keeps the beds planned this far ahead.
    extend(until) { bed?.extend(until); set?.extend(until) },

    breeze(kind, at = ctx.currentTime) {
      endPuff(at, kind ? 0.12 : 0.3)
      if (!kind) return
      // Kitewright's breeze: rising in, falling out, the same however long it is held.
      const [from, to, tau, level] = kind === 'in' ? [380, 1150, 2.2, 1] : [950, 300, 3.2, 1.05]
      const src = ctx.createBufferSource()
      src.buffer = wind(); src.loop = true
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'; f.Q.value = 0.7
      f.frequency.setValueAtTime(from, at); f.frequency.setTargetAtTime(to, at, tau)
      const g = gain(0, air)
      g.gain.setValueAtTime(0, at); g.gain.setTargetAtTime(level * fromDb(BREEZE_TRIM), at, 0.45)
      src.connect(f); f.connect(g)
      src.start(at, rand() * WIND_S)
      puff = { src, g, f }
    },

    // Everything but the voice steps back between two moments, bells least of all.
    voices,
    duck(from, to) {
      const now = ctx.currentTime
      for (const [g, db] of [[under, DUCK.rest], [bellDuck, DUCK.bells]]) {
        g.gain.cancelScheduledValues(Math.max(now, from - DUCK.before))
        g.gain.setTargetAtTime(fromDb(db), Math.max(now, from - DUCK.before), DUCK.down)
        g.gain.setTargetAtTime(1, Math.max(now, to) + DUCK.after, DUCK.up)
      }
    },
    unduck(at = ctx.currentTime) {
      for (const g of [under, bellDuck]) { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(1, at + 0.05, DUCK.up) }
    },

    // Buses: 'out', 'bells', 'bed'. No clicks.
    turn(which, on, at = ctx.currentTime) { glide({ out, bells, bed: bedOut }[which].gain, on ? 1 : 0, at, FADE) },

    // Everything goes quiet. The engine can be used again straight after.
    stop(at = ctx.currentTime) {
      ;[...live].forEach((h) => h.stop(at))
      bed?.close(at, 0.4); bed = null
      set?.close(at, 0.4); set = null
      endPuff(at, 0.05)
      this.unduck(at)
    },
  }
}
