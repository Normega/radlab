// Whole careers by synthetic players, and an auditor that goes through every step of them.
// The auditor counts from the stored facts itself: derive() is what it is checking.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPlayer, PLAYERS, usual } from './player.js'
import { derive } from './derive.js'
import { fact } from './facts.js'
import { nextStep, mayBegin, roundFor, flightFor } from './next.js'
import { homeView, listView, chartView, profileView, recapView, levelsView } from './views.js'
import { LEVELS, keyOf } from './levels.js'
import { dateOf } from './days.js'

const ORDER = ['new', 'met', 'level2', 'level3', 'byheart', 'lastflight', 'ended', 'level4', 'level5', 'relayed']
const patterned = (f) => f.spec.kind !== 'own'
const quicker = (f) => !!f.spec.cell?.endsWith('.quicker')

// Four of the last five scored kites at one size, straight from the kite facts.
function earnedOf(begun, kites, answers) {
  let window = []
  let size = null
  let earned = false
  for (const f of kites) {
    if (f.kite.size !== size) { size = f.kite.size; window = [] }
    if (!f.kite.scored || (begun.spec.row === 'matched' && begun.spec.kind === 'rule' && f.slot === 0)) continue
    const answer = answers.find((a) => a.slot === f.slot)
    window.push(begun.spec.programme === 'frames' && begun.spec.kind === 'listen' ? wasFit(f) && !!answer?.right : wasFit(f))
    earned ||= window.slice(-5).filter(Boolean).length >= 4
  }
  return earned && (!begun.spec.gated || !!answers.find((a) => a.slot === 'round')?.right)
}
const wasFit = (f) => f.kite.success === true || (f.fit ?? false)

export function audit() {
  const broken = []
  const say = (what) => { if (!broken.includes(what)) broken.push(what) }
  let career = 0
  let ranks = 0
  let steps = 0
  return {
    broken,
    get steps() { return steps },
    watch({ facts, state, now, tz, step, added }) {
      steps++
      const at = ORDER.indexOf(state.career)
      if (at < career) say(`career went back to ${state.career}`)
      career = at
      if (state.hill.count < ranks) say('the hill lost a round')
      ranks = state.hill.count

      if (added?.type === 'begun') {
        // The day as the game sees it, and everything in it counted here again.
        const dayOf = new Map(state.rounds.map((r) => [r.id, r.day]))
        const begunAs = new Map(facts.filter((f) => f.type === 'begun').map((f) => [f.round, f]))
        const day = dayOf.get(added.round)
        const mine = [...begunAs.values()].filter((f) => dayOf.get(f.round) === day)
        const ids = new Set(mine.map((f) => f.round))
        const kites = facts.filter((f) => f.type === 'kite' && ids.has(f.round))
        const flights = mine.filter((f) => f.spec.kind === 'flight').reduce((n, f) => n + (kites.filter((k) => k.round === f.round).length > 6 ? 2 : 1), 0)
        const counted = mine.filter((f) => patterned(f) && f.spec.kind !== 'flight').length
        if (counted + Math.max(0, flights - 2) > 6) say('more than six rounds in a day')
        const quick = mine.filter(quicker)
        if (quick.length > 2) say('more than two quicker rounds in a day')
        if (quicker(added)) {
          const before = mine.filter((f) => patterned(f) && f !== added).at(-1)
          const last = before && facts.filter((f) => f.round === before.round && (f.type === 'kite' || f.type === 'ended')).at(-1)
          if (before && quicker(before) && added.at - (last?.at ?? before.at) < 600000 - 60000) say('two quicker rounds back to back')
          const off = facts.findLast((f) => f.type === 'ended' && f.how === 'dizzy' && begunAs.has(f.round) && quicker(begunAs.get(f.round)))
          if (off && !facts.some((f) => f.type === 'quickerOn' && f.at > off.at)) say('a quicker round after quicker was switched off')
        }
        if (patterned(added)) {
          const flown = kites.filter((k) => patterned(mine.find((f) => f.round === k.round)))
          const aside = facts.filter((f) => f.type === 'time' && ids.has(f.round)).reduce((sum, f) => sum + f.ms, 0)
          if (aside + flown.reduce((sum, k) => sum + k.kite.ms, 0) >= 720000) say('begun after the 12 minutes')
          if (facts.some((f) => f.type === 'ended' && f.how === 'dizzy' && dayOf.get(f.round) === day)) say('a patterned round after dizzy')
          // F1: a planned round in a new day is four hours after the last one.
          const before = facts.findLast((f) => f.type === 'kite' && f.round !== added.round && patterned(begunAs.get(f.round)))
          if (before && dayOf.get(before.round) !== day && added.at - before.at < 4 * 3600000) say('a new day too soon')
        }
        const last = facts.findLast((f) => f.type === 'kite' && f.round !== added.round)
        if (last && added.at - last.at < 19000) say('no break')
        const press = facts.findLast((f) => f.type === 'dizzy' || (f.type === 'ended' && f.how === 'dizzy'))
        if (press && added.at - press.at < 599000) say('breathing within ten minutes of a dizzy press')
        if (mine.filter((f) => f.key.startsWith('day.')).length > 1) say('two daily rounds in a day')
        // What was flown had to be open.
        const [level, row] = added.key.split('.')
        const l = LEVELS.find((x) => String(x.id) === level)
        if (l && row !== 'own' && !state.levels[l.id].open) say(`flew ${added.key} while it was locked`)
        if (row === 'changing' && !['even', 'longTail', 'square'].every((r) => state.rows[keyOf(l.id, r)].earned)) say('changing wind too early')
      }

      if (step) {
        if (step.type === 'round' && mayBegin(state, step) !== null) say(`offered a round that may not begin: ${step.key} ${mayBegin(state, step)}`)
        if (step.type === 'free' && step.step && mayBegin(state, step.step) !== null) say('nothing at all to do')
        if (step.type === 'free' && !step.step && !(step.restUntil > now && step.restUntil <= now + 600000)) say('shut out for longer than ten minutes')
        if (state.day.dizzy && ['meeting', 'closing', 'offer', 'ending'].includes(step.type)) say(`${step.type} on a day with a dizzy press`)
        // Told that today is closed only when it is.
        if (step.type === 'free' && step.why === 'six' && state.day.sixUsed < 6) say('sent home early')
        for (const view of [homeView, chartView, profileView, levelsView]) view(state)
        for (const l of LEVELS) listView(state, l.id)
        if (state.rounds.length) recapView(state, state.rounds.at(-1).id)
        if (homeView(state).buttons.length > 3) say('more than three buttons')
        for (const which of ['calm', 'lively']) {
          const flight = flightFor(state, which)
          if (flight?.choices.length && !flight.choices.every((n) => mayBegin(state, flightFor(state, which, { rounds: n })) === null)) say('a flight that may not begin')
        }
      }
      if (now < 0 || !tz) say('no clock')
    },
    // At the end: nothing earned that the kites do not show.
    close(state, facts) {
      const support = {}
      for (const b of facts.filter((f) => f.type === 'begun')) {
        const kites = facts.filter((f) => f.type === 'kite' && f.round === b.round)
        const answers = facts.filter((f) => f.type === 'answer' && f.round === b.round)
        // A listening kite is stored before its question, so its fit is read from the state.
        const r = state.rounds.find((x) => x.id === b.round)
        const told = b.spec.kind === 'listen' ? kites.map((f) => ({ ...f, fit: ['yes', 'held'].includes(r.slots[f.slot]) || r.kites[f.slot].failed[0] === 'answer' })) : kites
        if (earnedOf(b, told, answers)) support[b.key] = (support[b.key] ?? 0) + 1
      }
      for (const row of Object.values(state.rows)) {
        if (row.key === '1.own') continue
        if (row.count !== (support[row.key] ?? 0)) say(`${row.key} says ${row.count}, its kites say ${support[row.key] ?? 0}`)
        if (row.earned !== row.count > 0) say(`${row.key} is earned with no count`)
      }
      for (const l of LEVELS) if (state.levels[l.id].open && l.after !== null && l.after !== 'ending' && state.levels[l.after].left.length) say(`${l.id} is open too early`)
    },
  }
}

export function career(name, seed, more = {}) {
  const auditor = audit()
  const { days, ...how } = PLAYERS[name]
  const player = createPlayer(seed, { ...how, watch: auditor.watch, ...more })
  const roundsIn = () => player.facts.filter((f) => f.type === 'begun').length
  let endedAt = null
  let idle = 0
  let after = 0                                        // days since there was nothing new left
  for (let d = 0; d < days && after < 6; d++) {
    const before = roundsIn()
    const why = player.playDay()
    if (player.state.ended && !endedAt) endedAt = { day: d + 1, rounds: roundsIn(), counted: player.state.rounds.filter((r) => r.patterned).length }
    if (player.state.career === 'relayed') after++
    // Before the ending, a day someone plays always has a round in it.
    idle = !player.state.ended && why !== 'away' && roundsIn() === before ? idle + 1 : 0
    if (idle > 1) auditor.broken.push(`stuck on day ${d + 1}`)
  }
  auditor.close(player.state, player.facts)
  return { player, auditor, endedAt }
}

for (const name of Object.keys(PLAYERS)) {
  test(`${name}: every cap holds, nothing is earned unshown, never stuck, and the ending is reached`, () => {
    for (let seed = 1; seed <= (name === 'struggling' ? 1 : 2); seed++) {
      const { player, auditor, endedAt } = career(name, seed)
      assert.deepEqual(auditor.broken, [], `${name} ${seed}`)
      assert.ok(auditor.steps > 300)
      assert.ok(endedAt, `${name} ${seed} had not ended after ${player.day} days: ${player.state.career}`)
    }
  })
}

const plain = (state) => JSON.stringify(state, (k, v) => (v instanceof Map ? [...v] : v))
test('the same facts in any order, and twice over, give the same state', () => {
  for (const name of ['keen', 'dizzy', 'traveller', 'quitter']) {
    const { player } = career(name, 4)
    const { facts, state, now } = player
    const tz = state.tz
    const expected = plain(derive(facts, { now, tz }))
    let seed = 7
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let n = 0; n < 5; n++) {
      const mixed = [...facts, ...facts.slice(0, 50)].map((f) => ({ f: structuredClone(f), at: next() })).sort((a, b) => a.at - b.at).map((x) => x.f)
      assert.equal(plain(derive(mixed, { now, tz })), expected, name)
    }
    assert.equal(plain(derive(facts.map((f) => Object.freeze(f)), { now, tz })), expected)
  }
})

test('two devices, apart and then together: one day, one count', () => {
  const player = createPlayer(11, { traits: { skill: () => 1 } })
  player.playDay()
  const morning = player.facts.length
  const at = Date.UTC(2027, 0, 5, 9)
  const fly = (id, more) => {
    const other = createPlayer(id, { traits: { skill: () => 1 }, start: at + more })
    player.facts.slice(0, morning).forEach((f) => other.facts.push(f))
    other.look()
    for (let n = 0; n < 4; n++) other.flyRound(roundFor(other.state, '1.longTail'))
    return other.facts.slice(morning)
  }
  const both = [...player.facts, ...fly(21, 0), ...fly(22, 3600000)]
  const s = derive(both, { now: at + 7200000, tz: 'UTC' })
  assert.equal(s.day.sixUsed, 8)                       // summed, and nothing taken away
  assert.equal(s.rows['1.longTail'].count, player.state.rows['1.longTail'].count + 8)
  assert.equal(mayBegin(s, roundFor(s, '1.longTail')), 'six')
})

test('changing the zone back and forth never makes more than a day a day', () => {
  const zones = ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Tokyo', 'America/Toronto']
  const player = createPlayer(5, { traits: { skill: () => 0.6 } })
  player.playDay()
  const { day } = player.state
  for (let n = 0; n < 30; n++) {
    player.setZone(zones[n % 4])
    player.wait(60000)
    assert.equal(player.state.day.sixUsed, day.sixUsed)
  }
  // Over three real days, at most three days' rounds.
  const counted = () => player.state.rounds.filter((r) => r.patterned).length
  const before = counted()
  for (let hour = 0; hour < 72; hour++) {
    player.wait(3600000)
    for (const z of zones) {
      player.setZone(z)
      while (mayBegin(player.state, roundFor(player.state, '1.longTail')) === null) player.flyRound(roundFor(player.state, '1.longTail'))
    }
  }
  assert.ok(counted() - before <= 18, `${counted() - before}`)
})

test('a clock set back, or forward and back, opens nothing', () => {
  const player = createPlayer(8, { traits: { skill: () => 0.7 } })
  player.playDay()
  assert.equal(player.state.day.sixUsed, 6)
  const flyable = () => mayBegin(player.state, roundFor(player.state, '1.longTail')) === null
  player.wait(-5 * 3600000)
  assert.equal(flyable(), false)
  player.wait(5 * 3600000 + 10 * 86400000)             // a guest's clock is their own: this does open a day
  assert.equal(flyable(), true)
  player.flyRound(roundFor(player.state, '1.longTail'))
  player.wait(-10 * 86400000)                          // F2: put right, that round is today's as well
  assert.equal(flyable(), false)
  player.add(fact.clock(player.stamp(), player.state.clock))
  assert.equal(flyable(), false)
  player.wait(86400000)
  let more = 0
  while (flyable() && more < 20) { player.flyRound(roundFor(player.state, '1.longTail')); more++ }
  assert.equal(more, 6)
})

test('the auditor is awake: broken limits are noticed', () => {
  const caught = new Set()
  for (const [config, traits, habits, who = 'keen'] of [
    [{ REST_S: 0 }, { dizzy: 0.015 }, {}, 'dizzy'],
    [{ DAILY_SIX: 9 }, {}, { perDay: 9 }],
    [{ BREAK_S: 0 }, {}, {}],
  ]) career(who, 2, { config, traits: { skill: usual, ...traits }, habits: { ...PLAYERS[who].habits, ...habits } }).auditor.broken.forEach((b) => caught.add(b))
  for (const b of ['more than six rounds in a day', 'no break', 'breathing within ten minutes of a dizzy press']) assert.ok(caught.has(b), `${b}: ${[...caught]}`)
  assert.equal(dateOf(Date.UTC(2027, 0, 4, 3, 59), 'UTC') + 1, dateOf(Date.UTC(2027, 0, 4, 4), 'UTC'))
})

test('nobody is offered more than the day allows by asking for the next step', () => {
  const { player } = career('keen', 9)
  const s = player.state
  assert.ok(['free', 'cap', 'round', 'offer'].includes(nextStep(s).type))
})
