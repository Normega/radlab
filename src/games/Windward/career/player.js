// A synthetic player for tests: core's breather, with a store of facts, a calendar and
// habits. It does what a screen would do with nextStep() and never looks inside the state
// for anything a screen would not. Seeded, so a career repeats.

import { createRound } from '../core/index.js'
import { createBreather } from '../core/breather.js'
import { derive, breakLeft } from './derive.js'
import { fact, createStamp, factsFromAir } from './facts.js'
import { nextStep, answersTo, loadFor, flightFor, mayBegin, questionStep } from './next.js'
import { questionsFor, isRight } from '../listen/index.js'

export const HABITS = {
  perDay: 6,                       // counted rounds they stop after
  sittings: [9],                   // hours, UTC
  tz: () => 'UTC',                 // by day
  skipsOwn: 1,                     // chance of skipping the own round that opens a press
  opens: 1,                        // chance of saying yes to a level that is open
  nine: true,                      // yes to the nine breaths
  asides: 0,                       // chance a cell is set aside from its card
  picks: { calm: 'longTail.slower', lively: 'longTail.quicker' },
  flights: 0,                      // chance of each pick's flight after a sitting
  quits: 0,                        // chance a kite is the last thing the page saw
  runsIn: 0,                       // chance the breathing before a kite is a way in, and counted
  backAfter: [120, 86400],         // seconds until they return, when they do
  lingers: 0,                      // chance of the own round offered when the day is done
  days: 1,                         // chance of playing on a day
  again: 0,                        // extra passes of the nine
  smallerAfter: null,              // go a size down on a row flown this often in vain
}

class PageGone extends Error {}

export function createPlayer(seed, { traits = {}, habits = {}, start = Date.UTC(2027, 0, 4), config, watch = () => {} } = {}) {
  const me = { ...HABITS, ...habits }
  const breather = createBreather(seed, { wait: [600, 3000], ...traits })
  const { rng } = breather
  const facts = []
  let t = start
  let tz = me.tz(0)
  let ids = 0
  let state = null
  let air = null                   // the note a page keeps about a kite in the air (F7)
  const look = () => (state = derive(facts, { now: t, tz, config }))
  const stamp = createStamp({ now: () => t, tz: () => tz, newId: () => `${seed}-${String(ids++).padStart(5, '0')}`, latest: () => state?.latest ?? 0 })
  const add = (f) => { facts.push(f); look(); watch({ facts, state, now: t, tz, added: f }); return f }
  const say = (step, choice, more) => answersTo(step, choice, more).forEach((f) => add({ ...stamp(), ...f }))
  look()

  // One round through a wrapper that stores what a page would store, when it would.
  function flyRound(step, { id = `r${seed}-${ids++}`, kites, outsideMs } = {}) {
    t += breakLeft(state, t)
    look()
    const inner = createRound({ spec: step.spec, size: step.size, load: loadFor(state), kites, outsideMs })
    let told = outsideMs ?? 0
    let runsNow = false
    let begun = !!kites
    let kept = kites?.length ?? 0
    const rate = (when) => step.rate[when].forEach((line) => add(fact.rating(stamp(), { round: id, line, when, value: rng.chance(0.1) ? null : Math.round(rng.between(0, 100)) })))
    if (!kites) rate('before')
    const quitAt = rng.chance(me.quits) ? kept + Math.floor(rng.next() * (6 - kept)) : Infinity
    const sync = (at) => {
      t = Math.max(t, Math.ceil(at))
      if (!begun && inner.begun) { begun = true; add(fact.begun(stamp(), { round: id, step, control: 'two' })) }
      const all = inner.kites
      for (; kept < all.length; kept++) {
        if (kept >= quitAt) { air = { round: id, slot: kept, size: all[kept].size, at: t - all[kept].ms, kind: 'kite', run: 0 }; throw new PageGone() }
        add(fact.kite(stamp(), { round: id, slot: kept, kite: all[kept], ...(step.spec.passages && { voice: { id: step.spec.passages[kept].id, tone: step.spec.passages[kept].tone } }) }))
      }
    }
    const breathed = () => {
      const { outside } = inner.time(t)
      if (outside > told) { add(fact.time(stamp(), { round: id, ms: outside - told })); told = outside }
    }
    const round = new Proxy(inner, {
      get(target, name) {
        const value = target[name]
        if (!['begin', 'press', 'release', 'letGo', 'setSize', 'end', 'advance'].includes(name)) {
          if (name === 'call') return (v, at) => { const slot = target.view(at).toCall; target.call(v, at); add(fact.call(stamp(), { round: id, slot, value: v })) }
          // A page asks its own questions, below.
          return name === 'over' ? value || target.view(t).state === 'ask' : value
        }
        return (...args) => {
          const between = !target.kiteOpen && !target.over
          if (name === 'begin') runsNow = false
          if (name === 'advance' && between && !runsNow && rng.chance(me.runsIn)) { target.run(args[0]); runsNow = true }
          value(...args)
          sync(args.at(name === 'advance' ? 0 : name === 'begin' ? 0 : 1))
          breathed()
        }
      },
    })
    try { breather.fly(round, t) } catch (e) { if (!(e instanceof PageGone)) throw e; return false }
    if (inner.view(t).state === 'ask') answer({ round: id, passages: step.spec.passages, seed: step.spec.seed, asked: state.hut.heard.flatMap((h) => h.asked), heard: step.spec.passages.map((_, i) => !!inner.kites[i]?.scored) }, (q, right, choice) => inner.answer(q.slot, right, t, { choice }))
    const { endedBy } = inner.view(t)
    if (begun) add(fact.ended(stamp(), { round: id, how: endedBy, kites: inner.kites }))
    if (begun && endedBy !== 'dizzy') rate('after')
    const { size } = inner.view(t)
    if (size !== state.size && step.spec.kind !== 'cell' && step.spec.kind !== 'flight') add(fact.size(stamp(), { size, from: 'smaller' }))
    return true
  }
  function answer(step, tell = () => {}) {
    for (const q of questionsFor(step.passages, step)) {
      t += 4000
      const { choice } = rng.chance(breather.traits.listens) ? q.answers.find((a) => isRight(a.choice)) : rng.pick(q.answers)
      tell(q, isRight(choice), choice)
      add(fact.answer(stamp(), { round: step.round, slot: q.slot, question: q.id, choice, right: isRight(choice) }))
    }
  }

  // One sitting: a press of "fly today's kites", and what follows. Returns what stopped it.
  function sit() {
    if (air) { factsFromAir(stamp, air, state).forEach(add); air = null }
    if (state.met) add(fact.fly(stamp()))
    for (let n = 0; n < 60; n++) {
      t += 1500
      look()
      const step = nextStep(state)
      watch({ facts, state, now: t, tz, step })
      switch (step.type) {
        case 'round': {
          if (step.skip && rng.chance(me.skipsOwn)) { say(step, 'skip'); break }
          if (step.uses === 'six' && state.day.sixUsed >= me.perDay) return 'enough'
          if (step.nine && !step.nine.opener && rng.chance(me.asides)) { add(fact.aside(stamp(), { cell: step.spec.cell })); break }
          if (step.tired && me.smallerAfter && state.size !== 'small') add(fact.size(stamp(), { size: state.size === 'full' ? 'medium' : 'small', from: 'list' }))
          if (!flyRound(step)) return 'gone'
          break
        }
        case 'resume':
          if (!flyRound(step.step, { id: step.round, kites: step.kites, outsideMs: step.outsideMs })) return 'gone'
          break
        case 'lastKite': {
          const round = createRound({ spec: step.spec })
          t = Math.ceil(breather.fly(round, t))
          say(step, 'done', { kite: round.kites[0] })
          break
        }
        case 'offer': say(step, rng.chance(me.opens) ? 'open' : 'stay'); break
        case 'nineOffer': say(step, me.nine ? 'nine' : 'level3', { list: Math.floor(rng.next() * 9) }); break
        case 'picks': say(step, 'done', me.picks); break
        case 'question': answer(questionStep(state) ?? step); break
        case 'free':
          if (step.step && rng.chance(me.lingers) && !flyRound(step.step)) return 'gone'
          return step.why
        default: say(step, 'done')
      }
    }
    throw new Error('windward: a sitting that never ends')
  }
  function flights() {
    for (const which of ['calm', 'lively']) {
      if (!rng.chance(me.flights)) continue
      t += 1000
      look()
      const step = flightFor(state, which, { rounds: rng.chance(0.4) ? 2 : 1 })
      if (!step || mayBegin(state, step)) continue
      flyRound(step)
    }
  }

  let day = 0
  return {
    facts,
    get state() { return state },
    get now() { return t },
    get day() { return day },
    look, add, stamp, sit, flyRound, flights,
    setZone(to) { tz = to; look() },
    wait(ms) { t += ms; look() },
    // One calendar day. Returns why the last sitting stopped.
    playDay() {
      const morning = start + day * 86400000
      day++
      tz = me.tz(day - 1)
      if (!rng.chance(me.days)) return 'away'
      let why = null
      for (const hour of me.sittings) {
        t = Math.max(t + 60000, morning + hour * 3600000)
        look()
        why = sit()
        for (let n = 0; why === 'gone' && n < 5; n++) { t += Math.round(rng.between(...me.backAfter) * 1000); look(); if (t > morning + 26 * 3600000) return 'gone'; why = sit() }
        flights()
        if (me.again && state.nine.complete && state.nine.passes.length <= me.again) add(fact.pass(stamp()))
      }
      return why
    },
  }
}

// How often each kind of player is meant to succeed, and how they live.
export const usual = (spec) => (spec.kind === 'heart' ? 0.6 : spec.kind === 'lastflight' ? 0.5 : 0.7)
const less = (by) => (spec) => usual(spec) - by
export const PLAYERS = {
  keen: { traits: { skill: usual }, habits: { sittings: [9, 15], flights: 0.5 }, days: 45 },
  threeADay: { traits: { skill: usual }, habits: { perDay: 3 }, days: 60 },
  struggling: { traits: { skill: less(0.25), stop: 0.03 }, habits: { smallerAfter: 3, opens: 0.6 }, days: 160 },
  fast: { traits: { skill: usual, own: { rest: 350, in: 1200, pause: 350, out: 1400 } }, habits: { flights: 0.6, asides: 0.1 }, days: 45 },
  dizzy: { traits: { skill: usual, dizzy: 0.015 }, habits: { flights: 0.5, lingers: 0.7, sittings: [9, 9.1, 15] }, days: 80 },
  traveller: { traits: { skill: usual }, habits: { sittings: [1, 9, 17], flights: 0.3, tz: (d) => ['America/Toronto', 'Asia/Tokyo', 'Europe/London', 'Pacific/Auckland'][Math.floor(d / 3) % 4] }, days: 45 },
  quitter: { traits: { skill: usual, hide: 0.03 }, habits: { quits: 0.25, runsIn: 0.3, days: 0.8 }, days: 70 },
  freeBreather: { traits: { spread: 0.06, tap: 0.05, lift: 0.03, wander: 0.01, own: { rest: 900, in: 2600, pause: 400, out: 3000 } }, habits: { again: 2, runsIn: 0.4, skipsOwn: 0.5, flights: 0.5, sittings: [8, 13, 20] }, days: 45 },
}
