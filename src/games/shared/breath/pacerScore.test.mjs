// Headless checks for the pacer, its scoring and the short sessions.
//   node src/games/shared/breath/pacerScore.test.mjs   (also in `npm test`)

import { SETS, blockFor, stepById, pacerAt } from './cameraScopeSession.js'
import { scorePaced, scorePacerSession } from './pacerScore.js'

let pass = 0, fail = 0
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ok', msg) } else { fail++; console.log('  ✗ FAIL', msg) } }
let s = 9
const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
const endOf = (c) => c.t + c.inMs + c.topMs + c.outMs + c.restMs

console.log('\n1. The pacer')
{
  const ids = SETS.flatMap(x => x.steps.map(y => y.id)), own = new Set(SETS.flatMap(x => x.steps))
  ok([...own].every(x => stepById(x.id) === x), `${new Set(ids).size} steps, each id leads to one step`)
  let clean = true, range = true, fast = true
  for (let seed = 1; seed <= 200; seed++) {
    const b = blockFor(stepById('changing'), 5000, undefined, { seed }), c = b.cues
    if (Math.abs(endOf(c[c.length - 1]) - b.t1) > 30 || c.some((x, i) => i && Math.abs(x.t - endOf(c[i - 1])) > 2)) clean = false
    if (c.some(x => x.inMs + x.outMs < 1240 || x.inMs + x.outMs > 9010) || c.filter(x => x.topMs).length !== 1 || c.filter(x => x.restMs).length !== 1) range = false
    if (c.some(x => x.size === 1 && x.inMs + x.outMs < 3990)) fast = false
  }
  ok(clean, 'changing pace fills its step with no gaps, for 200 seeds')
  ok(range, 'lengths stay in range, with one full and one empty hold')
  ok(fast, 'no large breath is faster than 4 s')
  const a = blockFor(stepById('changing'), 0, undefined, { seed: 7 }), again = blockFor(stepById('changing'), 0, undefined, { seed: 7 }), other = blockFor(stepById('changing'), 0, undefined, { seed: 8 })
  ok(JSON.stringify(a.cues) === JSON.stringify(again.cues) && JSON.stringify(a.cues) !== JSON.stringify(other.cues), 'the same seed gives the same pacer, another seed another')
  const c = a.cues.find(x => x.topMs)
  ok(pacerAt(a.cues, c.t + c.inMs + 5000).phase === 'top' && Math.abs(pacerAt(a.cues, c.t + c.inMs + 5000).size - c.size) < 1e-9, 'a full hold stays full')
  const stopped = blockFor(stepById('changing'), 0, 60000, { seed: 7 })
  const h = blockFor(stepById('moveholds'), 0), asked = stepById('moveholds').cues
  ok(h.holds.length === asked.length && asked.every(([s], i) => s * 1000 > h.holds[i][0] + 1500 && s * 1000 < h.holds[i][1] - 4000), 'each movement falls inside its own hold, with time to show')
  ok(stopped.cues.every((x, i) => x.t === a.cues[i].t && x.t < 60000), 'a step stopped early keeps the pacer it had')
}

console.log('\n2. Following, missing, adding, ignoring')
{
  const b = blockFor(stepById('changing'), 0, undefined, { seed: 3 }), n = b.cues.length
  const follow = b.cues.map(c => c.t + 700 + 300 * (rnd() - 0.5))
  const good = scorePaced(b, follow)
  ok(good.found === n && !good.extra && Math.abs(good.lagMs - 700) <= 150, `followed: ${good.found} of ${n}, ${good.lagMs} ms behind`)
  ok(good.chance.high < 0.65, `the same breaths against a moved line: ${Math.round(100 * good.chance.mean)}% (95th percentile ${Math.round(100 * good.chance.high)}%)`)
  const less = scorePaced(b, follow.filter((_, i) => i !== 5 && i !== 12))
  ok(less.found === n - 2 && less.missed.map(m => m.t).join() === [b.cues[5].t, b.cues[12].t].join(), 'two missed breaths are both named')
  const mid = b.cues[8].t + 0.6 * (b.cues[9].t - b.cues[8].t) + 700
  ok(scorePaced(b, [...follow, mid].sort((x, y) => x - y)).extra === 1, 'one added breath is one extra')
  let most = 0, sum = 0
  for (let k = 0; k < 40; k++) {
    const own = []
    for (let t = 5000 * rnd(); t < b.t1; t += 5000 + 2000 * rnd()) own.push(t)
    const r = scorePaced(b, own).found / n
    most = Math.max(most, r); sum += r / 40
  }
  ok(most < 0.8 && sum < 0.55, `someone breathing at their own pace matches ${Math.round(100 * sum)}% on average, ${Math.round(100 * most)}% at most in 40 tries`)
  const bad = new Uint8Array(20 * 170); bad.fill(1, Math.round(b.cues[5].t / 50), Math.round(b.cues[5].t / 50) + 20)
  const blind = scorePaced(b, follow.filter((_, i) => i !== 5), { bad }), sighted = scorePaced(b, follow.filter((_, i) => i !== 5))
  ok(blind.missed.length === 0 && blind.leftOut.includes(b.cues[5].t) && blind.judged < n && blind.found === blind.judged, `a breath the camera could not see is left out, not missed: ${blind.found} of ${blind.judged} judged, ${n} asked`)
  ok(sighted.missed.length === 1 && sighted.judged === n, 'the same breath missing in plain sight is a miss')
  const all = scorePaced(b, follow, { bad: new Uint8Array(20 * 170).fill(1) })
  ok(all.judged === 0 && all.found === 0, 'with nothing usable, nothing is judged')
  const sizes = follow.map((on, i) => ({ on, size: b.cues[i].size * (0.9 + 0.2 * rnd()) }))
  ok(scorePaced(b, follow, { breaths: sizes }).sizeR > 0.85, 'larger paced breaths rank as larger')
}

console.log('\n3. The edges of a step')
{
  // Norm, 2026-12-28: a first breath 0.06 s before the step was scored as missed,
  // and the last one had not finished when the recording stopped.
  const b = blockFor(stepById('pace10'), 10000, undefined, { seed: 1 }), on = b.cues.map((c, i) => c.t + (i ? 300 : -60))
  const t = b.pacer.t, trace = { t, cam: b.pacer.v }, finished = on.slice(0, -1).map(x => ({ on: x }))
  const score = { camera: { onsets: on, breaths: [] }, blocks: [{ trace, camOnsets: on.slice(1), camBad: null }] }
  const run = (current) => scorePacerSession({ blocks: [b], score, live: finished, current }).rows[0]
  const n = b.cues.length, last = on[n - 1]
  ok(run(null).found === n && run(null).extra === 0, 'a breath begun just before the step counts')
  ok(run({ on: last, peak: last + 1500 }).live.found === n, 'a last breath that has turned counts, live')
  ok(run({ on: last, peak: null }).live.found === n - 1, 'one still rising does not')
}

console.log('\n4. Signal that was left out cannot pass for accuracy')
{
  const b = blockFor(stepById('positions'), 10000, undefined, { seed: 3 }), on = b.cues.map(c => c.t + 300), N = Math.round((b.t1 - b.t0) / 50)
  const run = (camBad, live = on) => scorePacerSession({ blocks: [b], score: { camera: { onsets: on.filter(t => !camBad[Math.round((t - b.t0) / 50)]), breaths: [] }, blocks: [{ trace: { t: b.pacer.t, cam: b.pacer.v }, camOnsets: on, camBad }] }, live: live.map(x => ({ on: x })) })
  const mark = (spans) => { const v = new Uint8Array(N); for (const [a, z] of spans) v.fill(1, a * 20, z * 20); return v }
  const some = run(mark([[21, 27], [51, 54]])), most = run(mark([[10, 100]])), pass_ = (r, id) => r.checks.find(c => c.id === id).pass
  ok(pass_(some, 'found') && pass_(some, 'usable') && Math.abs(some.rows[0].usable - 141 / 150) < 0.01, `9 s of 150 left out: ${some.checks[0].value}, ${some.checks[1].value}`)
  ok(!pass_(most, 'usable') && !pass_(run(new Uint8Array(N).fill(1)), 'found'), 'too little signal fails its own check, and none at all fails both')
  const m = some.rows[0].moves
  ok(m.length === 4 && m[0].backS === 7 && m[1].backS === 4 && m[2].backS === 0, `back ${m[0].backS} and ${m[1].backS} s after the first two moves; the third never lost track`)
  // Norm, 2026-12-29: drift in one short stretch read as upside down, though every breath rose.
  const bad = mark([[21, 27], [51, 57], [81, 90], [111, 115]]), up = (sign, slope) => {
    const cam = b.pacer.v.map((v, i) => sign * v + slope * Math.max(0, i / 10 - 90))
    const score = { camera: { onsets: on, breaths: [] }, blocks: [{ trace: { t: b.pacer.t, cam }, camOnsets: on, camBad: bad }] }
    return pass_(scorePacerSession({ blocks: [b], score, live: [] }), 'up')
  }
  ok(up(1, 0) && up(1, -0.15) && up(1, 0.15), 'an upright trace reads as up, with drift either way')
  ok(!up(-1, 0) && !up(-1, -0.15) && !up(-1, 0.15), 'an upside-down one does not, with or without drift')
  const lost = run(mark([[21, 50]])).rows[0].moves[0]
  ok(lost.backS === null && lost.judged < lost.asked, 'a move it does not recover from before the next is marked so')
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
