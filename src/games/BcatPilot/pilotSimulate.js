// ── BCAT scanner pilot: a simulated participant (tests and the lab preview) ──
// The live task's simulated presenter answers; this adds the wait and a confidence rating.
import { createSimulatedPresenter } from '../BcatThreshold/simulate.js'
import { makeRng } from '../BcatThreshold/engine/adaptive.js'
import { questionDueMs } from './pilotPresenter.js'

export function createPilotSimulator({ cfg, seed, ...options }) {
  const rng = makeRng((seed ^ 0x2545f491) >>> 0)
  const base = createSimulatedPresenter({ cfg, arm: 'breath', seed, ...options })
  let extra = 0
  const present = async ({ phase, spec, questionAfterChangeMs = null, confidence = false }) => {
    const r = await base({ phase, spec })
    const due = questionDueMs({ timeline: r.pres.timeline, changeIndex: spec.change_index, delayMs: questionAfterChangeMs })
    extra += due - r.pres.t_end
    const c = confidence ? { value: 1 + Math.floor(rng.random() * 4), rtMs: 700, onsetMs: due + r.answer.rtMs } : null
    if (c) extra += c.rtMs
    return { ...r, answer: { ...r.answer, questionOnsetMs: due }, confidence: c, wallclockStart: new Date().toISOString() }
  }
  present.now = () => base.now() + extra
  return present
}
