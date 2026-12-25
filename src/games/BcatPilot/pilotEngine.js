// ── BCAT scanner pilot: from answers to a fixed change size ─────────────────
//
// Pure and node-testable. Uses the live task's engine as it is (BcatThreshold/engine), through its exports.
//
//   createSession1Engine   the adaptive threshold session: the live task's AdaptiveSession, unchanged
//   createSizer            the size each person notices half the time. It holds the same model's posterior, built from
//                          session 1's answers, tempered (each old answer counts `weight` of a new one, because a
//                          threshold can move in a week), then updated with session 2's recalibration answers.
//
// "Noticed" is a report in the correct direction. The size is where the posterior mean of its probability is
// `target`. It depends on the person's criterion as well as their sensitivity, so people told not to guess get a
// larger size than people told to guess: the aim is the same share noticed, not the same d'.

import { AdaptiveSession, SDTProcedure, CELLS, makeRng, responseCategory, signedLogRatio, changedPulseDuration,
  pulseSchedule, changeIndex } from '../BcatThreshold/engine/adaptive.js'

export function createSession1Engine(engineCfg, seed) {
  const session = new AdaptiveSession(engineCfg, makeRng(seed))
  let current = session.nextTrial()
  return {
    get current() { return current },
    /** response null: the trial was interrupted; the engine adds another change trial in its place */
    answer(response) {
      if (!current) throw new Error('session 1 engine: no trial to answer')
      session.recordResponse(current, response)
      current = session.nextTrial()
      return current
    },
    readout: () => session.readout(),
  }
}

/** The spec of a trial at a given size, in the shape the trial loop reads. magnitude 0: no change. */
export function trialSpec(stimulus, { cell, magnitude, ...rest }) {
  const lr = cell === 'no_change' ? 0 : signedLogRatio(cell, magnitude)
  return { cell, is_change: cell !== 'no_change', magnitude: cell === 'no_change' ? 0 : magnitude, log_ratio: lr,
    baseline_pulse_s: stimulus.baseline_pulse_s, n_lead_in_pulses: Number(stimulus.n_lead_in_pulses),
    change_after_pulse: Number(stimulus.change_after_pulse), change_index: changeIndex(stimulus),
    changed_pulse_s: changedPulseDuration(stimulus.baseline_pulse_s, lr), pulse_durations_s: pulseSchedule(stimulus, lr), ...rest }
}

/**
 * @param {object} engineCfg
 * @param {Array<{ cell, magnitude, response }>} session1   session 1's answered main trials, in order
 * @param {{ weight: number, target: number, min: number, max: number }} o
 */
export function createSizer(engineCfg, session1, { weight, target, min, max }) {
  if (!(weight >= 0 && weight <= 1)) throw new Error('createSizer: weight must be from 0 to 1')
  const proc = new SDTProcedure(engineCfg)
  const eng = proc.engine
  const update = ({ cell, magnitude, response }) => {
    if (!['slowed', 'same', 'sped_up'].includes(response)) throw new Error(`createSizer: unknown response ${response}`)
    if (cell === 'no_change') eng.updateNoChange(response !== 'same')
    else {
      const k = CELLS.indexOf(cell)
      if (k < 0) throw new Error(`createSizer: unknown cell ${cell}`)
      eng.updateChangeAt(k, Number(magnitude), responseCategory(cell, response))
    }
    proc._cache = {}
  }
  for (const t of session1) update(t)
  for (const lg of eng.logL) for (let i = 0; i < lg.length; i++) lg[i] *= weight
  for (let j = 0; j < eng.lognc.length; j++) eng.lognc[j] *= weight
  eng._lse = [null, null]
  proc._cache = {}

  const buf = new Float64Array(proc.specs[0].AM * proc.specs[0].J)
  const buf2 = new Float64Array(proc.specs[1].AM * proc.specs[1].J)
  const pNoticed = (cell, magnitude) => {
    const k = CELLS.indexOf(cell), row = k === 0 ? buf : buf2, post = proc.marginal(cell)
    proc.specs[k].logLikRowAt(magnitude, 0, row)
    let p = 0
    for (let i = 0; i < post.length; i++) if (post[i] > 1e-12) p += post[i] * Math.exp(row[i])
    return p
  }
  return {
    update,
    pNoticed,
    /** { magnitude, p_noticed, limited: null | 'min' | 'max' } */
    size(cell) {
      if (pNoticed(cell, max) <= target) return { magnitude: max, p_noticed: pNoticed(cell, max), limited: 'max' }
      if (pNoticed(cell, min) >= target) return { magnitude: min, p_noticed: pNoticed(cell, min), limited: 'min' }
      let lo = Math.log(min), hi = Math.log(max)
      for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (pNoticed(cell, Math.exp(mid)) < target) lo = mid; else hi = mid }
      const m = Math.exp((lo + hi) / 2)
      return { magnitude: m, p_noticed: pNoticed(cell, m), limited: null }
    },
  }
}
