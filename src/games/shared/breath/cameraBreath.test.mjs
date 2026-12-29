// Headless checks for Camera Scope's movement tracker, on simulated video.
//   node src/games/shared/breath/cameraBreath.test.mjs   (also in `npm test`)

import { createCameraProcessor } from './cameraProcessor.js'
import { planeToGray, createTileTracker, createSimPerson, workingSize, learnWeights, toGray, correlation } from './cameraBreath.js'

let pass = 0, fail = 0
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ok', msg) } else { fail++; console.log('  ✗ FAIL', msg) } }
const w = 240, h = 400, fps = 10
const person = createSimPerson({ w, h })

// pose(s) → what the simulated camera sees; pose.up is the true breath
function run(pose, seconds, person_ = person) {
  const pr = createCameraProcessor({ w, h }), truth = [], v = []
  for (let i = 0; i < seconds * fps; i++) {
    const p = pose(i / fps), r = pr.pushFrame(i * 1000 / fps, person_.frame(p))
    if (r?.ready && i > seconds * fps - 20 * fps) { truth.push(p.up); v.push(r.v) }
  }
  return { pr, r: correlation(v, truth), n: v.length }
}
const breath = (amp, period = 5) => (s) => amp * (0.5 - 0.5 * Math.cos(2 * Math.PI * s / period))
const wave = (s, f) => Math.sin(2 * Math.PI * f * s)

console.log('\n1. Frame size and grey')
{
  const p = workingSize(720, 1280), l = workingSize(1280, 720)
  ok(p.w === 360 && p.h === 640 && l.w === 640 && l.h === 360, `portrait ${p.w}x${p.h}, landscape ${l.w}x${l.h}`)
  ok(Math.abs(toGray(Uint8Array.from([255, 255, 255, 255]), new Float32Array(1))[0] - 255) < 0.01, 'white is 255')
}

{
  // 3 x 2 picture in rows of 5 bytes, 4 bytes in: what a phone hands over
  const bytes = Uint8Array.from([9, 9, 9, 9, 16, 100, 235, 7, 7, 40, 50, 60, 7, 7]), at = { offset: 4, stride: 5 }
  ok([...planeToGray(bytes, at, 3, 2, new Float32Array(6))].join() === '16,100,235,40,50,60', 'a brightness plane is read row by row, padding left out')
  const v = planeToGray(bytes, at, 3, 2, new Float32Array(6), false)
  ok(Math.abs(v[0]) < 1e-4 && Math.abs(v[2] - 255) < 1e-3, 'video levels stretch to 0-255')
}

console.log('\n2. Breathing is followed, up = inhale')
for (const amp of [1, 2, 8]) {
  const r = run(s => ({ up: breath(amp)(s) }), 34)
  ok(r.r > 0.97, `${amp} px breath: r = ${r.r.toFixed(3)} with the true movement, right way up`)
}

console.log('\n3. Other movement is told apart from breathing')
{
  const b = breath(2.5), plain = createSimPerson({ w, h, plain: true })
  const sway = s => 4 * wave(s, 0.11) + 1.5 * wave(s, 0.31)
  const cases = [
    ['body swaying 4 px', s => ({ up: b(s), side: sway(s) })],
    ['the same in a plain shirt', s => ({ up: b(s), side: sway(s) }), plain],
    ['phone shaking 2 px', s => ({ up: b(s), shakeX: 1.5 * wave(s, 0.23), shakeY: 2 * wave(s, 0.17) })],
    ['light rising and falling 8%', s => ({ up: b(s), gain: 1 + 0.08 * wave(s, 0.13) })],
    ['someone walking behind', s => ({ up: b(s), visitor: ((s / 9) % 1) * 1.4 - 0.2 })],
  ]
  for (const [name, pose, who] of cases) {
    const r = run(pose, 45, who)
    ok(r.r > 0.85, `${name}: r = ${r.r.toFixed(3)}`)
  }
}

console.log('\n3a. As a phone camera delivers it')
{
  const b = breath(1.5), dim = { smoothNoise: true, noise: 3 }
  const cases = [
    ['smeared noise, patterned wall', createSimPerson({ w, h, ...dim })],
    ['smeared noise, blank wall', createSimPerson({ w, h, ...dim, blankWall: true })],
    ['blank wall and plain shirt', createSimPerson({ w, h, smoothNoise: true, blankWall: true, plain: true })],
  ]
  for (const [name, who] of cases) {
    const r = run(s => ({ up: b(s) }), 45, who)
    ok(r.r > 0.95, `${name}: r = ${r.r.toFixed(3)}`)
  }
  const wall = createSimPerson({ w, h, ...dim, blankWall: true }), tr = createTileTracker({ w, h })
  for (let i = 0; i < 40; i++) tr.push(wall.frame())
  const room = createCameraProcessor({ w, h }).border.filter(k => tr.last.ok[k]).length
  ok(room === 0, 'no tile of a blank wall is trusted')
  const pr = createCameraProcessor({ w, h })
  for (let i = 0; i < 15 * 20; i++) pr.pushFrame(i * 1000 / 15, person.frame())
  ok(Math.abs(pr.grid.t.length - 200) <= 3, `15 frames a second are stored at 10 a second (${pr.grid.t.length} in 20 s)`)
}

console.log('\n3b. Nothing there, nothing claimed')
{
  ok(run(() => ({ up: 0, empty: true }), 40).n === 0, 'an empty chair gives no trace')
  ok(run(() => ({ up: 0 }), 40).n === 0, 'a person who never moves gives no trace')
  const moved = (gain) => {
    const tr = createTileTracker({ w, h })
    tr.push(person.frame())
    const r = tr.push(person.frame({ gain }))
    const a = Array.from(r.up).filter((_, k) => r.ok[k]).map(Math.abs).sort((x, y) => x - y)
    return a[Math.floor(a.length / 2)]
  }
  const same = moved(1), brighter = moved(1.1)
  ok(brighter < same + 0.1, `a 10% brighter frame reads as ${brighter.toFixed(2)} px, sensor noise alone as ${same.toFixed(2)} px (median tile)`)
}

console.log('\n4. A jump is not credited as breathing')
{
  const tr = createTileTracker({ w, h })
  tr.push(person.frame()); tr.push(person.frame())
  tr.push(person.frame({ up: 60 }))
  ok(tr.lost > 5, `${tr.lost} tiles report a lost patch after a 60 px jump`)
  for (let i = 0; i < 3; i++) tr.push(person.frame({ up: 60 }))
  ok(tr.lost === 0, 'and all are tracking again within three frames')
}

console.log('\n5. Weights ignore noise')
{
  const T = 200, noise = () => Math.random() - 0.5
  const s = Array.from({ length: 6 }, (_, k) => Float64Array.from({ length: T }, (_, i) => (k < 3 ? Math.sin(2 * Math.PI * i / 40) : 0) + 0.3 * noise()))
  const { w: W } = learnWeights(s, null, 10)
  const good = W[0] + W[1] + W[2]
  ok(good > 0.95, `three breathing tiles carry ${(good * 100).toFixed(0)}% of the weight`)
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
