// The hill's levels: the list, every row's card, each level's opening and closing
// scene, the offers, the watch, the hidden kite and its call, the ending, and the
// day after it.

import { ROW, SIZE, RANK, LEVEL, PLACE } from './names.js'
import { plain, rounds, list, whole } from '../fmt.js'

const numbers = (p) => `in ${plain(p.in)} · pause ${plain(p.pause)} · out ${plain(p.out)} · rest ${plain(p.rest)}`
const egPlan = { rest: 500, in: 4000, pause: 500, out: 6000 }
const rows = (ids) => list(ids.map((r) => ROW[r]))

export default [
  // --- the levels, seen whole
  ['level.title', 'title', 'sign', (d) => `${LEVEL[d.level]} · ${PLACE[d.place]}`, { eg: { level: 2, place: 'fence' } }],
  ['level.new.1', 'label', 'sign', 'shapes, at your own pace', { src: 'plan' }],
  ['level.new.2', 'label', 'sign', 'a plan to follow and a moving bead', { src: 'plan' }],
  ['level.new.nine', 'label', 'sign', 'nine breaths, and how each one leaves you', { src: 'plan' }],
  ['level.new.3', 'label', 'sign', 'your kite is hidden; you say how close it was', { src: 'plan' }],
  ['level.new.heart', 'label', 'sign', 'no bead, and one last flight with no kite either', { src: 'plan' }],
  ['level.new.4', 'label', 'sign', 'keep flying while a voice plays', { src: 'plan' }],
  ['level.new.5', 'label', 'sign', 'listen, and keep flying'],
  ['level.complete', 'chip', 'ui', 'complete'],
  ['level.open', 'chip', 'ui', 'open'],
  ['level.locked', 'chip', 'ui', 'locked'],
  ['level.why.2', 'label', 'sign', "opens with level 1's six knotted kites"],
  ['level.why.nine', 'label', 'sign', "opens with level 2's four knotted kites"],
  ['level.why.3', 'label', 'sign', "opens with level 2's four knotted kites"],
  ['level.why.heart', 'label', 'sign', "opens with level 3's four knotted kites"],
  ['level.why.4', 'label', 'sign', 'opens the day after the ending'],
  ['level.why.5', 'label', 'sign', "opens with level 4's four knotted kites"],
  ['level.openIt', 'button', 'ui', (d) => `open ${LEVEL[d.level]}`, { src: 'd8', eg: { level: 3 } }],

  // --- the kite list
  ['list.levels', 'button', 'ui', 'levels', { src: 'd8' }],
  ['list.profile', 'button', 'ui', 'profile'],
  ['list.core', 'label', 'sign', (d) => `earn these to open ${LEVEL[d.next]}`, { src: 'd8', eg: { next: 2 } }],
  ['list.coreEnd', 'label', 'sign', 'earn these to reach the ending'],
  ['list.optional', 'label', 'sign', 'these open nothing. fly them when you like.'],
  ['list.knot.aria', 'aria', 'ui', 'knotted: one of the kites that open the next level'],
  ['list.next', 'chip', 'ui', 'next', { src: 'd8' }],
  ['list.notYet', 'chip', 'ui', 'not yet'],
  ['list.lockedRow', 'chip', 'ui', 'locked', { src: 'd8' }],
  ['list.earned', 'chip', 'sign', (d) => `earned ${d.date} · ${SIZE[d.size]}`, { eg: { date: '3 march', size: 'medium' } }],
  ['list.count', 'chip', 'sign', (d) => rounds(d.count), { eg: { count: 3 } }],
  ['list.three', 'body', 'sign', 'three rounds flown on this one. the next kite is marked, and a smaller size is on the card.'],
  ['list.allEarned', 'label', 'sign', 'every kite here is earned. any of them flies when you like.'],

  // --- a row's card
  ['card.fly', 'button', 'ui', 'fly this one', { src: 'd8' }],
  ['card.back', 'button', 'ui', 'back to the list', { src: 'd8' }],
  ['card.rule', 'label', 'sign', 'four of five in one round', { src: 'd8' }],
  ['card.six', 'body', 'sign', 'a round is six kites. it uses one of the six rounds in a day.'],
  ['card.inNumbers', 'button', 'ui', 'the rule in numbers'],
  ['card.shortRest', 'body', 'sign', 'with a short rest at each end: a moment still at the top, and at the bottom.'],
  ['card.begun', 'body', 'sign', 'a round counts as one of the six once it is begun, finished or not.'],
  ['card.numbers', 'label', 'sign', (d) => numbers(d.plan), { src: 'kw', eg: { plan: egPlan } }],
  ['card.whole', 'label', 'sign', (d) => `${plain(whole(d.plan))} seconds a breath`, { eg: { plan: egPlan } }],
  ['card.small', 'body', 'sign', "small breaths are fine. it's the timing.", { src: 'kw' }],
  ['card.half', 'body', 'sign', 'half again as long is enough.', { src: 'd8' }],
  ['card.limits', 'body', 'sign', 'nothing is earned by a breath under 4 seconds, or by any hold over 4.'],
  ['card.noBead', 'body', 'sign', 'no bead and no plan. go at your own pace.'],
  ['card.plan', 'body', 'sign', 'six kites with the bead. a side is stitched when it lands on the plan.'],
  ['card.hidden', 'body', 'sign', 'six kites with the bead, behind the sheet. you call each one before it is shown.'],
  ['card.heart', 'body', 'sign', 'the bead goes round once. then six kites without it. the plan returns after each.'],
  ['card.ranks', 'body', 'sign', 'each successful round adds one. ranks: novice 1, apprentice 3, adept 10, expert 25, veteran 50, master 100, grandmaster 1,000.', { src: 'd8' }],
  ['card.nextRank', 'label', 'sign', (d) => `${d.more} more for ${RANK[d.rank]}`, { src: 'd8', eg: { more: 7, rank: 'adept' } }],

  // level 1: the skill as the list words it, then the card's own line
  ['row.own.skill', 'label', 'sign', 'kites flown breathing as you like', { src: 'd8' }],
  ['row.own.card', 'body', 'sign', 'no rule. a round with four finished kites, at 3 seconds a breath or more, earns it.'],
  ['row.own.free', 'body', 'sign', 'this one uses none of the six rounds in a day.'],
  ['row.even.skill', 'label', 'sign', 'an in-breath and an out-breath the same length', { src: 'd8' }],
  ['row.even.card', 'body', 'sign', 'the same means within 0.6 seconds, or a fifth of the longer one if that is more.'],
  ['row.slow.skill', 'label', 'sign', 'one whole breath lasting {seconds} seconds or more', { src: 'd8', eg: { seconds: 8 } }],
  ['row.slow.card', 'body', 'sign', 'any shape. the rest and the pause count toward the whole.'],
  ['row.slow.top', 'body', 'sign', 'a whole breath over 15 seconds is not counted. longer adds nothing.'],
  ['row.longTail.skill', 'label', 'sign', 'an out-breath longer than the in-breath', { src: 'd8' }],
  ['row.longTail.card', 'body', 'sign', 'longer means 1.5 times as long, and at least 1 second more.'],
  ['row.tallTop.skill', 'label', 'sign', 'an in-breath longer than the out-breath', { src: 'd8' }],
  ['row.tallTop.card', 'body', 'sign', 'longer means 1.5 times as long, and at least 1 second more.'],
  ['row.rightWing.skill', 'label', 'sign', 'a pause at the top longer than the rest at the bottom', { src: 'd8' }],
  ['row.rightWing.card', 'body', 'sign', 'longer means 1.5 times as long, and 1 second more. a pause over 4 seconds earns nothing.'],
  ['row.leftWing.skill', 'label', 'sign', 'a rest at the bottom longer than the pause at the top', { src: 'd8' }],
  ['row.leftWing.card', 'body', 'sign', 'longer means 1.5 times as long, and 1 second more. a rest over 4 seconds earns nothing.'],
  ['row.square.skill', 'label', 'sign', 'all four parts the same length', { src: 'd8' }],
  ['row.square.card', 'body', 'sign', 'each part 2 to 4 seconds. the pause and the rest are soft, not a clamped hold.'],
  ['row.matched.skill', 'label', 'sign', 'each kite the same as the one before', { src: 'd8' }],
  ['row.matched.card', 'body', 'sign', 'the first kite sets the shape and is left out. the next five are compared.'],
  // rows that exist only above level 1
  ['row.changing.skill', 'label', 'sign', 'the plan changes on every kite', { src: 'd8' }],
  ['row.changing.card', 'body', 'sign', 'even kite, long tail and square sail, never the same twice running.'],
  ['row.changing.locked', 'label', 'sign', 'opens when even kite, long tail and square sail are earned here'],
  ['row.lastFlight.skill', 'label', 'sign', 'no bead, and no kite to see'],
  ['row.lastFlight.card', 'body', 'sign', 'the bead goes round once. then six kites behind the sheet, each one called.'],
  ['row.lastFlight.choose', 'label', 'sign', 'which plan? the choice is yours.'],
  ['row.lastFlight.locked', 'label', 'sign', 'opens when the first three kites here are earned'],
  ['row.wind.skill', 'label', 'sign', 'six kites, a plan each, new every day'],
  ['row.heartDay.skill', 'label', 'sign', 'one plan from memory, picked by the date'],

  // --- what the teachers say while you fly. rare, and dropped if a cue is due.
  ['l1.say', 'caption', 'km', [
    'four spars, four parts. the paper only shows what you did.',
    'a long out-breath makes the tail. that is all a tail is.',
    'the pause sets the width. short pause, narrow kite.',
    "i'm mending a spool. fly what you like.",
    'the top spar is your in-breath. i just glue it.',
    'wide kites come from long pauses. narrow ones fly too.',
  ]],
  ['l2.say', 'caption', 'bk', [
    'the bead leads. follow at your own lag.',
    'late by the same amount every time is on time.',
    'four bells. the low one is the rest.',
    "the bell won't wait. it won't hurry either.",
    'press when your breath turns, not when the bell does.',
    'the short sides are half a second. no counting.',
  ]],
  ['l3.say', 'caption', 'fc', [
    'say the number first. then we lift the sheet.',
    'a 2 that turns out true is a true forecast.',
    'i had wednesday down as still. the fence blew over.',
    "the kite is behind the sheet. your feel for it isn't.",
    'i called fog this morning. look at it.',
    'a 6 and a 1 cost the same here. nothing.',
  ]],
  ['heart.say', 'caption', 'km', [
    "the wall's behind you. the plan is still on it.",
    'you cut this one with no pencil line. so do i, mostly.',
    'four spars, same as the first morning.',
  ]],

  // --- level 1 closes (it opened with the meeting)
  ['l1.close.1', 'caption', 'km', (d) => `${ROW[d.row]} makes six knotted kites off this bench.`, { eg: { row: 'square' } }],
  ['l1.close.2', 'caption', 'km', "here's a spool, wound for your size. it's yours."],
  ['l1.close.3', 'caption', 'km', 'see the fence line? the bells you heard start there.'],
  ['l1.close.3quiet', 'caption', 'km', 'see the fence line? the bells hang there. a plan comes with them.'],

  // --- level 2: the fence line, noon
  ['l2.open.1', 'caption', 'bk', 'your last round: about {seconds} seconds a kite. your own clock.', { eg: { seconds: 9 } }],
  ['l2.open.2', 'caption', 'bk', 'here the bead keeps the clock. four bells, four turns.'],
  ['l2.open.3', 'caption', 'bk', "i ring the plan. i don't ring you.", { src: 'plan' }],
  ['l2.begin', 'button', 'ui', 'begin'],
  ['l2.close.1', 'caption', 'bk', '{k} of that six, inside the bells on every side.', { eg: { k: 5 }, pair: { k: 4 } }],
  ['l2.close.2', 'caption', 'bk', 'take the hand bell. the low one. it rings the rest.'],
  ['l2.close.3', 'caption', 'bk', 'the hut with the board is next. they cover the kite there.'],

  // --- level 3: the weather hut, overcast
  ['l3.open.1', 'caption', 'fc', '{k} of your last six lay on the plan. you saw each land.', { eg: { k: 5 }, pair: { k: 3 } }],
  ['l3.open.2', 'caption', 'fc', 'here a sheet covers the kite. you call it first, 1 to 6.'],
  ['l3.open.3', 'caption', 'fc', "i called rain for tuesday. it stayed dry. now it's your call."],
  ['l3.begin', 'button', 'ui', 'begin'],
  ['l3.close.1', 'caption', 'fc', 'you called every kite before the sheet came off. i only lift it.'],
  ['l3.close.2', 'caption', 'fc', 'this page of the log is yours. your calls, beside my forecasts.'],
  ['l3.close.3', 'caption', 'fc', 'the ridge is above us. i never know what the wind does there.'],

  // --- by heart: the ridge, dusk. all three have come up.
  ['heart.open.1', 'caption', 'bk', 'once round with the bell. then i set it down.'],
  ['heart.open.2', 'caption', 'fc', "one look at the plan. after that i've nothing to read from."],
  ['heart.open.3', 'caption', 'km', 'the plan stays pinned to the wall. the kite goes up without it.'],
  ['heart.begin', 'button', 'ui', 'begin'],
  ['heart.last.1', 'caption', 'fc', "the last flight. no bead, no kite to see. i'll hold the sheet."],
  ['heart.last.2', 'caption', 'km', 'three plans on the wall. take whichever one you like.'],

  // --- the watch, before every by heart round
  ['watch.title', 'title', 'sign', 'watch once'],
  ['watch.1', 'body', 'sign', 'the bead goes round the plan one time. breathe normally while you watch.'],
  ['watch.2', 'body', 'sign', 'then the bead and the plan are taken away.'],
  ['watch.go', 'button', 'ui', 'watch the bead'],
  ['watch.now', 'chip', 'ui', 'watching'],
  ['watch.resize', 'cue', 'sign', 'new size, new numbers. one more look.'],
  ['watch.after', 'cue', 'sign', 'the plan is back until your next kite.'],

  // --- the hidden kite, the call, the reveal
  ['call.hidden', 'chip', 'sign', 'your kite is behind the sheet'],
  ['call.ask', 'title', 'sign', 'how close was that kite to the plan?', { src: 'mock' }],
  ['call.low', 'label', 'ui', 'not close at all', { src: 'mock' }],
  ['call.high', 'label', 'ui', 'very close'],
  ['call.six', 'label', 'sign', '6 means all four sides.'],
  ['call.n', 'button', 'ui', '{n}', { eg: { n: 4 } }],
  ['call.n.aria', 'aria', 'ui', '{n}, on a line from 1, not close at all, to 6, very close', { eg: { n: 4 } }],
  ['call.easy', 'cue', 'sign', 'breathe normally while you choose.'],
  ['call.reveal', 'caption', 'fc', (d) => `you said ${d.r} · ${d.n} ${d.n === 1 ? 'side' : 'sides'}`, { eg: { r: 5, n: 3 }, pair: { r: 2, n: 4 } }],
  ['call.free', 'body', 'sign', 'calls earn nothing and cost nothing. only the kite is stamped.'],
  ['call.under', 'label', 'ui', (d) => `you said ${d.r} · ${d.sides} ${d.sides === 1 ? 'side' : 'sides'}`, { eg: { r: 5, sides: 4 } }],

  // --- the offers
  ['offer.open', 'caption', 'sign', (d) => `${LEVEL[d.level]} is open. stay here, or go on?`, { src: 'd8', eg: { level: 3 } }],
  ['offer.go', 'button', 'ui', (d) => `open ${LEVEL[d.level]}`, { src: 'd8', eg: { level: 3 } }],
  ['offer.stay', 'button', 'ui', (d) => `stay in ${LEVEL[d.level]}`, { src: 'd8', eg: { level: 2 } }],
  ['offer.ready', 'button', 'ui', "i'm ready for the next level of my training", { src: 'norm' }],
  ['offer.left', 'body', 'sign', (d) => `still to earn here: ${rows(d.rows)}.`, { eg: { rows: ['tallTop', 'square'] } }],
  ['offer.nine.1', 'caption', 'fc', 'two doors today. nine breaths to fly and mark, or level 3.'],
  ['offer.nine.2', 'caption', 'fc', "i'd forecast which you'll pick. i'd lose."],
  ['offer.nine.go', 'button', 'ui', 'fly the nine breaths'],
  ['offer.nine.stay', 'button', 'ui', 'go on with level 3'],
  ['offer.nine.later', 'label', 'sign', 'the nine breaths stay on the wind chart.'],

  // --- the ending: plays once, after the last flight is earned
  ['end.1', 'caption', 'bk', "that's the bell down. it only ever rang the plan."],
  ['end.2', 'caption', 'fc', 'the sheet comes off. every call in the book is yours.'],
  ['end.3', 'caption', 'km', "you don't need the wall for this one.", { src: 'plan' }],
  ['end.4', 'caption', 'km', (d) => `${d.kites} kites on the line. every one was cut to your breath.`, { eg: { kites: 18 } }],
  ['end.day', 'body', 'sign', "that closes today's rounds. your own kite and your flights stay open."],
  ['end.tomorrow', 'body', 'sign', 'tomorrow the board carries a round for the day, and every kite on the list still flies.'],
  ['end.mast.aria', 'aria', 'ui', 'on the next rise, a mast. one window is lit.'],
  ['end.done', 'button', 'ui', 'done for today'],
  ['end.stay', 'button', 'ui', 'stay on the ridge'],

  // --- the day after, and every day after that
  ['after.turns', 'body', 'sign', "the board takes turns now: today's wind one day, one plan by heart the next."],
  ['after.list', 'body', 'sign', 'the knotted kites are all earned. any kite on the list flies when you like.'],
  ['after.mast', 'body', 'sign', 'the relay hut. one window is lit. nothing opens there yet.'],
  ['after.km', 'caption', 'km', [
    'same bench, same paper. pick any plan off the wall.',
    "the line's full. i'm putting up a second.",
    "i'm cutting a spare. yours are all up there.",
  ]],
]
