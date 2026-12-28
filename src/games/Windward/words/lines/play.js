// Everything on screen during and just after a round, in any level: the frame, the
// cues, the marks, the facts after a kite, stop, dizzy, caps, blocked rounds,
// leaving, the break and the recap.

import { RULES } from '../../core/rules.js'
import { ROW, PART, BREATH, RANK } from './names.js'
import { secs, shown, rounds, whole } from '../fmt.js'

const SLOW_TOP = RULES.slowTop
const PARTS = ['rest', 'in', 'pause', 'out']
const tol = (ms) => Math.max(RULES.tol.floor, Math.round(RULES.tol.share * ms))
const two = (a, b) => `${a}\n${b}`

// --- R71: the fact after a level 1 kite. Two short lines: what was measured, then
// the rule's number. It reads the durations only, so it cannot sound different
// for a kite that met the shape and one that did not.

// Y1: a pause or rest too short to count says what to do, never what was counted.
const RESTS = {
  pause: two('rest a moment before you breathe out', 'the short rest is part of the kite'),
  rest: two('rest a moment before you breathe in', 'the short rest is part of the kite'),
}
const shortStill = (kite) => ['pause', 'rest'].find((p) => kite[p] < RULES.clean.partMin)

const isLonger = (a, b) => a >= RULES.longer.ratio * b && a - b >= RULES.longer.gap
const alike = (a, b) => Math.abs(a - b) <= tol(Math.max(a, b))
const meets = {
  even: (k) => alike(k.in, k.out),
  slow: (k, size) => whole(k) >= RULES.slowWhole[size] && whole(k) <= SLOW_TOP,
  longTail: (k) => isLonger(k.out, k.in),
  tallTop: (k) => isLonger(k.in, k.out),
  rightWing: (k) => isLonger(k.pause, k.rest),
  leftWing: (k) => isLonger(k.rest, k.pause),
  square: (k) => PARTS.every((p) => k[p] >= RULES.square.min && k[p] <= RULES.square.max) && alike(Math.max(...PARTS.map((p) => k[p])), Math.min(...PARTS.map((p) => k[p]))),
  matched: (k, size, before) => !before || PARTS.every((p) => Math.abs(k[p] - before[p]) <= tol(before[p])),
}

function limitPassed(kite) {
  const c = RULES.clean
  for (const p of PARTS) {
    const breath = p === 'in' || p === 'out'
    const least = breath ? c.breathMin : c.partMin
    const most = breath ? c.breathMax : c.stillMax
    if (!breath && kite[p] < least) continue
    if (kite[p] < least) return two(`${BREATH[p]} ${shown(kite[p] / 1000, least / 1000, true)} s`, `counted from ${secs(least)} s`)
    if (kite[p] > most) return two(`${BREATH[p]} ${shown(kite[p] / 1000, most / 1000, false)} s`, `counted up to ${secs(most)} s`)
  }
  const all = whole(kite)
  if (all < c.wholeMin) return two(`whole breath ${shown(all / 1000, c.wholeMin / 1000, true)} s`, `counted from ${secs(c.wholeMin)} s`)
  return null
}

function longer(row, a, b, aName, bName) {
  const { ratio, gap } = RULES.longer
  if (a >= ratio * b && a - b < gap) {
    return two(`${aName} is ${shown((a - b) / 1000, gap / 1000, true)} s longer than ${bName}`, `${ROW[row]}: ${secs(gap)} s longer or more`)
  }
  return two(`${aName} is ${shown(a / b, ratio, true)} times ${bName}`, `${ROW[row]}: ${ratio.toFixed(1)} times or more`)
}

const facts = {
  even: (k) => {
    const allowed = tol(Math.max(k.in, k.out))
    const apart = shown(Math.abs(k.in - k.out) / 1000, allowed / 1000, false)
    return two(`in ${secs(k.in)} s · out ${secs(k.out)} s · ${apart} s apart`, `even kite: up to ${secs(allowed)} s apart`)
  },
  slow: (k, size) => {
    const least = RULES.slowWhole[size]
    // S9: a whole breath over 15 s is not counted
    if (whole(k) > SLOW_TOP) return two(`whole breath ${shown(whole(k) / 1000, SLOW_TOP / 1000, false)} s`, `slow kite: up to ${secs(SLOW_TOP)} s`)
    return two(`whole breath ${shown(whole(k) / 1000, least / 1000, true)} s`, `slow kite: ${secs(least)} s or more`)
  },
  longTail: (k) => longer('longTail', k.out, k.in, 'out', 'in'),
  tallTop: (k) => longer('tallTop', k.in, k.out, 'in', 'out'),
  rightWing: (k) => longer('rightWing', k.pause, k.rest, 'pause', 'rest'),
  leftWing: (k) => longer('leftWing', k.rest, k.pause, 'rest', 'pause'),
  square: (k) => {
    const all = PARTS.map((p) => k[p])
    const [short, long] = [Math.min(...all), Math.max(...all)]
    const { min, max } = RULES.square
    return two(`shortest ${secs(short)} s · longest ${secs(long)} s`, `square: all ${secs(min)} to ${secs(max)} s, within ${secs(tol(long))}`)
  },
  matched: (k, size, before) => {
    if (!before) return two('this kite sets the shape', 'the next five are laid beside it')
    const by = (p) => Math.abs(k[p] - before[p]) - tol(before[p])
    const part = PARTS.reduce((most, p) => (by(p) > by(most) ? p : most))
    const allowed = tol(before[part])
    const moved = shown(Math.abs(k[part] - before[part]) / 1000, allowed / 1000, false)
    return two(`${PART[part]} changed most: by ${moved} s`, `matched set: up to ${secs(allowed)} s`)
  },
}

// data: { row, kite: { rest, in, pause, out } in ms, size, before }
export function factLine({ row, kite, size = 'full', before = null }) {
  const limit = limitPassed(kite)
  if (limit) return limit
  // a short rest alone gets the note about resting; with the shape's own miss, the shape is named
  const still = shortStill(kite)
  if (still && meets[row](kite, size, before)) return RESTS[still]
  return facts[row](kite, size, before)
}

// Y3: the player's typical kite beside the rule, one form whatever happened.
// data: { row, kite: the round's median parts in ms, size }
const about = (ms) => secs(ms)
const typical = {
  even: (k) => `your in-breaths ran about ${about(k.in)} seconds, your out-breaths ${about(k.out)}. the even kite wants them within ${secs(tol(Math.max(k.in, k.out)))}.`,
  slow: (k, size) => `your whole breath ran about ${about(whole(k))} seconds. the slow kite wants ${secs(RULES.slowWhole[size])} to ${secs(SLOW_TOP)}.`,
  longTail: (k) => `your out-breaths ran about ${about(k.out)} seconds, your in-breaths ${about(k.in)}. the long tail wants out at 1.5 times in.`,
  tallTop: (k) => `your in-breaths ran about ${about(k.in)} seconds, your out-breaths ${about(k.out)}. the tall top wants in at 1.5 times out.`,
  rightWing: (k) => `your pauses ran about ${about(k.pause)} seconds, your rests ${about(k.rest)}. the right wing wants the pause at 1.5 times the rest.`,
  leftWing: (k) => `your rests ran about ${about(k.rest)} seconds, your pauses ${about(k.pause)}. the left wing wants the rest at 1.5 times the pause.`,
  square: (k) => `your four parts ran from about ${about(Math.min(...PARTS.map((p) => k[p])))} to ${about(Math.max(...PARTS.map((p) => k[p])))} seconds. the square sail wants all four from ${secs(RULES.square.min)} to ${secs(RULES.square.max)}.`,
  matched: (k) => `your kites ran about in ${about(k.in)}, pause ${about(k.pause)}, out ${about(k.out)}, rest ${about(k.rest)}. the matched set wants each like the one before.`,
}

// A typical kite whose rest was too short to count says so as part of what the shape wants (Y1).
// Without it an even breath is told only the numbers it already met.
function typicalLine({ row, kite, size = 'full' }) {
  const line = typical[row](kite, size)
  const short = ['pause', 'rest'].filter((p) => kite[p] < RULES.clean.partMin)
  if (!short.length || row === 'square') return line               // the square's own numbers say it
  if (row === 'rightWing' || row === 'leftWing') return line.replace(/\.$/, ', and some of each.')
  if (row === 'matched') return line.replace(/\.$/, `, with some ${short.length === 2 ? 'rest' : short[0]}.`)
  const where = short.length === 2 ? 'at each end' : short[0] === 'pause' ? 'at the top' : 'at the bottom'
  return line.replace(/\.$/, `, and a rest ${where}.`)
}

// The same for a kite flown to a plan: what was flown, over the plan.
export function fitLine({ kite, plan }) {
  const run = (k) => PARTS.map((p) => `${PART[p]} ${secs(k[p])}`).join(' · ')
  return two(run(kite), `plan ${PARTS.map((p) => secs(plan[p])).join(" · ")}`)
}

const evenA = { rest: 800, in: 4100, pause: 600, out: 4400 }
const evenB = { rest: 800, in: 3000, pause: 600, out: 4000 }
const planE = RULES.plans.even.full

export default [
  // --- the frame of a round
  ['play.kite', 'chip', 'ui', 'kite {n} of 6', { eg: { n: 3 } }],
  ['play.phase.rest', 'chip', 'ui', 'resting', { src: 'kw' }],
  ['play.phase.in', 'chip', 'ui', 'breathing in', { src: 'kw' }],
  ['play.phase.pause', 'chip', 'ui', 'pause', { src: 'kw' }],
  ['play.phase.out', 'chip', 'ui', 'breathing out', { src: 'kw' }],
  ['play.between', 'chip', 'ui', 'between kites'],
  ['play.easy', 'cue', 'sign', 'breathe normally for as long as you like.'],
  ['play.stop', 'button', 'ui', 'stop'],
  ['play.dizzy', 'button', 'ui', 'dizzy or short of air', { src: 'kw' }],
  ['play.dizzy.aria', 'aria', 'ui', 'i feel dizzy or short of air; stop the plans', { src: 'kw' }],
  ['play.list', 'button', 'ui', 'kite list', { src: 'd8' }],
  // --- the sky after a kite is let go: what it is doing, and the part that made it so
  ['play.flight.tail', 'caption', 'km', [
    "that long tail is your out-breath. it's slow to come round.",
    'see the tail trail behind. the out-breath was the long side.',
    'a long out-breath, so a long tail. it takes its time.',
  ]],
  ['play.flight.hang', 'caption', 'km', [
    'it hangs there, barely moving. the wide pause did that.',
    "wide across the middle, so it sits on the wind. that's the pause.",
    "that one's hardly moving. a wide pause makes a kite that hangs.",
  ]],
  ['play.flight.climb', 'caption', 'km', [
    "it's up high and nodding. the long in-breath gave it that top.",
    'a tall top spar, so it climbs. that was your in-breath.',
    'see it nod, up there. a long in-breath does that.',
  ]],
  ['play.flight.drift', 'caption', 'km', [
    "it wanders side to side. that's the rest at the foot.",
    "the rest gave it room, so it drifts about.",
    'see it roam left and right. the rest made it that way.',
  ]],
  ['play.flight.steady', 'caption', 'km', [
    'it sits level and holds its place. in and out were alike.',
    'nothing pulls it one way. in and out were near the same length.',
    'it flies level. your in-breath and out-breath were about alike.',
  ]],
  ['play.flight.square', 'caption', 'km', [
    'four sides near even, so it sits square on the wind.',
    'it flies like a box. in, pause, out and rest were all alike.',
    'square as a window. the four parts ran about the same.',
  ]],
  ['play.flight.streamer', 'caption', 'km', [
    "that one's a streamer. it was let go before the last spar.",
    'a streamer, all ribbon. it left the bench with a part still open.',
    'it went up as a streamer. they fly too, loose and long.',
  ]],
  ['play.picture.1', 'cue', 'sign', 'the kite grows tall as you breathe.'],
  ['play.picture.2', 'cue', 'sign', 'it grows wide while you rest.'],
  ['play.picture.3', 'cue', 'sign', 'tall is breathing. wide is resting.'],
  ['play.sky.lean', 'cue', 'sign', 'a finger on the sky leans the kites.'],
  ['play.sky.lean.aria', 'aria', 'ui', 'the sky. the left and right arrow keys lean the kites.'],
  ['save.low', 'body', 'sign', 'this device has little room left. everything so far is saved. “copy my records” in your profile keeps a copy.'],
  ['save.lost', 'body', 'sign', 'on an earlier visit some kites could not be saved. what was saved is here.'],
  ['save.full', 'body', 'sign', "this browser's storage is full. new kites last until the page closes."],
  ['save.blocked', 'body', 'sign', 'this browser is not saving. your kites last until the page closes.'],
  ['save.conflict', 'body', 'sign', 'two records had the same label. the one already here was kept, the other left out. your profile has “copy my records”.'],
  ['save.bad', 'body', 'sign', 'one record could not be saved. the others are kept.'],
  ['save.damaged', 'body', 'sign', 'some saved kites could not be read. the others are untouched.'],
  ['save.missing', 'body', 'sign', 'some kites on this page are no longer on this device. something cleared them. your profile has “copy my records”.'],
  ['save.newer', 'body', 'sign', 'some kites were saved by a newer windward. load the page to see them.'],
  ['play.stage.aria', 'aria', 'ui', (d) => `kite ${d.n}: in ${secs(d.kite.in)}, pause ${secs(d.kite.pause)}, out ${secs(d.kite.out)}, rest ${secs(d.kite.rest)} seconds`,
    { src: 'kw', eg: { n: 3, kite: evenA } }],

  // --- the six marks
  ['mark.legend', 'body', 'sign', 'a filled kite met the rule or plan. an outline was flown. a dash was let go.'],
  ['mark.dot', 'aria', 'ui', 'kite {n}: not yet flown', { eg: { n: 5 } }],
  ['mark.filled', 'aria', 'ui', 'kite {n}: flown, and it met the {what}', { eg: { n: 1, what: 'plan' } }],
  ['mark.outline', 'aria', 'ui', 'kite {n}: flown, and it did not meet the {what}', { eg: { n: 2, what: 'plan' } }],
  ['mark.dash', 'aria', 'ui', 'kite {n}: let go, left out', { eg: { n: 3 } }],
  ['mark.flown', 'aria', 'ui', 'kite {n}: flown', { eg: { n: 4 } }],

  // --- cues while breathing. safety first; one at a time.
  ['cue.breatheOut', 'cue', 'sign', "breathe out whenever you're ready.", { src: 'kw' }],
  ['cue.breatheIn', 'cue', 'sign', "breathe in whenever you're ready.", { src: 'kw' }],
  ['cue.letGo', 'cue', 'sign', "let go whenever you're ready.", { src: 'kw' }],
  ['cue.slowDown', 'cue', 'sign', 'slow down a bit!', { src: 'norm' }],
  ['cue.slower', 'cue', 'sign', 'slower is fine. smaller is fine too.', { src: 'kw' }],
  ['cue.slowerSmall', 'cue', 'sign', 'slower is fine. stop any time.', { src: 'kw' }],
  ['cue.air', 'cue', 'sign', 'short of air? a smaller kite fits.'],
  ['cue.airSmall', 'cue', 'sign', 'short of air? stop and breathe normally.', { src: 'kw' }],
  ['cue.idle', 'cue', 'sign', 'breathe however you like. carry on when ready.', { src: 'kw' }],
  ['cue.held', 'cue', 'sign', 'that kite was let go. breathe normally.'],
  ['cue.smallBreaths', 'cue', 'sign', "small breaths are fine. it's the timing.", { src: 'kw' }],
  ['cue.soft', 'cue', 'sign', 'the pause and rest are soft. no clamping.', { src: 'kw' }],
  ['cue.settle', 'cue', 'sign', 'the first one is for settling in.', { src: 'kw' }],
  ['cue.turn', 'cue', 'sign', 'press when your breath turns, not when the kite does.', { src: 'kw' }],
  ['cue.round180', 'cue', 'sign', 'three minutes is a full round. breathe normally.'],

  // --- after a kite: the facts, in one form whatever the mark
  ['l1.fact', 'fact', 'sign', factLine, { eg: { row: 'even', kite: evenA, size: 'full' }, pair: { row: 'even', kite: evenB, size: 'full' } }],
  ['fit.fact', 'fact', 'sign', fitLine, { eg: { kite: evenA, plan: planE }, pair: { kite: { rest: 500, in: 5000, pause: 500, out: 5100 }, plan: planE } }],
  ['fit.sides', 'chip', 'sign', '{n} of 4 sides stitched', { eg: { n: 3 }, pair: { n: 4 } }],
  ['fit.aria', 'aria', 'ui', (d) => `stitched: ${d.sides.length ? d.sides.map((p) => PART[p]).join(', ') : 'no side'}`, { eg: { sides: ['in', 'pause', 'out'] } }],

  // --- stop: three bordered buttons, and the way out
  ['stop.1', 'title', 'sign', 'stopped. breathe however it comes.', { src: 'kw' }],
  ['stop.2', 'body', 'sign', 'nothing here needs a bigger breath.', { src: 'kw' }],
  ['stop.air', 'body', 'sign', 'short of air? a smaller kite, or your own pace.'],
  ['stop.goOn', 'button', 'ui', 'go on'],
  ['stop.smaller', 'button', 'ui', 'smaller kite', { src: 'kw' }],
  ['stop.end', 'button', 'ui', 'end this round'],

  // --- dizzy or short of air
  ['dizzy.1', 'title', 'sign', 'rest here until it passes.', { src: 'kw' }],
  ['dizzy.2', 'body', 'sign', 'if you felt short of air, your own pace is enough.', { src: 'kw' }],
  ['dizzy.3', 'body', 'sign', "if it hasn't passed in 10 minutes, ask someone for help.", { src: 'kw' }],
  ['dizzy.4', 'body', 'sign', "that's enough plans for today. the kites will keep.", { src: 'kw' }],
  ['dizzy.emergency', 'body', 'sign', 'chest pain, fainting, or trouble speaking or moving: call emergency services now.'],
  // Y4: first view, in this order: dizzy.1, dizzy.now, dizzy.emergency, dizzy.3, dizzy.opens, dizzy.done.
  // under dizzy.more: dizzy.drive, safe.1, safe.2, safe.3, dizzy.2, dizzy.4, dizzy.quicker.
  ['dizzy.now', 'body', 'sign', 'sit or lie down. breathe normally. do not drive.'],
  ['dizzy.opens', 'body', 'sign', (d) => (d.first
    ? `the yard opens ${d.clock ? `at ${d.clock}` : 'in ten minutes'}.`
    : `your own kite opens ${d.clock ? `at ${d.clock}` : 'in ten minutes'}. plans and rules open tomorrow morning.`), { eg: { clock: '9:52 pm' } }],
  ['dizzy.more', 'button', 'ui', 'more about this'],
  ['dizzy.drive', 'body', 'sign', 'do not drive until it passes.'],
  ['dizzy.quicker', 'body', 'sign', 'quicker breaths are now switched off. your profile can switch them on, from tomorrow.'],
  ['dizzy.done', 'button', 'ui', 'done for today', { src: 'kw' }],

  // --- the daily cap: Norm's words, said once by the kite-maker when the sixth round closes
  ['cap.six', 'speech', 'km', "nicely done! that's enough striving for today, my friend. focused achievements are good! yet they must be balanced with open exploration, sensation, and play. remain here if you like, but use your remaining time to explore. there will be time for more achievements tomorrow.", { src: 'norm' }],
  ['cap.own', 'button', 'ui', 'fly my own kite'],
  ['cap.done', 'button', 'ui', 'finish for today', { src: 'd8' }],
  ['cap.minutes', 'body', 'sign', 'that is 12 minutes of plan breathing today, the most in one day. the round ends here.'],

  // --- a round that cannot begin, with the reason
  ['blocked.six', 'body', 'sign', "today's six rounds are flown. your own kite is open. it adds to no count."],
  ['blocked.minutes', 'body', 'sign', "today's 12 minutes of plan breathing are used. your own kite is open."],
  ['blocked.unguarded', 'body', 'sign', 'this browser is not letting windward keep anything, so only your own kite is open.'],
  ['blocked.unguarded.help', 'body', 'sign', 'a private window, or a device with no room left, is often the cause.'],
  ['blocked.resting', 'body', 'sign', 'you pressed “dizzy or short of air”. nothing flies for {minutes} more min.', { eg: { minutes: 7 } }],
  ['blocked.dizzy', 'body', 'sign', 'you pressed “dizzy or short of air” today. plans and rules open tomorrow morning.'],
  ['blocked.ended', 'body', 'sign', "the ending closed today's rounds. your own kite and your flights are open."],
  ['blocked.guided', 'body', 'sign', 'the round with a plan is flown once, on the first day. level 2 has the bead.'],
  ['blocked.quickerTwo', 'body', 'sign', 'two quicker rounds are flown today. two is the most in a day.'],
  ['blocked.quickerGap', 'body', 'sign', 'a quicker round never follows a quicker one. this one opens in {minutes} min.', { eg: { minutes: 7 } }],
  ['blocked.quickerOff', 'body', 'sign', 'quicker breaths are switched off since a dizzy press. your profile holds the switch.'],
  ['blocked.flights', 'body', 'sign', "today's two flights are flown, and the six rounds as well."],
  ['blocked.twoRounds', 'body', 'sign', 'two rounds do not fit in what is left of today. one round does.'],
  ['blocked.dailyBegun', 'body', 'sign', "today's round was begun once, and once is all. a new one is chalked tomorrow morning."],
  ['blocked.dailyClosed', 'body', 'sign', "today's wind opens when level 2's four knotted kites are earned."],
  ['blocked.half', 'body', 'sign', "the other half of the nine would pass today's six. it waits for another day."],
  ['blocked.level', 'body', 'sign', (d) => `${d.level} opens when these are earned: ${d.rows.map((r) => ROW[r]).join(', ')}.`, { eg: { level: 'level 2', rows: ['tallTop', 'square'] } }],
  ['blocked.row', 'body', 'sign', (d) => `${ROW[d.row]} opens when these are earned: ${d.rows.map((r) => ROW[r]).join(', ')}.`, { eg: { row: 'changing', rows: ['longTail', 'square'] } }],
  ['blocked.break', 'label', 'sign', 'begin opens in {seconds} s', { eg: { seconds: 14 } }],
  ['blocked.tomorrow', 'label', 'sign', 'the day turns tomorrow morning.'],

  // --- leaving and coming back
  ['away.clock', 'body', 'sign', "this device's clock has changed. what was flown under the old time counts as today's."],
  ['away.elsewhere', 'body', 'sign', 'windward is flying in another tab. this one goes on when that round is over.'],
  ['away.back', 'body', 'sign', 'you were away, so that kite was let go and left out.'],
  ['away.late', 'body', 'sign', (d) => `that round closed while you were away. ${d.n === 1 ? 'its kite is' : `its ${d.n} kites are`} kept.`, { eg: { n: 3 } }],
  ['away.lateNone', 'body', 'sign', 'that round closed while you were away, with no kite made yet.'],
  ['away.script', 'body', 'sign', (d) => `the first round starts over. the ${d.n === 1 ? 'kite you flew is' : `${d.n} kites you flew are`} kept.`, { eg: { n: 2 } }],

  // --- the break
  ['break.1', 'body', 'sign', "round's done. a 20-second break: breathe your own way. no need to press anything.", { src: 'kw' }],
  ['break.first', 'body', 'sign', 'first, 20 seconds of breathing normally.'],
  ['break.count', 'chip', 'ui', '{seconds}', { eg: { seconds: 12 } }],
  ['break.ready', 'label', 'sign', 'ready when you are. stay as long as you like.', { src: 'kw' }],
  ['break.km', 'caption', 'km', [
    "i'm restringing an old one. no hurry.",
    "these spars want sanding. i'll be a minute.",
    'the glue is still wet on this one.',
    "i'm winding the spool back. take your time.",
    'paper needs a moment to dry. so do i.',
  ]],
  ['break.bk', 'caption', 'bk', [
    "twenty seconds. i count them. you needn't.",
    'no bells for twenty. then they ring.',
    'the rope rests too. twenty.',
  ]],
  ['break.fc', 'caption', 'fc', [
    "i'm writing that round up. where did i put the pencil.",
    'the glass says fair. i wrote showers this morning.',
    "twenty seconds. i'll forecast the next twenty: dry.",
  ]],
  ['break.op', 'caption', 'op', [
    'changing the reel. twenty seconds of static.',
    "nobody's calling for a moment. it happens.",
    "the valves are warm. i'll leave them be.",
  ]],

  // --- the recap of a round
  ['recap.title', 'title', 'sign', 'the round'],
  ['recap.plan', 'body', 'sign', '{k} of {s} kites lay on the plan, all four sides.', { eg: { k: 4, s: 6 }, pair: { k: 6, s: 6 } }],
  ['recap.shape', 'say', 'km', typicalLine, { eg: { row: 'even', kite: evenB, size: 'medium' }, pair: { row: 'even', kite: evenA, size: 'medium' } }],
  // the typical kite can sit inside the rule in a round that earned nothing, and outside it in one that did
  ['recap.each', 'label', 'sign', 'each kite is laid against the shape on its own.'],
  ['recap.fine', 'caption', 'km', 'some shapes take a few rounds. the next one is open either way.'],
  ['recap.left', 'body', 'sign', '{n} let go and left out.', { eg: { n: 1 } }],
  ['recap.early', 'body', 'sign', 'the round ended at kite {n}.', { eg: { n: 3 } }],
  ['recap.own', 'body', 'sign', (d) => `six kites, your own way. a typical breath took ${secs(d.median)} seconds.`, { eg: { median: 4900 } }],
  ['recap.ownQuick', 'body', 'sign', (d) => `a typical breath took ${secs(d.median)} seconds. three seconds a breath earns this kite.`, { eg: { median: 2600 } }],
  ['recap.ownFew', 'body', 'sign', (d) => `${d.n === 1 ? '1 kite was' : `${d.n} kites were`} finished. four finished kites earn this one.`, { eg: { n: 3 } }],
  ['recap.typical', 'body', 'sign', (d) => `your typical kite: in ${secs(d.in)} · pause ${secs(d.pause)} · out ${secs(d.out)} · rest ${secs(d.rest)} s.`,
    { src: 'kw', eg: evenA }],
  ['recap.noStamp', 'label', 'sign', 'there is no stamp to earn in this one.'],
  ['recap.saved', 'label', 'sign', 'your kites are still saved.'],
  ['recap.stamp', 'chip', 'sign', (d) => `${ROW[d.row]} · earned at kite ${d.n}`, { eg: { row: 'longTail', n: 5 } }],
  ['recap.count', 'chip', 'sign', (d) => `${ROW[d.row]} · ${rounds(d.count)}`, { eg: { row: 'even', count: 4 } }],
  ['recap.rank', 'chip', 'sign', (d) => `${ROW[d.row] ?? d.name}: ${RANK[d.rank]}`, { src: 'd8', eg: { row: 'tallTop', rank: 'adept' } }],
  ['recap.explore', 'chip', 'sign', (d) => `your own kite · ${rounds(d.count)}`, { eg: { count: 7 } }],
  ['recap.exploreRank', 'chip', 'sign', (d) => `exploration ${RANK[d.rank]}`, { src: 'norm', eg: { rank: 'apprentice' } }],
  ['recap.next', 'button', 'ui', 'next'],
  ['recap.toList', 'button', 'ui', 'to the kite list'],
  ['recap.finish', 'button', 'ui', 'finish for today', { src: 'd8' }],

  // --- the stamp: each teacher, in their own lane
  ['earn.km', 'caption', 'km', [
    "{rowName}: stamped. i'll hang it on the hill line.",
    "{rowName}: four of the last five. i'll ink the stamp.",
    "that's {rowName} cut and flown. the stamp is dry.",
    "{rowName} goes on the line. i've a peg free.",
  ], { eg: { row: 'longTail' } }],
  ['earn.bk', 'caption', 'bk', [
    '{rowName}. four of five on the bell. stamped.',
    "{rowName}, to time. it's in the ledger.",
    'four of five inside the bells. {rowName}. done.',
  ], { eg: { row: 'square' } }],
  ['earn.fc', 'caption', 'fc', [
    "{rowName}, from under the sheet. i've entered it in ink.",
    "{rowName}. the book has a line for it. now it's filled.",
    'four of five, sheet and all. {rowName} goes in the book.',
  ], { eg: { row: 'even' } }],
  ['earn.heart', 'caption', 'km', [
    '{rowName}, with the plan still on the wall. stamped.',
    '{rowName}, and nothing to copy from. it goes on the line.',
  ], { eg: { row: 'square' } }],
  ['earn.op', 'caption', 'op', [
    '{rowName}, with the set switched on. logged.',
    "{rowName}. six voices went by. it's in the log.",
  ], { eg: { row: 'longTail' } }],
]
