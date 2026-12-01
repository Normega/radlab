// ── BCAT threshold: a simulated participant (preview and tests only) ───────
//
// Pure and node-testable. A presenter with the live one's contract (session.js) that shows nothing: a
// SimulatedObserver (engine/adaptive.js) answers each trial at once, and in the touch and breath arms it
// also "holds" W and S along with the schedule, a little late, so the key log and its scoring are
// exercised. Planned and delivered boundaries are the same; timing.simulated is true on every row.
// Settings are the test build's (6_online_pilot/js/config.js, online.simulation).
//
// Reachable only from a preview (BcatThreshold.jsx refuses it in a study run).
//
// Compliance (compliance.js): by default the observer is always compliant (touch and breath: it holds the right
// key for most of every half; vision: it presses nothing), so a simulated session shows no reminders. For tests,
// `offTask` makes chosen trials non-compliant: touch and breath hold no key at all, vision holds W for 800 ms
// from 500 ms after the first pulse starts. The random draws are the same either way, so an off-task trial gets
// the same answer and the same timing as the on-task one would have. present() ignores `reminder` (nothing is
// shown); the rows record that one was asked for.
//
// The clock (Stage C). The presenter keeps a simulated clock, present.now(), in ms from the first trial: each
// trial advances it by its circle, its response time and `pauseMs`. A simulated run's time limit and break run on
// it, so a run that "takes" an hour costs a second. SIM_SCENARIOS names the participants the tests and the
// preview (?simulate=1&sim=<name>) can ask for; the default passes the practice gate and finishes in time.
//
// Part B (Stage R). A request with `rating: { order }` is a rating trial: the observer also gives a rating (line: a
// value around 60 of 100; points: one of the points), sometimes moved once, after a log-normal 2-s or so, and the
// two questions' onsets and times are in the order asked. These draws are made only for rating trials, so a run
// without Part B draws exactly what it drew before. `interruptOn(n, phase)` (tests) marks chosen trials interrupted.

/** Named simulated participants: options for createSimulatedPresenter. */
export const SIM_SCENARIOS = Object.freeze({
  // every practice trial off task (touch, breath: no key held), so every set misses the gate
  fail_practice: Object.freeze({ offTask: (n, phase) => phase === 'practice' }),
  // the first practice set off task, the second on task: the gate is missed once, then passed
  fail_practice_once: Object.freeze({ offTask: (n, phase) => phase === 'practice' && n <= 3 }),
  // a minute of dawdling before every answer: past a 60-minute limit after about 48 trials
  timeout: Object.freeze({ pauseMs: 60 * 1000 }),
})

import { SimulatedObserver, makeRng } from './engine/adaptive.js'
import { timelineForTrial, halfPulses } from './pacerClock.js'
import { createKeyLog, parseKeyLog, scoreHolds } from './keyLog.js'
import { plannedBoundaries } from './trialLoop.js'

export const SIM_OBSERVER = Object.freeze({ alpha_speeding: 0.17, alpha_slowing: 0.12, beta_speeding: 1.4, beta_slowing: 0.7, criterion: 1.25, lapse_rate: 0.04, miss_slowing: 0.0 })
export const SIM_TIMING = Object.freeze({ rt_median_ms: 1200, key_lag_ms: 250, key_lag_sd_ms: 80 })

/**
 * @param {{ cfg: object, arm: string, seed: number, observer?: object, timing?: object,
 *           offTask?: number[] | ((n: number, phase: string) => boolean), pauseMs?: number }} o
 *   offTask — which trials are non-compliant: 1-based numbers in the order shown (practice included), or a test
 *   pauseMs — extra simulated time before each answer (the clock only; nothing waits)
 * @returns {((req: { phase: string, spec?: object, specPromise?: Promise<object|null>, reminder?: boolean }) => Promise<object>) & { now: () => number }}
 */
export function createSimulatedPresenter({ cfg, arm, seed, observer = SIM_OBSERVER, timing = SIM_TIMING, offTask = null, pauseMs = 0, interruptOn = null }) {
  const rng = makeRng((seed ^ 0x5bd1e995) >>> 0)
  const obs = new SimulatedObserver({ ...observer })
  const answerKey = cfg.keys.answers
  const isOff = typeof offTask === 'function' ? offTask : Array.isArray(offTask) ? (n => offTask.includes(n)) : () => false
  let clock = 0, shownN = 0
  present.now = () => clock
  return present
  async function present({ phase, spec, specPromise, rating = null }) {
    if (!spec) spec = await specPromise
    if (!spec) return { no_trial: true }
    shownN += 1
    const off = !!isOff(shownN, phase)
    const tl = timelineForTrial(spec, cfg)
    const planned = plannedBoundaries(tl)
    const total = tl.totalMs
    const log = createKeyLog(cfg.keys)
    log.begin(0, [])
    if (arm !== 'vision') {   // touch, breath, vision_hold: hold the keys
      const evs = []
      for (const h of halfPulses(tl)) {
        const k = h.phase === 'grow' ? cfg.keys.grow : cfg.keys.shrink
        const down = h.startMs + timing.key_lag_ms + timing.key_lag_sd_ms * rng.normal()
        const up = Math.min(h.endMs + timing.key_lag_ms + timing.key_lag_sd_ms * rng.normal(), total)
        if (down < up) { evs.push({ type: 'keydown', k, t: down }); evs.push({ type: 'keyup', k, t: up }) }
      }
      evs.sort((a, b) => a.t - b.t)
      if (!off) for (const e of evs) log[e.type]({ key: e.k.key, code: e.k.code, t: e.t, tHandler: e.t + 1 })
    } else if (off) {
      const t = tl.pulses[0].startMs + 500, k = cfg.keys.grow
      log.keydown({ key: k.key, code: k.code, t, tHandler: t + 1 })
      log.keyup({ key: k.key, code: k.code, t: t + 800, tHandler: t + 801 })
    }
    const ended = log.end(total, [])
    const summary = scoreHolds(parseKeyLog(ended.events, { endMs: total }), halfPulses(tl)).summary
    const response = obs.respond(spec, rng)
    const rtMs = timing.rt_median_ms * Math.exp(0.35 * rng.normal())
    const pulses = planned.slice(1, -1).map((b, i) => planned[i + 2] - b)
    const t0 = clock
    let questionOnsetMs = total, rated = null
    if (rating) {
      // Part B: the rating's own draws (rating trials only), then the two questions in the order asked
      const r = cfg.part_b.rating
      const ratingMs = 2000 * Math.exp(0.4 * rng.normal())
      const moved = rng.random() < 0.2
      const draw = () => (r.scale === 'points' ? 1 + Math.min(r.n_points - 1, Math.floor(rng.random() * r.n_points))
        : Math.round(Math.min(r.line_max, Math.max(0, r.line_max * (0.6 + 0.15 * rng.normal()))) * 10) / 10)
      const first = draw(), value = moved ? draw() : first
      const ratingOnset = rating.order === 'rating_first' ? total : total + rtMs + 17
      if (rating.order === 'rating_first') questionOnsetMs = total + ratingMs + 17
      const firstPlace = Math.min(ratingMs * 0.6, ratingMs - 100)
      rated = { value, first_value: first, n_adjustments: moved ? 1 : 0, onset_ms: ratingOnset, first_place_ms: firstPlace, confirm_ms: ratingMs,
        events: [{ type: 'place', t: firstPlace, value: first }, ...(moved ? [{ type: 'place', t: firstPlace + 300, value }] : []), { type: 'confirm', t: ratingMs, value }] }
      clock += ratingMs + 17
    }
    clock += total + rtMs + pauseMs
    const interrupted = !!(interruptOn && interruptOn(shownN, phase))
    return {
      pres: {
        spec, timeline: tl, t0, t_end: total,
        planned_boundaries_ms: planned, delivered_boundaries_ms: planned.slice(), boundary_error_ms: planned.map(() => 0),
        planned_pulses_ms: pulses, delivered_pulses_ms: pulses.slice(),
        n_frames: null, dropped_frames: null, max_frame_gap_ms: null, frame_period_ms: null,
        level_ready_ms: 0, level_wait_ms: 0, simulated: true,
      },
      answer: { response, key: answerKey[response], rtMs, questionOnsetMs },
      interrupted,
      ...(interrupted ? { interruptionReasons: ['blur'] } : {}),
      ...(rated ? { rating: rated } : {}),
      focusEvents: [],
      keys: { events: ended.events, repeats: ended.repeats, blurs: ended.blurs, summary },
      tStartMs: t0,
      wallclockStart: null,
    }
  }
}
