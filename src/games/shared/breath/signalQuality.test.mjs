// Headless checks for telling movement from breathing, and for learning again
// afterwards, on simulated video. The cut-offs themselves came from recordings.
//   node src/games/shared/breath/signalQuality.test.mjs   (also in `npm test`)

import { createSimPerson } from './cameraBreath.js'
import { createCameraProcessor } from './cameraProcessor.js'
import { createLiveBreath } from './liveBreath.js'
import { censored } from './signalQuality.js'
import { blockFor, buildSessionFile, cameraTrace, stepById } from './cameraScopeSession.js'

let pass = 0, fail = 0
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ok', msg) } else { fail++; console.log('  ✗ FAIL', msg) } }
const w = 240, h = 400, fps = 10, period = 5
const person = createSimPerson({ w, h })
const breath = (s) => 3 * (0.5 - 0.5 * Math.cos(2 * Math.PI * s / period))
const go = (s, at, over = 0.4) => Math.min(1, Math.max(0, (s - at) / over))

function run(pose, seconds) {
  const cam = createCameraProcessor({ w, h, record: true }), live = createLiveBreath()
  for (let i = 0; i < seconds * fps; i++) {
    const s = cam.pushFrame(i * 1000 / fps, person.frame(pose(i / fps)))
    if (s?.ready) live.push(s.t, s.v, s.held, s.why)
  }
  const left = (a, b) => cam.spans.reduce((sum, x) => sum + Math.max(0, Math.min(b * 1000, x.t1 + 100) - Math.max(a * 1000, x.t0)), 0) / 1000
  return { cam, live, left, whys: cam.spans.map(x => x.why) }
}

console.log('\n1. Breathing alone, and people behind')
{
  const r = run(s => ({ up: breath(s) }), 70)
  ok(r.left(0, 70) === 0, 'steady breathing: nothing left out in 70 s')
  const behind = run(s => ({ up: breath(s), visitor: s > 35 && s < 41 ? (s - 35) / 6 : null }), 70)
  // 4.7 s with the first wait after a movement (0.7 s), 6.7 s with 2 s; the limit was 6 before that change
  ok(behind.left(0, 70) < 8, `someone crossing behind: ${behind.left(0, 70).toFixed(1)} s left out`)
}

console.log('\n2. A change of position is seen, then breathing is picked up again')
{
  const r = run(s => ({ up: breath(s) + 40 * go(s, 40), side: 25 * go(s, 40) }), 90)
  const first = r.cam.spans.find(x => x.t0 > 30000)
  ok(first && Math.abs(first.t0 - 40000) < 800 && first.why === 'Moving', `seen ${first ? ((first.t0 - 40000) / 1000).toFixed(1) : '?'} s after it began`)
  ok(r.cam.relearned.some(t => t > 49000 && t < 60000), 'the tiles are learned again within 20 s')
  ok(r.left(60, 90) < 2, `from 20 s after, ${r.left(60, 90).toFixed(1)} s of 30 left out`)
  const after = r.live.breaths.filter(b => b.on > 60000).length
  ok(after >= 4, `${after} breaths counted in the last 30 s of 5 or 6`)
  const early = r.cam.relearned.filter(t => t > 40000 && t < 49500)
  ok(early.length === 0, 'and not before 9 s of clean signal')
}

console.log('\n3. A movement in a hold is not a breath')
{
  const pose = (s) => ({ up: s < 40 ? breath(s) : s > 55 ? breath(s - 55) : 30 * (go(s, 46) - go(s, 48)), side: 20 * (go(s, 46) - go(s, 48)) })
  const r = run(pose, 80), inHold = r.live.breaths.filter(b => b.on > 41500 && b.on < 54500)
  ok(inHold.length === 0 && r.left(45, 50) > 1, `none counted, ${r.left(45, 50).toFixed(1)} s left out`)
}

console.log('\n4. Leaving out, after the fact')
{
  const t = Array.from({ length: 200 }, (_, i) => i * 100), steps = t.map((x) => ({ flag: x === 5000, why: x >= 5000 && x <= 7000 ? 'Moving' : x >= 12000 && x < 13000 ? 'Not sure' : null }))
  const out = censored(t, steps)
  ok(out.includes(4300) && !out.includes(4200) && out.includes(7000) && !out.includes(7100), '0.7 s before a flag and 2 s after')
  ok(out.includes(9000) && !out.includes(8900) && !out.includes(13000), 'and the 3 s that showed the pattern did not fit')
  ok(censored(t, t.map(() => ({ flag: false, why: null }))).length === 0, 'nothing when nothing is wrong')
}

console.log('\n5. The scored trace leaves out the same, and the file says when')
{
  const step = stepById('calm'), pose = (s) => ({ up: breath(s) + 40 * go(s, 50), side: 25 * go(s, 50) })
  const { cam } = run(pose, 90), blocks = [blockFor(step, 5000), blockFor(stepById('pace10'), 36000, 89000, { seed: 1 })]
  const c = cameraTrace(cam.grid, blocks), lost = c.lost.filter(t => t > 40000)
  ok(lost.length && lost[0] > 48500 && lost[0] < 50500, `scoring leaves out from ${(lost[0] / 1000).toFixed(1)} s, the move was at 50`)
  ok(c.relearned.some(t => t > 59000), 'and learns the tiles again')
  const file = JSON.parse(buildSessionFile({ startT: 0, wallMs: 0, camInfo: {}, grid: cam.grid, tag: null, blocks, events: [], meta: {}, summary: null, left: cam }))
  ok(file.left_out.spans.length === cam.spans.length && file.left_out.relearned.length === cam.relearned.length && file.quality, 'the saved file lists what the live view left out')
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
