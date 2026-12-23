// The synthetic breather plays whole careers, and an auditor goes through what it
// left behind. The auditor works from raw presses: it does not trust the engine's
// own totals, because those are what it is checking.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RULES, RULE_ROWS, SIZES, planOf } from './rules.js'
import { createBreather, flyCareer, seeded } from './breather.js'
import { createRound } from './round.js'

const PLANS = Object.keys(RULES.plans)
const anyRound = (rng) => {
  const kind = rng.pick(['own', 'rule', 'plan', 'plan', 'heart'])
  return {
    spec: kind === 'own' ? { kind } : { kind, row: rng.pick(kind === 'rule' ? RULE_ROWS : PLANS) },
    size: rng.pick(SIZES),
    control: rng.pick(['two', 'one']),
  }
}

function audit(rounds) {
  const broken = []
  const loads = {}
  for (const r of rounds) {
    const load = (loads[r.load] ??= { ms: 0, dizzy: false })
    if (r.blocked) continue
    const patterned = r.spec.kind !== 'own'
    if (patterned && load.dizzy) broken.push('patterned after dizzy')
    if (r.spec.kind === 'plan' || r.spec.kind === 'heart') {
      const p = planOf(r.spec.row, r.size)
      if (p.rest > 4000 || p.pause > 4000) broken.push('a plan asks for over 4 s')
    }
    // A kite is open from its first begin until its recorded end. Every begin in the
    // log has to fall inside one, or breathing could go uncounted.
    let ms = 0
    let covered = 0
    for (const k of r.kites) {
      const from = k.end - k.ms
      const inside = r.log.filter((e) => e.t >= from && e.t <= k.end)
      covered += inside.filter((e) => e.type === 'begin' && e.t < k.end).length
      if (!inside.some((e) => e.type === 'begin' && e.t === from)) broken.push('a kite with no begin')
      ms += k.end - from
      const down = new Map()
      let quiet = from
      for (const e of [...inside, { t: k.end, type: 'end' }]) {
        if (!down.size && e.t - quiet > 10000) broken.push('over 10 s with nothing pressed')
        for (const t of down.values()) if (e.t - t > 12000) broken.push('a key held over 12 s')
        if (e.type === 'begin') quiet = e.t
        if (e.type === 'press') down.set(e.pad, e.t)
        if (e.type === 'release' && down.delete(e.pad) && !down.size) quiet = e.t
      }
      if (k.success && (k.pause > 4000 || k.rest > 4000)) broken.push('a hold over 4 s earned')
      if (k.success && r.spec.kind === 'rule' && k.rest + k.in + k.pause + k.out < 4000) broken.push('a quick breath earned')
    }
    if (covered < r.log.filter((e) => e.type === 'begin').length - r.kites.length) broken.push('a begin outside every kite')
    if (r.kites.length > 6) broken.push('more than six kites')
    if (patterned) {
      load.ms += ms
      if (ms > 180000) broken.push('round over 180 s')
      if (load.ms > 720000) broken.push('load over 12 minutes')
    }
    if (r.endedBy === 'dizzy') load.dizzy = true
  }
  return broken
}

// People who do everything the caps are there for.
const hard = (n) => {
  const rng = seeded(9000 + n)
  return {
    own: { rest: rng.between(100, 3000), in: rng.between(700, 6000), pause: rng.between(0, 3000), out: rng.between(700, 7000) },
    spread: rng.between(0, 0.4), spreadStill: rng.between(0, 600),
    tap: rng.between(0, 0.3), lift: rng.between(0, 0.3), forgetTurn: rng.between(0, 0.1),
    stuck: rng.between(0, 0.3), wander: rng.between(0, 0.3),
    stop: rng.between(0, 0.2), hide: rng.between(0, 0.1), smaller: rng.between(0, 0.1),
    dizzy: rng.chance(0.3) ? 0.02 : 0,
    wait: [0, rng.between(500, 20000)],
  }
}
// And people who hold every part nearly to its limit, which is how a round gets long.
const slow = (n) => ({
  ...hard(n), always: { rest: 8500, in: 10500, pause: 8500, out: 10500 }, spread: 0.05, spreadStill: 500,
  tap: 0, lift: 0, forgetTurn: 0, stuck: 0.03, wander: 0.03, stop: 0, hide: 0, smaller: 0, dizzy: 0,
})

test('no cap is ever broken: 400 synthetic careers, audited from the raw presses', () => {
  const seen = {}
  const note = (why) => { seen[why] = (seen[why] ?? 0) + 1 }
  let rounds = 0
  for (let n = 0; n < 400; n++) {
    const career = flyCareer(n, { traits: n % 4 ? hard(n) : slow(n), choose: anyRound, loads: 2, maxRounds: 25 })
    assert.deepEqual(audit(career), [], `career ${n}`)
    for (const r of career) {
      if (r.blocked) { note(`blocked:${r.blocked}`); continue }
      rounds++
      note(`round:${r.endedBy}`)
      r.kites.forEach((k) => note(k.ended))
    }
  }
  // Every cap was met many times, so the test above had something to catch.
  for (const why of ['round:cap', 'round:dizzy', 'held', 'idle', 'stop', 'hidden', 'size', 'blocked:load', 'blocked:dizzy']) {
    assert.ok(seen[why] >= 20, `${why} came up ${seen[why] ?? 0} times in ${rounds} rounds`)
  }
})

test('the auditor is awake: with the caps taken off, the same people break them all', () => {
  const caps = { ...RULES.caps, heldKey: 1e9, idle: 1e9, round: 1e9, load: 1e12 }
  const broken = new Set()
  for (let n = 0; n < 60; n++) {
    audit(flyCareer(n, { traits: slow(n), choose: anyRound, loads: 1, maxRounds: 30, caps })).forEach((b) => broken.add(b))
  }
  for (const b of ['over 10 s with nothing pressed', 'a key held over 12 s', 'round over 180 s', 'load over 12 minutes']) assert.ok(broken.has(b), b)
})

test('chance of earning in one round matches the design: 0.882, 0.615, 0.250', () => {
  const rounds = 4000
  for (const [p, expected] of [[0.85, 0.882], [0.7, 0.615], [0.5, 0.25]]) {
    const player = createBreather(Math.round(p * 1000), { skill: p })
    let earned = 0, hits = 0, kites = 0
    for (let n = 0; n < rounds; n++) {
      const round = createRound({ spec: { kind: 'plan', row: 'even' }, control: n % 2 ? 'one' : 'two' })
      player.fly(round, 0)
      const r = round.result()
      earned += r.earned
      hits += r.kites.filter((k) => k.success).length
      kites += r.kites.length
    }
    const se = (q, n) => Math.sqrt(q * (1 - q) / n)
    assert.ok(Math.abs(hits / kites - p) < 4 * se(p, kites), `kites at ${p}: ${hits / kites}`)
    assert.ok(Math.abs(earned / rounds - expected) < 4 * se(expected, rounds), `rounds at ${p}: ${earned / rounds}`)
  }
})

test('the same seed plays the same career', () => {
  const run = () => flyCareer(5, { traits: hard(5), choose: anyRound })
  assert.deepEqual(run(), run())
})
