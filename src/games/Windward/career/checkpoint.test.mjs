// derive() keeps most of the career between calls. deriveAfresh() keeps nothing. They have to
// give the same state for the same facts, whatever came before.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPlayer, PLAYERS, usual } from './player.js'
import { createBook } from './testkit.js'
import { derive, deriveAfresh } from './derive.js'
import { roundFor, nextStep } from './next.js'
import { homeView } from './views.js'
import { fact, createStamp } from './facts.js'

const plain = (x) => JSON.stringify(x, (k, v) => (v instanceof Map ? [...v].sort((a, b) => a[0] - b[0]) : v))
// The whole state is long. Every step compares all of it but the old rounds and days, and
// every so often those too.
const near = (s) => plain({ ...s, rounds: [s.rounds.length, ...s.rounds.slice(-3)], days: [...s.days].slice(-3), hut: { ...s.hut, heard: s.hut.heard.slice(-3) } })
function agree(facts, options, how, whole = true) {
  const quick = derive(facts, options)
  const slow = deriveAfresh(facts, options)
  const as = whole ? plain : near
  if (as(quick) !== as(slow)) assert.deepEqual(JSON.parse(as(quick)), JSON.parse(as(slow)), how)
  return quick
}
const dice = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647

for (const name of Object.keys(PLAYERS)) {
  test(`${name}: the same at every step of a career`, () => {
    const { days, ...how } = PLAYERS[name]
    let steps = 0
    const player = createPlayer(31, { ...how, watch: ({ facts, now, tz }) => agree(facts, { now, tz }, `${name} step ${steps}`, steps++ % 60 === 0) })
    for (let d = 0; d < Math.min(days, 22); d++) player.playDay()
    assert.ok(steps > 300, `${steps}`)
  })
}

test('time passing with no new fact: over a break, 04:00, a day, a year, and a little way back', () => {
  for (const name of ['keen', 'dizzy', 'traveller']) {
    const player = createPlayer(5, PLAYERS[name])
    for (let d = 0; d < 12; d++) player.playDay()
    const { facts, now } = player
    for (let i = facts.length - 80; i <= facts.length; i += 5) {
      const some = facts.slice(0, i)
      const from = some.at(-1).at
      for (const wait of [0, 5000, 25000, 700000, 1900000, 5 * 3600000, 86400000, 365 * 86400000, -3600000, -20 * 3600000, 10, -3 * 86400000, 60000]) {
        for (const tz of ['UTC', 'Asia/Tokyo', 'America/St_Johns']) agree(some, { now: from + wait, tz }, `${name} ${i} ${wait} ${tz}`, false)
      }
    }
    agree(facts, { now, tz: 'UTC' })
  }
})

test('facts in any order, twice over, or a few at a time', () => {
  const roll = dice(11)
  const player = createPlayer(6, PLAYERS.quitter)
  for (let d = 0; d < 14; d++) player.playDay()
  const { facts, now } = player
  const tz = 'UTC'
  const expected = plain(deriveAfresh(facts, { now, tz }))
  for (let n = 0; n < 6; n++) {
    const mixed = [...facts, ...(n % 2 ? facts.slice(0, 40).map((f) => ({ ...f })) : [])].map((f) => [roll(), f]).sort((a, b) => a[0] - b[0]).map(([, f]) => f)
    for (const size of [mixed.length, 300, 1]) {
      const from = size === 1 ? mixed.length - 60 : 0
      for (let i = from; i < mixed.length; i += size) agree(mixed.slice(0, i + size), { now, tz }, `mixed ${n} ${size} ${i}`, i + size >= mixed.length)
    }
    assert.equal(plain(derive(mixed, { now, tz })), expected)
  }
})

test('facts that come late from another device, one at a time or a round at a time', () => {
  const roll = dice(23)
  for (const name of ['keen', 'dizzy', 'freeBreather']) {
    const player = createPlayer(7, PLAYERS[name])
    for (let d = 0; d < 16; d++) player.playDay()
    const { facts } = player
    const rounds = [...new Set(facts.map((f) => f.round).filter(Boolean))]
    const away = new Set(rounds.filter(() => roll() < 0.06))
    const late = (f) => away.has(f.round) || (!f.round && roll() < 0.02) || roll() < 0.01
    const held = []
    let here = []
    facts.forEach((f, i) => {
      if (late(f)) held.push(f); else here = [...here, f]
      if (held.length && roll() < 0.05) {
        const [one] = held.splice(Math.floor(roll() * held.length), 1)
        const whole = one.round && roll() < 0.5 ? held.filter((x) => x.round === one.round) : []
        whole.forEach((x) => held.splice(held.indexOf(x), 1))
        // As the store gives them, in order; now and then as they arrived.
        here = [...here, one, ...whole]
        if (roll() < 0.8) here.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
      }
      if (i > 200) agree(here, { now: f.at + 100, tz: f.tz }, `${name} ${i}`, i % 90 === 0)
    })
  }
})

test('a clock that jumps about, is put right, and goes on for a year', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const roll = dice(seed * 1009)
    const player = createPlayer(seed, { traits: { skill: usual, dizzy: 0.01 }, habits: { sittings: [9] } })
    let steps = 0
    const check = (whole) => agree([...player.facts].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)), { now: player.now, tz: player.state.tz }, `clock ${seed} ${steps}`, whole ?? steps % 20 === 0)
    for (let d = 0; d < 4; d++) player.playDay()
    for (let n = 0; n < 60; n++) {
      steps++
      const jump = [0.2, 1, 3, 40, 400, -0.2, -2, -45, -390][Math.floor(roll() * 9)]
      if (roll() < 0.3) player.wait(Math.round(jump * 86400000))
      else player.wait(Math.round(roll() * 2 * 86400000))
      check()
      if (player.state.clock && roll() < 0.7) { player.add(fact.clock(player.stamp(), player.state.clock)); check() }
      const step = nextStep(player.state)
      if (step.type === 'round') player.flyRound(step)
      else player.add(fact.fly(player.stamp()))
      check()
    }
    check(true)
  }
})

test('two careers side by side, other limits, and records that could not be read', () => {
  const one = createPlayer(1, PLAYERS.keen)
  const two = createPlayer(2, PLAYERS.dizzy)
  for (let d = 0; d < 6; d++) { one.playDay(); two.playDay() }
  for (let i = 60; i < Math.min(one.facts.length, two.facts.length); i += 3) {
    for (const p of [one, two]) {
      const some = p.facts.slice(0, i)
      const now = some.at(-1).at + 1000
      agree(some, { now, tz: 'UTC' }, 'side by side', false)
      agree(some, { now, tz: 'UTC', config: { DAILY_SIX: 3, EXPLORE_PER_DAY: 1 } }, 'other limits', false)
      agree(some, { now, tz: 'UTC', unread: [{ fact: null, seenAt: now - 3600000 }] }, 'unread', false)
      agree(some, { now, tz: 'UTC', guarded: false }, 'unguarded', false)
    }
  }
})

test('a state already given out never changes', () => {
  const states = []
  const player = createPlayer(9, { ...PLAYERS.keen, watch: ({ state }) => { if (states.length < 400) states.push([state, near(state)]) } })
  for (let d = 0; d < 9; d++) player.playDay()
  const last = derive(player.facts, { now: player.now, tz: 'UTC' })
  const before = plain(last)
  player.playDay()
  assert.equal(plain(last), before)
  states.forEach(([state, was], i) => assert.equal(near(state), was, `${i}`))
})

test('nor when the round it was in is kept, and closes with time', () => {
  // An answer to an old round, during a new one: the checkpoint has to take in both.
  const book = createBook().upTo('level5').at('2027-03-08T12:00:00Z').round('5.even', 'SSSS', { end: 'cap' })
  const old = book.last
  for (let n = 0; n < 250; n++) book.add('seen', { what: `x${n}` })
  book.at('2027-03-10T12:00:00Z').round('2.even', 'SS').add('answer', { round: old, slot: 'round', question: 'q', choice: 0, right: true })
  const look = (wait) => agree(book.facts, { now: book.now + wait, tz: 'UTC' }, `${wait}`)
  look(0)
  const open = look(1000)
  const was = plain(open)
  assert.equal(open.open.over, false)
  assert.equal(look(40 * 60000).rounds.at(-1).over, true)
  assert.equal(plain(open), was)
  assert.equal(look(2000).open.over, false)
})

test('one more fact costs a small part of starting afresh', () => {
  const player = createPlayer(3, { traits: { skill: () => 0.8 } })
  for (let d = 0; d < 60; d++) player.playDay()
  const span = 90 * 86400000
  const facts = Array.from({ length: 12 }, (_, k) => player.facts.map((f) => ({ ...f, id: `${100 + k}${f.id}`, at: f.at + k * span, ...(f.round && { round: `${k}${f.round}` }) }))).flat()
  const time = (work) => { const t = performance.now(); work(); return performance.now() - t }
  const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1]
  const at = (i) => [facts.slice(0, i), { now: facts[i - 1].at + 500, tz: 'UTC' }]
  derive(...at(facts.length - 100))
  const quick = middle(Array.from({ length: 99 }, (_, i) => time(() => derive(...at(facts.length - 99 + i)))))
  const slow = middle(Array.from({ length: 5 }, () => time(() => deriveAfresh(...at(facts.length)))))
  assert.ok(quick < slow / 5, `${quick.toFixed(2)} ms against ${slow.toFixed(2)}`)
})

// ── two faults found while making this ──────────────────────────────────────

test('F2: once a clock is put right, what is flown after that is dated by the right clock', () => {
  const book = createBook().upTo('level2')
  const right = new Date(book.now).toISOString()
  book.at('2028-02-01T12:00:00Z').round('2.even').at(right)
  book.add('clock', book.state().clock).wait(3 * 86400).round('2.longTail', 'SS')
  let s = agree(book.facts, { now: book.now, tz: 'UTC' })
  assert.equal(nextStep(s).type, 'resume')
  assert.ok(book.now - s.rounds.find((r) => r.id === book.last).at < 60000)
  // When the wrong date comes round, nothing is lost and nothing is flown twice.
  book.at('2028-03-01T12:00:00Z')
  s = agree(book.facts, { now: book.now, tz: 'UTC' })
  assert.deepEqual([s.rows['2.even'].count, s.day.sixUsed, s.clock], [1, 0, null])
})
test('F10: an old record that cannot be read does not close today', () => {
  const book = createBook().upTo('level2').at('2027-03-10T12:00:00Z')
  const old = book.now - 3 * 86400000
  const before = book.now - 60000                      // today, before its first round
  book.round('2.even')
  const dizzy = (seenAt) => agree(book.facts, { now: book.now, tz: 'UTC', unread: [{ fact: null, seenAt }] }).day.dizzy
  assert.deepEqual([dizzy(old), dizzy(before), dizzy(book.now)], [false, true, true])
  assert.equal(roundFor(book.state(), '2.even').key, '2.even')
})

// ── one clock fact settles it (F2) ──────────────────────────────────────────

const DAY = 86400000
test('one clock fact settles everything that is ahead, whatever the times and the order, and after every restore', () => {
  const pool = createPlayer(12, PLAYERS.keen)
  for (let d = 0; d < 3; d++) pool.playDay()
  const seen = { none: 0, one: 0, edge: 0, clocks: 0, inside: 0 }
  for (let seed = 1; seed <= 400; seed++) {
    const roll = dice(seed * 7919)
    let now = Date.UTC(2027, 5, 1) + Math.floor(roll() * DAY) + (roll() < 0.3 ? 0.5 : 0)
    let facts = []
    let state = null
    let ids = 0
    // Times that sit on the edges on purpose: exactly a day ahead, a millisecond either side,
    // and ones used before.
    const used = []
    const time = () => {
      const kind = roll()
      const at = kind < 0.2 && used.length ? used[Math.floor(roll() * used.length)]
        : kind < 0.45 ? Math.round(now) + DAY + Math.floor(roll() * 5) - 2
          : kind < 0.6 ? Math.round(now) + Math.floor(roll() * 2 * DAY)
            : kind < 0.8 ? Math.round(now) + Math.floor(roll() * 500 * DAY)
              : Math.round(now) - Math.floor(roll() * 300 * DAY)
      used.push(at)
      return at
    }
    const one = () => {
      const at = time()
      const base = { id: `${seed}:${ids++}`, at, tz: ['UTC', 'Asia/Tokyo'][ids % 2] }
      const what = roll()
      if (what < 0.15) {                               // a clock fact of another device's, new or old in form
        seen.clocks++
        const past = time()
        return { ...base, type: 'clock', past, ...(roll() < 0.7 && { from: Math.min(past, time()) }), ...(roll() < 0.4 && { spans: [[past - 1000, past]] }) }
      }
      const copy = pool.facts[Math.floor(roll() * pool.facts.length)]
      return { ...copy, ...base, ...(copy.round && { round: `${seed}${copy.round}` }) }
    }
    // Whole rounds as well, moved together, as a restore brings them.
    const bunch = () => {
      const shift = time() - pool.facts[0].at
      const from = Math.floor(roll() * pool.facts.length / 2)
      const tag = `${seed}b${ids++}`
      return pool.facts.slice(from, from + 40).map((f) => ({ ...f, id: `${tag}${f.id}`, at: f.at + shift, ...(f.round && { round: tag + f.round }) }))
    }
    const look = () => {
      const options = { now, tz: 'UTC' }
      const quick = derive(facts, options)
      const slow = deriveAfresh(facts, options)
      assert.equal(near(quick), near(slow), `${seed}`)
      return quick
    }
    const stamp = createStamp({ now: () => now, tz: () => 'UTC', newId: () => `${seed}c${ids++}`, latest: () => state?.latest ?? 0 })
    for (let restore = 0; restore < 4; restore++) {
      const more = roll() < 0.3 ? bunch() : Array.from({ length: 1 + Math.floor(roll() * 8) }, one)
      facts = [...facts, ...more]
      if (roll() < 0.5) facts = facts.map((f) => [roll(), f]).sort((a, b) => a[0] - b[0]).map(([, f]) => f)
      state = look()
      if (state.clock) {
        if (Math.min(...facts.filter((f) => f.at > now + DAY).map((f) => f.at)) <= now + DAY + 3) seen.edge++
        const mine = fact.clock(stamp(), state.clock)
        if (facts.some((f) => f.type === 'clock' && f.past >= mine.at && (f.from ?? 0) <= mine.at)) seen.inside++
        facts = [...facts, mine]
        state = look()
        assert.equal(state.clock, null, `${seed} restore ${restore}`)
        seen.one++
      } else seen.none++
      homeView(state)
      // And it stays settled, with nothing more written, as time goes on.
      for (const wait of [1, 3600000, DAY, 40 * DAY, 600 * DAY]) assert.equal(deriveAfresh(facts, { now: now + wait, tz: 'UTC' }).clock, null, `${seed} ${restore} later ${wait}`)
      now += Math.floor(roll() * 3 * DAY)
    }
  }
  for (const [what, n] of Object.entries(seen)) assert.ok(n >= 40, `${what}: ${n}`)
})
test('a phone that has written the same clock fact a thousand times is settled too', () => {
  const book = createBook().upTo('level2')
  const now = book.now
  const ahead = [30, 31, 700].map((hours, i) => ({ id: `z${i}`, at: now + hours * 3600000, tz: 'UTC', type: 'fly' }))
  const old = Array.from({ length: 1000 }, (_, i) => ({ id: `y${i}`, at: now + 1 + i, tz: 'UTC', type: 'clock', from: ahead[0].at, past: ahead[0].at }))
  const facts = [...book.facts, ...old, ...ahead]
  const s = agree(facts, { now: now + 5000, tz: 'UTC' })
  assert.deepEqual([s.clock.from, s.clock.past], [ahead[1].at, ahead[2].at])
  assert.equal(agree([...facts, fact.clock({ id: 'last', at: now + 5000, tz: 'UTC' }, s.clock)], { now: now + 5000, tz: 'UTC' }).clock, null)
})
test('what a right clock writes between the settled stretches keeps its own date', () => {
  const book = createBook().upTo('level2')
  const now = book.now
  for (const days of [3, 9, 400]) book.facts.push({ id: `w${days}`, at: now + days * DAY, tz: 'UTC', type: 'fly' })
  book.add('clock', book.state().clock)
  for (const day of [5, 6]) {
    book.at(new Date(now + day * DAY).toISOString()).round('2.even', 'SS')
    const s = agree(book.facts, { now: book.now, tz: 'UTC' })
    assert.deepEqual([s.clock, s.day.sixUsed, nextStep(s).type, book.now - s.rounds.at(-1).at < 60000], [null, 1, 'resume', true])
  }
})
