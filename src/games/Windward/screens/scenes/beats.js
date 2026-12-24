// Every scene as a list of beats: who stands where, what they hold, what is said, and the
// buttons. Pure data worked out from the career's state, so the tests can read it all.
//
// A beat:
//   who      the teacher speaking, or null for a card
//   lines    captions, resolved. small: quieter lines under them
//   place    where it happens (hour, if it is not the place's own)
//   cast     [{ who, pose, spot, from }]  poses are look/cast's; spots are in spots.js
//   things   [{ name, spot, from, ... }]  paper objects, by the names in Things.jsx
//   extra    something drawn in the card: 'kites', 'voices', 'picks', 'tied'
//   buttons  [{ label, choice?, more?, quiet? }]  no choice: the next beat
//   bare     no card, only the button. keep: places/'s "keep your kites?" card instead
//   scene    more props for <Scene>

import { say } from '../../words/index.js'
import { planOf, wholeOf, SIZES } from '../../core/index.js'
import { LEVELS } from '../../career/levels.js'
import { kitesToday } from '../../career/views.js'
import { flownOf, lastPace, lastFit, voicesHeard, earnedKites, lastEarned, wholeSeconds } from './facts.js'

// Accounts do not exist yet. Until they do, the first closing makes no offer; the profile
// says where kites are kept.
export const ACCOUNTS_OPEN = false

const next = { label: say('app.next') }
const TEACH = Object.fromEntries(LEVELS.map((l) => [l.id, { place: l.place, who: l.who }]))

// The next teacher, at work far up the hill, seen from each place.
export const FAR = {
  shed: { who: 'bellkeeper', pose: 'work', spot: 'far', far: true },
  fence: { who: 'forecaster', pose: 'work', spot: 'far', far: true },
}
const wall = { name: 'wall', spot: 'back' }
const at = (who, pose, more) => ({ who, pose, spot: 'teacher', ...more })
// Across the yard, with the hill above in view: for a look at what comes next.
const over = (who, pose, more) => at(who, pose, { spot: 'over', ...more })
const upHill = (place) => (FAR[place] ? [{ ...FAR[place], clear: true }] : [])
const beat = (o) => ({ who: null, lines: [], small: [], cast: [], things: [], buttons: [next], ...o })
const told = (who, id, data) => ({ who, lines: [say(id, data)] })

// ── the first session ───────────────────────────────────────────────────────

export function meeting(state, step) {
  const { said, size } = step
  const kites = flownOf(state.first)
  const km = (pose, more) => [at('kitemaker', pose, more), FAR.shed]
  const whole = wholeOf(planOf('even', size))
  const cut = { size, seconds: wholeSeconds(whole) }
  // An even kite is slower than most people breathe, and any size will do: said when it is so.
  const fact = !said ? say('size.fallback') : whole > said.whole ? say('size.slowerEven', { ...cut, own: wholeSeconds(said.whole) }) : say('size.cut', cut)
  return [
    beat({ ...told('kitemaker', 'meet.1'), place: 'shed', cast: km('work', { from: 'path' }) }),
    said?.longest && beat({
      ...told('kitemaker', 'meet.2', { seconds: wholeSeconds(said.whole), part: said.longest }),
      place: 'shed', cast: km('speak'), extra: 'kites', kites,
    }),
    beat({ ...told('kitemaker', 'meet.3'), place: 'shed', cast: km('show'), buttons: [{ label: say('meet.begin') }] }),
    beat({
      ...told('kitemaker', 'meet.4'), small: [fact],
      place: 'shed', cast: km('work'), things: [{ name: 'cutting', size, sizes: SIZES.map((s) => planOf('even', s)), plan: planOf('even', size), spot: 'beside' }],
      buttons: [{ label: say('s1.goOn'), choice: 'begin' }],
    }),
  ].filter(Boolean)
}

// quiet, here and below: sound is off, so nobody is told they heard something.
export function closing(state, step) {
  const kites = kitesToday(state).map((k) => k.parts)            // the last single kite included
  const string = { name: 'line', kites, spot: 'line' }
  const km = (pose) => [over('kitemaker', pose), ...upHill('shed')]
  return [
    kites.length > 0 && beat({ ...told('kitemaker', 's1.close.1', { kites: kites.length }), place: 'shed', cast: km('work'), things: [string] }),
    kites.length > 0 && beat({ ...told('kitemaker', 's1.close.2'), small: [say('s1.close.kept')], place: 'shed', cast: km('wait'), things: [string] }),
    ACCOUNTS_OPEN && step.account && beat({ place: 'shed', cast: km('work'), things: [string], keep: true }),
    beat({
      ...told('kitemaker', 's1.close.3'), place: 'shed', cast: km('point'), things: [string],
      sound: ['bell.in', 'bell.rest'], far: true,
      buttons: [{ label: say('s1.close.home'), choice: 'done', to: 'home' }, { label: say('s1.close.done'), choice: 'done', to: 'end', quiet: true }],
    }),
  ].filter(Boolean)
}

// ── a level opens ───────────────────────────────────────────────────────────

const OPEN = {
  2: (state) => {
    const pace = lastPace(state)
    const bk = (pose, more) => [at('bellkeeper', pose, more), FAR.fence]
    return [
      pace && beat({ ...told('bellkeeper', 'l2.open.1', pace), place: 'fence', cast: bk('work') }),
      beat({ ...told('bellkeeper', 'l2.open.2'), place: 'fence', cast: bk('work'), scene: { ring: 1 }, sound: ['bell.rest', 'bell.in', 'bell.pause', 'bell.out'] }),
      beat({ ...told('bellkeeper', 'l2.open.3'), place: 'fence', cast: bk('speak'), buttons: [{ label: say('l2.begin'), choice: 'done' }] }),
    ]
  },
  3: (state) => {
    const fit = lastFit(state, 2)
    const kite = { name: 'sheeted', parts: fit?.kites.at(-1) ?? planOf('even', 'medium'), spot: 'beside' }
    const fc = (pose) => [at('forecaster', pose)]
    return [
      fit && beat({ ...told('forecaster', 'l3.open.1', fit), place: 'hut', cast: fc('work'), things: [{ ...kite, covered: false }] }),
      beat({ ...told('forecaster', 'l3.open.2'), place: 'hut', cast: fc('show'), things: [{ ...kite, covered: true }], sound: ['traceDown'] }),
      beat({ ...told('forecaster', 'l3.open.3'), place: 'hut', cast: fc('speak'), things: [{ ...kite, covered: true }], buttons: [{ label: say('l3.begin'), choice: 'done' }] }),
    ]
  },
  nine: () => {
    const fc = (pose) => [at('forecaster', pose)]
    const board = { name: 'nine', spot: 'beside' }
    return [
      beat({ ...told('forecaster', 'nine.open.1'), place: 'hut', cast: fc('speak') }),
      beat({ ...told('forecaster', 'nine.open.2'), small: [say('rate.private')], place: 'hut', cast: fc('show'), things: [board], sound: ['pin'] }),
      beat({ ...told('forecaster', 'nine.open.3'), place: 'hut', cast: fc('work'), things: [board], buttons: [{ label: say('nine.begin'), choice: 'done' }] }),
    ]
  },
  heart: (state) => {
    const plan = { name: 'plan', plan: planOf('even', state.size), spot: 'wall1' }
    return [
      beat({ ...told('bellkeeper', 'heart.open.1'), place: 'ridge', cast: trio('ring', 'wait', 'wait'), things: [wall, plan], sound: ['bell.rest'] }),
      beat({ ...told('forecaster', 'heart.open.2'), place: 'ridge', cast: trio('wait', 'speak', 'wait'), things: [wall, plan] }),
      beat({ ...told('kitemaker', 'heart.open.3'), place: 'ridge', cast: trio('wait', 'wait', 'point'), things: [wall, plan], buttons: [{ label: say('heart.begin'), choice: 'done' }] }),
    ]
  },
  lastFlight: (state) => {
    const plans = ['even', 'longTail', 'square'].map((row, i) => ({ name: 'plan', key: `p${i}`, plan: planOf(row, state.size), spot: `wall${i}` }))
    return [
      beat({ ...told('forecaster', 'heart.last.1'), place: 'ridge', cast: trio('wait', 'sheet', 'wait'), things: [wall, ...plans] }),
      beat({ ...told('kitemaker', 'heart.last.2'), place: 'ridge', cast: trio('wait', 'sheet', 'point'), things: [wall, ...plans], buttons: [{ label: say('app.next'), choice: 'done' }] }),
    ]
  },
  4: () => {
    const op = (pose) => [at('operator', pose)]
    return [
      beat({ ...told('operator', 'relay.meet.1'), place: 'relay', cast: op('work') }),
      beat({ ...told('operator', 'relay.meet.2'), place: 'relay', cast: op('speak') }),
      beat({ ...told('operator', 'relay.meet.3'), place: 'relay', cast: op('notice') }),
      beat({ ...told('operator', 'relay.voice.choose'), place: 'relay', cast: op('show'), extra: 'voices', buttons: [{ label: say('relay.begin'), choice: 'done' }] }),
    ]
  },
  5: (state) => {
    const n = voicesHeard(state)
    const op = (pose) => [at('operator', pose)]
    const pad = { name: 'slips', spot: 'mine' }
    return [
      n > 0 && beat({ ...told('operator', 'relay.level5.meet.1', { n }), place: 'relay', cast: op('notice') }),
      beat({ ...told('operator', 'relay.level5.meet.2'), place: 'relay', cast: op('speak'), things: [pad] }),
      beat({ ...told('operator', 'relay.level5.meet.3'), place: 'relay', cast: op('show'), things: [pad], buttons: [{ label: say('relay.begin'), choice: 'done' }] }),
    ]
  },
  // two short ones inside the first session
  guided: (state, quiet) => [
    beat({ ...told('kitemaker', quiet ? 's1.guided.1quiet' : 's1.guided.1'), place: 'shed', cast: quiet ? [over('kitemaker', 'point'), ...upHill('shed')] : [at('kitemaker', 'notice'), FAR.shed], sound: ['bell.in', 'bell.pause', 'bell.out', 'bell.rest'], far: true }),
    beat({
      ...told('kitemaker', 's1.guided.2'), small: [say('s1.guided.3')], place: 'shed', cast: [at('kitemaker', 'point'), FAR.shed],
      things: [{ name: 'beaded', plan: planOf('even', state.size), spot: 'beside' }], buttons: [{ label: say('app.next'), choice: 'done' }],
    }),
  ],
}

function trio(a, b, c) {
  return [
    at('bellkeeper', a, { spot: 0 }),
    at('forecaster', b, { spot: 1 }),
    at('kitemaker', c, { spot: 2 }),
  ]
}

export const opening = (state, level, quiet = false) => (level === 'after' ? dayAfter(state) : OPEN[level]?.(state, quiet) ?? []).filter(Boolean)

// ── a level closes ──────────────────────────────────────────────────────────

// The teacher holds it out; then it is lying on the player's side.
const gives = (who, name, place, stand = place === 'relay' ? at : over) => ({
  held: { place, cast: [stand(who, 'hand', { object: name === 'log' ? 'page' : name }), ...upHill(place)] },
  kept: { place, things: [{ name, spot: 'mine', from: 'hand', over: stand === over }] },
})

const CLOSE = {
  1: (state, quiet) => {
    const row = lastEarned(state, 1)
    const { held, kept } = gives('kitemaker', 'spool', 'shed')
    return [
      row && beat({ ...told('kitemaker', 'l1.close.1', { row }), place: 'shed', cast: [over('kitemaker', 'work'), ...upHill('shed')] }),
      beat({ ...told('kitemaker', 'l1.close.2'), ...held, sound: ['string'] }),
      beat({ ...told('kitemaker', quiet ? 'l1.close.3quiet' : 'l1.close.3'), ...kept, cast: [over('kitemaker', 'point'), ...upHill('shed')], sound: ['bell.in', 'bell.rest'], far: true }),
    ]
  },
  2: (state) => {
    const fit = lastFit(state, 2)
    const { held, kept } = gives('bellkeeper', 'bell', 'fence')
    return [
      fit && beat({ ...told('bellkeeper', 'l2.close.1', fit), place: 'fence', cast: [over('bellkeeper', 'work'), ...upHill('fence')] }),
      beat({ ...told('bellkeeper', 'l2.close.2'), ...held, sound: ['bell.rest'] }),
      beat({ ...told('bellkeeper', 'l2.close.3'), ...kept, cast: [over('bellkeeper', 'point'), ...upHill('fence')] }),
    ]
  },
  3: () => {
    const { held, kept } = gives('forecaster', 'log', 'hut')
    return [
      beat({ ...told('forecaster', 'l3.close.1'), place: 'hut', cast: [over('forecaster', 'work')] }),
      beat({ ...told('forecaster', 'l3.close.2'), ...held, sound: ['tear'] }),
      beat({ ...told('forecaster', 'l3.close.3'), ...kept, cast: [over('forecaster', 'point')] }),
    ]
  },
  4: (state) => {
    const { held, kept } = gives('operator', 'slips', 'relay')
    const n = voicesHeard(state)
    return [
      n > 0 && beat({ ...told('operator', 'relay.level4.close.1', { n }), place: 'relay', cast: [at('operator', 'work')] }),
      beat({ ...told('operator', 'relay.level4.close.2'), ...held, sound: ['slide'] }),
      beat({ ...told('operator', 'relay.level4.close.3'), ...kept, cast: [at('operator', 'speak')] }),
    ]
  },
}

const ending1 = (beats, choice = 'done') => beats.filter(Boolean).map((b, i, all) => (i === all.length - 1 ? { ...b, buttons: [{ ...b.buttons[0], choice }] } : b))
export const levelClosing = (state, level, quiet = false) => ending1(CLOSE[level]?.(state, quiet) ?? [])

export function relayed(state) {
  const { held, kept } = gives('operator', 'book', 'relay')
  const n = new Set(state.hut.heard.flatMap((h) => h.passages.map((p) => p.episode).filter(Boolean))).size
  return ending1([
    n > 0 && beat({ ...told('operator', 'relay.done.1', { n }), place: 'relay', cast: [at('operator', 'work')] }),
    beat({ ...told('operator', 'relay.done.2'), ...held, sound: ['slide'] }),
    beat({ ...told('operator', 'relay.done.3'), ...kept, cast: [at('operator', 'notice')] }),
  ])
}

// ── offers, picks, the cap ──────────────────────────────────────────────────

const KIT = { 1: 'spool', 2: 'bell', 3: 'log', 4: 'slips' }

export function offer(state, step) {
  const { who, place } = TEACH[step.from] ?? TEACH[1]
  const data = { level: step.level }
  const stand = step.from === 4 ? at : over               // where the closing left them
  return [beat({
    who, place, lines: [say('offer.open', data)], small: [say(`level.new.${step.level}`)],
    cast: [stand(who, 'speak'), ...upHill(place)], things: KIT[step.from] ? [{ name: KIT[step.from], spot: 'mine', over: stand === over }] : [],
    buttons: [{ label: say('offer.go', data), choice: 'open' }, { label: say('offer.stay', { level: step.from }), choice: 'stay', quiet: true }],
  })]
}

export function nineOffer() {
  return [beat({
    who: 'forecaster', place: 'fence', lines: [say('offer.nine.1')], small: [say('offer.nine.2')],
    cast: [at('forecaster', 'speak', { from: 'far' })],
    note: say('offer.nine.later'),
    buttons: [{ label: say('offer.nine.go'), choice: 'nine' }, { label: say('offer.nine.stay'), choice: 'level3', quiet: true }],
  })]
}

export function picks() {
  const fc = (pose) => [at('forecaster', pose)]
  return [
    beat({ ...told('forecaster', 'nine.done'), place: 'hut', cast: [at('forecaster', 'work')] }),
    beat({ place: 'hut', cast: fc('speak'), extra: 'picks', which: 'calm', title: say('pick.calm'), small: [`${say('pick.1')} ${say('pick.chance')}`], buttons: [] }),
    beat({ place: 'hut', cast: fc('speak'), extra: 'picks', which: 'lively', title: say('pick.lively'), small: [`${say('pick.3')} ${say('pick.chance')}`], buttons: [] }),
    beat({ ...told('forecaster', 'pick.fc'), place: 'hut', cast: [at('forecaster', 'show')], extra: 'tied', note: say('pick.change'), buttons: [{ ...next, choice: 'done' }] }),
  ]
}

export const cap = () => [beat({
  who: 'kitemaker', place: 'shed', plain: true, lines: [say('cap.six')], cast: [at('kitemaker', 'wait'), FAR.shed],
  buttons: [{ label: say('cap.done'), choice: 'done', to: 'home' }, { label: say('cap.own'), choice: 'done', to: 'own', quiet: true }],
})]

// ── the ending ──────────────────────────────────────────────────────────────

export function ending(state) {
  const kites = earnedKites(state)
  const last = state.rounds.findLast((r) => r.key === 'heart.lastFlight' && r.earned)
  const parts = flownOf(last).at(-1) ?? planOf('even', state.size)
  const plan = { name: 'plan', plan: planOf(last?.spec.row ?? 'even', state.size), spot: 'wall2' }
  const kite = { name: 'sheeted', parts, spot: 'middle' }
  const bell = { name: 'bell', spot: 'foot0' }
  const sheet = { name: 'folded', spot: 'foot1', tall: 0.1 }
  const down = { ...plan, spot: 'foot2', tall: 0.3, lying: true }
  const sky = { name: 'sky', kites, spot: 'all', low: 0.3 }
  const mast = { mast: true }
  // what is put down stays down: those hands are empty from then on
  const three = (poses, down) => trio(...poses).map((c, i) => ({ ...c, empty: i < down }))
  const all = [bell, sheet, down, sky]
  return [
    beat({ ...told('bellkeeper', 'end.1'), place: 'ridge', cast: three(['down', 'sheet', 'wait'], 1), things: [wall, plan, { ...kite, covered: true }, bell], sound: ['bell.rest'] }),
    beat({ ...told('forecaster', 'end.2'), place: 'ridge', cast: three(['wait', 'down', 'wait'], 2), things: [wall, plan, { ...kite, covered: false }, bell, { ...sheet, late: true }], sound: ['traceUp'] }),
    beat({ ...told('kitemaker', 'end.3'), place: 'ridge', cast: three(['wait', 'wait', 'speak'], 3), things: [wall, { ...kite, covered: false }, bell, sheet, { ...down, from: 'wall2' }], sound: ['slide'] }),
    beat({ ...told('kitemaker', 'end.4', { kites: kites.length }), place: 'ridge', cast: three(['fly', 'fly', 'fly'], 3), things: all, sound: ['flight'] }),
    beat({ place: 'ridge', bare: true, aria: say('end.mast.aria'), cast: three(['fly', 'fly', 'fly'], 3), things: all, scene: mast }),
    beat({
      place: 'ridge', small: [say('end.day'), say('end.tomorrow')], cast: three(['fly', 'fly', 'fly'], 3), things: all, scene: mast,
      buttons: [{ label: say('end.stay'), choice: 'done', to: 'home' }, { label: say('end.done'), choice: 'done', to: 'end', quiet: true }],
    }),
  ]
}

const dayAfter = (state) => [beat({
  who: 'kitemaker', place: 'home', lines: [say('after.km', { seed: state.day.number })], small: [say('after.turns'), say('after.list')],
  cast: [at('kitemaker', 'work')], scene: { mast: true, total: state.hill.count }, buttons: [{ label: say('app.next'), choice: 'done' }],
})]
