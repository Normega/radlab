// node --test src/games/Windward/words
import test from 'node:test'
import assert from 'node:assert/strict'
import { say, ids, line, variants, has, speaker, padWords, CONTROL_IDS, howSteps, SCRIPT, factLine } from './index.js'
import { expand } from './order.js'
import { check, mask, LIMITS } from './lint.js'
import { FIXED } from './fixed.js'

// every way a line can come out: each variant, with its sample and its pair
function renderings(id) {
  const entry = line(id)
  const out = []
  for (const data of [entry.eg, entry.pair].filter(Boolean).concat(entry.eg ? [] : [{}])) {
    for (let seed = 0; seed < variants(id); seed++) out.push(say(id, { ...data, seed }))
  }
  return out
}
const all = ids().map((id) => ({ id, entry: line(id), texts: renderings(id) }))
const ours = all.filter(({ entry }) => !entry.src)

test('ids are well formed, and an unknown id shows itself', () => {
  for (const id of ids()) assert.match(id, /^[a-z0-9]+(\.[a-zA-Z0-9]+)+$/, id)
  assert.equal(say('todo.nowhere.nothing'), '[todo.nowhere.nothing]')
  assert.equal(has('land.go'), true)
})

test('every line renders whole from its sample data', () => {
  for (const { id, entry, texts } of all) {
    const needs = typeof entry.text === 'function' || [].concat(entry.text).some((t) => t.includes('{'))
    if (needs) assert.ok(entry.eg, `${id} takes data and has no sample`)
    for (const text of texts) {
      assert.equal(typeof text, 'string', id)
      assert.ok(text.length > 0, `${id} is empty`)
      assert.doesNotMatch(text, /[{}]|undefined|NaN|null|\[object/, `${id}: ${text}`)
    }
  }
})

test('all lower case, fixed lines included', () => {
  for (const { id, texts } of all) for (const text of texts) assert.doesNotMatch(text, /[A-Z]/, `${id}: ${text}`)
})

test('no banned word, no feeling word out of place, and every line fits its place', () => {
  const found = []
  for (const { id, entry, texts } of ours) {
    for (const text of texts) for (const what of check(text, { place: entry.place, id })) found.push(`${id}: ${what}: ${text}`)
  }
  assert.deepEqual(found, [])
  for (const { id, entry } of all) assert.ok(LIMITS[entry.place], `${id} has no place`)
})

test('lines that are not ours to change are word for word as given', () => {
  const marked = all.filter(({ entry }) => entry.src)
  for (const { id, texts } of marked) assert.equal(texts[0], FIXED[id], `${id} was edited`)
  assert.deepEqual(Object.keys(FIXED).filter((id) => !line(id)?.src), [], 'a fixed line lost its mark')
  for (const id of ['meet.1', 'meet.2', 'meet.3', 'meet.begin', 'meet.4', 'cap.six', 'offer.ready', 'remind.ask', 'email.remind.subject']) {
    assert.equal(line(id).src, 'norm', id)
  }
  for (const id of ['safe.1', 'safe.2', 'safe.3', 'play.dizzy', 'dizzy.1', 'dizzy.3', 'cue.slower']) assert.equal(line(id).src, 'kw', id)
})

test('each id sits in the script once', () => {
  const sections = expand(SCRIPT, ids())
  for (const s of sections) assert.ok(s.ids.length > 0, `"${s.title}" is empty`)
  const placed = sections.flatMap((s) => s.ids)
  for (const id of placed) assert.ok(has(id), `the script names ${id}, which is not written`)
  const twice = placed.filter((id, i) => placed.indexOf(id) !== i)
  assert.deepEqual(twice, [])
  assert.deepEqual(ids().filter((id) => !placed.includes(id)), [])
})

// --- R71: the fact after a level 1 kite, with the numbers of the rules' own examples

const k = (rest, i, pause, out) => ({ rest: rest * 1000, in: i * 1000, pause: pause * 1000, out: out * 1000 })
const fact = (row, kite, more = {}) => factLine({ row, kite, size: 'full', ...more })

test('R71 even kite: in, out, their difference, the allowed difference', () => {
  assert.equal(fact('even', k(0.8, 3.0, 0.6, 4.0)), 'in 3.0 s · out 4.0 s · 1.0 s apart\neven kite: up to 0.8 s apart')        // E9's kite
  assert.equal(fact('even', k(0.5, 2.0, 0.5, 2.5)), 'in 2.0 s · out 2.5 s · 0.5 s apart\neven kite: up to 0.6 s apart')        // the 0.6 s floor
  assert.equal(fact('even', k(0.5, 5.0, 0.5, 6.0)), 'in 5.0 s · out 6.0 s · 1.0 s apart\neven kite: up to 1.2 s apart')
})

test('R71 slow kite: the whole breath and the threshold at each size', () => {
  const kite = k(0.8, 3.0, 0.6, 4.0)
  assert.equal(factLine({ row: 'slow', kite, size: 'full' }), 'whole breath 8.4 s\nslow kite: 10.0 s or more')
  assert.equal(factLine({ row: 'slow', kite, size: 'medium' }), 'whole breath 8.4 s\nslow kite: 8.0 s or more')
  assert.equal(factLine({ row: 'slow', kite, size: 'small' }), 'whole breath 8.4 s\nslow kite: 6.0 s or more')
})

test('R71 long tail and tall top: the ratio and 1.5, or the gap and 1.0 s', () => {
  assert.equal(fact('longTail', k(0.8, 3.0, 0.6, 4.0)), 'out is 1.3 times in\nlong tail: 1.5 times or more')                   // E9
  assert.equal(fact('longTail', k(0.5, 1.5, 0.5, 2.4)), 'out is 0.9 s longer than in\nlong tail: 1.0 s longer or more')        // E10
  assert.equal(fact('longTail', k(0.5, 4.0, 0.5, 6.0)), 'out is 1.5 times in\nlong tail: 1.5 times or more')
  assert.equal(fact('tallTop', k(0.5, 6.0, 0.5, 4.0)), 'in is 1.5 times out\ntall top: 1.5 times or more')
  assert.equal(fact('tallTop', k(0.5, 2.4, 0.5, 1.5)), 'in is 0.9 s longer than out\ntall top: 1.0 s longer or more')
})

test('R71 wings: pause against rest, the same two ways', () => {
  assert.equal(fact('rightWing', k(0.5, 4.0, 2.5, 4.0)), 'pause is 5.0 times rest\nright wing: 1.5 times or more')
  assert.equal(fact('rightWing', k(1.0, 4.0, 1.8, 4.0)), 'pause is 0.8 s longer than rest\nright wing: 1.0 s longer or more')
  assert.equal(fact('leftWing', k(1.9, 4.0, 1.6, 4.0)), 'rest is 1.2 times pause\nleft wing: 1.5 times or more')
})

test('R71 square sail: shortest, longest, the range, the allowed difference', () => {
  assert.equal(fact('square', k(2.6, 2.0, 3.2, 2.5)), 'shortest 2.0 s · longest 3.2 s\nsquare: all 2.0 to 4.0 s, within 0.6')      // E12's kite
  assert.equal(fact('square', k(3.5, 3.6, 4.0, 3.2)), 'shortest 3.2 s · longest 4.0 s\nsquare: all 2.0 to 4.0 s, within 0.8')
})

test('R71 matched set: the part that changed most, by how much, the allowed difference', () => {
  const before = k(0.8, 4.0, 0.6, 5.0)
  assert.equal(fact('matched', k(0.9, 4.2, 1.6, 5.1), { before }), 'pause changed most: by 1.0 s\nmatched set: up to 0.6 s')
  assert.equal(fact('matched', k(0.8, 4.0, 0.6, 6.5), { before }), 'out changed most: by 1.5 s\nmatched set: up to 1.0 s')
  assert.equal(fact('matched', before), 'this kite sets the shape\nthe next five are laid beside it')
})

test('R71 a kite outside a clean limit gets that limit, with its number, on any row', () => {
  assert.equal(fact('even', k(0.5, 0.7, 0.5, 3.0)), 'in-breath 0.7 s\ncounted from 1.0 s')
  assert.equal(fact('longTail', k(0.5, 3.0, 0.5, 9.4)), 'out-breath 9.4 s\ncounted up to 9.0 s')
  assert.equal(fact('square', k(0.5, 3.0, 4.6, 3.0)), 'pause 4.6 s\ncounted up to 4.0 s')
  // Y1: a rest or pause too short says what to do; with the shape's own miss, the shape is named
  assert.equal(fact('rightWing', k(0.05, 3.0, 2.0, 3.0)), 'rest a moment before you breathe in\nthe short rest is part of the kite')
  assert.equal(fact('even', k(0.5, 3.0, 0, 3.2)), 'rest a moment before you breathe out\nthe short rest is part of the kite')
  assert.ok(fact('even', k(0.1, 3.0, 0.2, 3.2)).startsWith('in 3.0 s · out 3.2 s'))   // an ordinary turn is enough
  assert.ok(fact('even', k(0.5, 3.0, 0, 5.0)).startsWith('in 3.0 s · out 5.0 s'))
  assert.equal(fact('slow', k(0.5, 1.2, 0.5, 1.4)), 'whole breath 3.6 s\ncounted from 4.0 s')
})

test('R71 a shown number never contradicts the mark beside it', () => {
  // 1.46 rounds to 1.5 but is under the rule, so it shows as 1.4
  assert.match(fact('longTail', k(0.5, 4.0, 0.5, 5.84)), /^out is 1\.4 times in/)
  assert.match(fact('slow', k(0.5, 4.48, 0.5, 4.5)), /^whole breath 9\.9 s/)
  assert.equal(fact('even', k(0.5, 3.0, 0.5, 3.76)), 'in 3.0 s · out 3.8 s · 0.9 s apart\neven kite: up to 0.8 s apart')
})

test('a line has one form, whether the kite met the rule or not', () => {
  const pairs = [
    ['even', k(0.5, 4.0, 0.5, 4.2), k(0.5, 3.0, 0.5, 5.0)],
    ['slow', k(1, 5, 1, 5), k(0.5, 2, 0.5, 2)],
    ['longTail', k(0.5, 4, 0.5, 6.4), k(0.5, 4, 0.5, 4.4)],
    ['tallTop', k(0.5, 6.4, 0.5, 4), k(0.5, 4.4, 0.5, 4)],
    ['rightWing', k(0.5, 4, 2.5, 4), k(2.0, 4, 2.5, 4)],
    ['leftWing', k(2.5, 4, 0.5, 4), k(2.5, 4, 2.0, 4)],
    ['square', k(3, 3, 3, 3), k(2.0, 3, 3.9, 3)],
  ]
  for (const [row, met, not] of pairs) assert.equal(mask(fact(row, met)), mask(fact(row, not)), row)
  const paired = all.filter(({ entry }) => entry.pair)
  assert.ok(paired.length >= 10)
  for (const { id, entry } of paired) {
    for (let seed = 0; seed < variants(id); seed++) {
      const strip = (t) => mask(t).replace(/\b(rest|in-breath|pause|out-breath|in|out)\b/g, '_')
      assert.equal(strip(say(id, { ...entry.eg, seed })), strip(say(id, { ...entry.pair, seed })), id)
    }
  }
  // no id is written for one outcome only
  for (const id of ids()) assert.doesNotMatch(id, /\.(fit|met|hit|won|success|notFit|unmet)$/i, id)
})

// --- pressing

test('every control has the same slots, and begin says where it goes', () => {
  for (const control of ['begin', 'flow', 'thumb', 'touches', 'belly']) assert.ok(CONTROL_IDS.includes(control), control)
  for (const control of CONTROL_IDS) {
    assert.ok(howSteps(control) >= 4, control)
    for (const slot of ['name', 'how.1', 'hint.wait', 'hint.rest', 'hint.in', 'hint.pause', 'hint.out', 'bead', 'watch.done', 'let', 'keys']) {
      assert.ok(has(`press.${control}.${slot}`), `press.${control}.${slot}`)
    }
  }
  for (const id of ['press.begin.begin', 'press.begin.begin.when', 'press.begin.how.1', 'press.begin.hint.wait', 'press.begin.watch.done', 'press.begin.let']) {
    assert.match(say(id), /out-breath ends|breath out/, id)
  }
  assert.match(say('press.begin.how.2'), /rest .* is part of the kite/)
  const words = padWords('begin')
  for (const name of ['in', 'out', 'begin', 'beginWhen', 'over', 'overWhen']) assert.ok(words[name], name)
  assert.equal(padWords('belly').teachWhat(2, 3), 'lie back, phone on your belly. 2 of 3 in-breaths')
})

// --- coming back

test('a line seen every visit has variants, and the seed picks one steadily', () => {
  for (const [id, least] of [['home.km', 6], ['break.km', 4], ['wind.fc', 4], ['email.remind.1', 5], ['earn.km', 3], ['l1.say', 5], ['l2.say', 5], ['l3.say', 5], ['relay.say', 5]]) {
    assert.ok(variants(id) >= least, `${id} has ${variants(id)}`)
    const seen = new Set(Array.from({ length: variants(id) }, (_, seed) => say(id, { ...line(id).eg, seed })))
    assert.equal(seen.size, variants(id), `${id} repeats itself`)
    assert.equal(say(id, { ...line(id).eg, seed: 3 }), say(id, { ...line(id).eg, seed: 3 }))
    assert.equal(say(id, { ...line(id).eg, seed: -3 }), say(id, { ...line(id).eg, seed: 3 }))
  }
})

test('nothing says a word about a gap, a return or a day not flown', () => {
  for (const { id, texts } of all) {
    for (const text of texts) assert.doesNotMatch(text, /welcome back|been a while|long time|where have|days since|you were gone|at last/, id)
  }
})

// --- the four teachers

test('each teacher has lines of their own, and a title', () => {
  for (const [by, who] of [['km', 'kitemaker'], ['bk', 'bellkeeper'], ['fc', 'forecaster'], ['op', 'operator']]) {
    const own = ours.filter(({ entry }) => entry.by === by)
    assert.ok(own.length >= 10, `${who} has ${own.length}`)
    assert.equal(speaker(own[0].id), who)
    assert.ok(has(`name.who.${who}`))
  }
  assert.equal(speaker('land.go'), null)
})

test('the teachers keep to their lanes', () => {
  const said = (by) => all.filter(({ entry }) => entry.by === by).flatMap(({ texts }) => texts).join(' ')
  // only the forecaster talks of calls and forecasts; only the bell-keeper of bells kept; only the operator of voices
  assert.doesNotMatch(said('km'), /\b(bell-keeper|forecast|you said|voice|radio)\b/)
  assert.doesNotMatch(said('bk'), /\b(spar|paper|glue|forecast|voice|radio|you said)\b/)
  assert.doesNotMatch(said('fc'), /\b(spar|glue|radio|voice)\b/)
  assert.doesNotMatch(said('op'), /\b(spar|glue|forecast|you said)\b/)
  // nobody says goodbye
  assert.doesNotMatch(['km', 'bk', 'fc', 'op'].map(said).join(' '), /\b(goodbye|farewell|see you|until next time)\b/)
})

test('the safety changes of 23 december hold', () => {
  // S1, S2: the complete lines, with no number to call
  for (const w of ['adults', 'doctor', 'pregnant', 'heart', 'lung', 'blood pressure', 'epilepsy', 'panic attacks', 'fainting']) assert.ok(say('safe.who').includes(w), w)
  for (const w of ['driving', 'standing', 'water']) assert.ok(say('safe.where').includes(w), w)
  for (const w of ['chest pain', 'fainting', 'speaking', 'moving', 'call emergency services now']) assert.ok(say('dizzy.emergency').includes(w), w)
  assert.ok(!/\d/.test(say('dizzy.emergency')))
  assert.ok(say('dizzy.drive').includes('do not drive'))
  // S5: Norm's words
  assert.equal(say('cue.slowDown'), 'slow down a bit!')
  assert.equal(line('cue.slowDown').src, 'norm')
  // S8, S11, S15, S16
  for (const id of ids()) {
    const e = line(id)
    for (let seed = 0; seed < variants(id); seed++) {
      const text = say(id, { ...e.eg, seed })
      if (!e.src) assert.ok(!text.includes('all out'), id)
      if (id.startsWith('stop.')) assert.ok(!/six|uses/.test(text), id)
    }
  }
  for (const id of ['play.free', 'stop.kite', 'stop.endNote', 'stop.endNoteOwn']) assert.ok(!has(id), id)
  for (const id of ['l3.close.1', 'end.2']) assert.ok(!/\d|matched/.test(say(id)), id)
  // S9: the slow kite has a top
  assert.ok(say('l1.fact', { row: 'slow', size: 'medium', kite: { rest: 2000, in: 6000, pause: 2000, out: 6000 } }).includes('up to 15.0 s'))
})

test('the fixes from a stranger\'s play hold', () => {
  // Y3: no count of kites after a level 1 round; the typical kite beside the rule, one form
  assert.ok(!has('recap.rule') && !has('call.recap') && !has('call.rule'))
  const kite = { rest: 800, in: 3300, pause: 600, out: 4500 }
  assert.equal(say('recap.shape', { row: 'even', kite, size: 'medium' }),
    'your in-breaths ran about 3.3 seconds, your out-breaths 4.5. the even kite wants them within 0.9.')
  for (const row of ['even', 'slow', 'longTail', 'tallTop', 'rightWing', 'leftWing', 'square', 'matched']) {
    const text = say('recap.shape', { row, kite, size: 'small' })
    assert.deepEqual(check(text, { place: 'say', id: 'recap.shape' }), [], row)
    assert.ok(!/\d of \d/.test(text), row)
  }
  // Y1: an even breath with no rest hears about the rest, not only the numbers it met
  const quick = { rest: 460, in: 4200, pause: 0, out: 4300 }
  assert.equal(say('recap.shape', { row: 'even', kite: quick }),
    'your in-breaths ran about 4.2 seconds, your out-breaths 4.3. the even kite wants them within 0.9, and a rest at the top.')
  for (const row of ['even', 'slow', 'longTail', 'tallTop', 'rightWing', 'leftWing', 'square', 'matched']) {
    for (const rest of [0, 460]) assert.deepEqual(check(say('recap.shape', { row, kite: { ...quick, rest } }), { place: 'say', id: 'recap.shape' }), [], `${row} ${rest}`)
  }
  // Y4: the first view of the dizzy screen is five lines and a button
  for (const id of ['dizzy.1', 'dizzy.now', 'dizzy.emergency', 'dizzy.3', 'dizzy.opens', 'dizzy.done', 'dizzy.more', 'dizzy.drive']) assert.ok(has(id), id)
  for (const id of ['dizzy.sit', 'dizzy.wait', 'dizzy.day']) assert.ok(!has(id), id)
  assert.equal(say('dizzy.opens', { clock: '9:52 pm' }), 'your own kite opens at 9:52 pm. plans and rules open tomorrow morning.')
  assert.equal(say('dizzy.opens', { clock: '9:52 pm', first: true }), 'the yard opens at 9:52 pm.')
  // Y2: every control has its tips
  for (const c of CONTROL_IDS) for (const t of ['tip.hold', 'tip.outFirst', 'card']) assert.ok(has(`press.${c}.${t}`), `${c} ${t}`)
  // Y19: one way to say when the day turns
  for (const id of ids()) if (!line(id).src) for (let seed = 0; seed < variants(id); seed++) assert.ok(!/\d in the morning/.test(say(id, { ...line(id).eg, seed })), id)
  // Y10: steady speaks of in and out only
  for (let seed = 0; seed < 3; seed++) assert.ok(!/four|side/.test(say('play.flight.steady', { seed })))
})
