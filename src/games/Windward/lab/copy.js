// Every word on the lab page. Lower case, short, plain: nothing about what a breath
// does, and nothing about how a kite went.

import { RULES } from '../core/index.js'
import { say } from '../words/index.js'

const s = (ms) => (ms === null || ms === undefined ? '–' : (Math.round(ms / 100) / 10).toFixed(1))
export const secs = s

export const TITLE = 'windward: ways to press'

// intro.safe1 to 3, word for word from kitewright_design.md
export const SAFETY = [
  'if you feel dizzy, light-headed or tingly, stop and breathe normally.',
  'these are common signs of breathing more air than your body needs.',
  'if you feel short of air or uneasy, stop and breathe normally.',
]
// The game's own notice, read from words/ so that the two cannot differ.
export const WHO = [say('safe.who'), say('safe.where')]
export const INTRO = {
  what: 'each breath draws a kite with four parts: rest, in, pause, out. here are five ways to tell the game where your breath is.',
  how: 'try as many as you like, about three minutes each. fly six kites of your own, then six to a plan. answer two questions. at the end, put the ways in order.',
  seat: 'sit down for this, somewhere steady.',
  privacy: 'nothing leaves this device unless you copy it.',
  start: 'start',
  carryOn: 'carry on',
  clear: 'clear what is here',
}

export const HOW = {
  begin: [
    'breathe normally. press begin just as an out-breath ends, then hold “breathe in” and “breathe out” with your breath.',
    'press begin for every kite. between kites, breathe normally for as long as you like.',
  ],
  flow: [
    'hold “breathe out” on any out-breath to join. when you let go, a kite starts. hold each pad while your breath moves.',
    'each out-breath ends one kite and starts the next. to rest, stop pressing: after 4 seconds the kite is put away and costs nothing. come back on an out-breath.',
  ],
  thumb: [
    'put one thumb on the track. slide up as you breathe in, down as you breathe out, and keep still while your breath is still.',
    'an out-breath joins. to rest, lift your thumb. you can put it down anywhere.',
  ],
  touches: [
    'touch only while your breath is still. touch “bottom of your breath” as your out-breath ends, and lift as you breathe in. touch “top of your breath” as your in-breath ends, and lift as you breathe out.',
    'a quick turn is a quick tap. to rest, stop touching.',
  ],
  belly: [
    'lie on your back with the phone flat on your belly, screen up. first you show it three in-breaths. then your hands are free.',
    'this one is an experiment. it needs a phone with a motion sensor, and it cannot tell short pauses well. every breath it feels becomes a kite.',
  ],
}
export const KEYS = {
  begin: 'with a keyboard: tab to begin and press enter, up arrow for in, down arrow for out.',
  flow: 'with a keyboard: up arrow for in, down arrow for out.',
  thumb: 'with a keyboard: hold up arrow for in, down arrow for out.',
  touches: 'with a keyboard: up arrow for the top, down arrow for the bottom.',
}

export const PICK = {
  title: 'choose a way to press',
  tried: 'tried',
  experiment: 'an experiment',
  next: 'finish, and put them in order',
  nextOne: 'finish',
}

const plan = (p) => `in ${s(p.in)} · pause ${s(p.pause)} · out ${s(p.out)} · rest ${s(p.rest)} seconds`
export const ROUND = {
  own: { name: 'your own kites', line: 'six kites, breathing as you like.', go: 'fly your own kites' },
  even: {
    name: 'even kites',
    line: (p) => `next, six kites to a plan, following the bead. ${plan(p)}. small breaths are fine. it’s the timing.`,
    go: 'fly to the plan',
  },
  wait: (n) => `breathe normally. ready in ${n}`,
  back: 'choose another way',
  skip: 'go to the questions',
}
export const BLOCKED = {
  dizzy: 'plans are closed on this device until tomorrow.',
  time: 'that is twelve minutes of planned breathing today, which is the limit. your own kites are still open.',
  rounds: 'that is six planned rounds today, which is the limit. your own kites are still open.',
}

export const PLAY = {
  stop: 'stop',
  dizzy: 'dizzy or short of air',
  dizzyLabel: 'dizzy or short of air: stop',
  kite: (n) => `kite ${n} of ${RULES.SLOTS_PER_ROUND}`,
  phase: { rest: 'rest', in: 'in', pause: 'pause', out: 'out', done: 'kite made' },
  wait: { begin: 'between kites', other: 'resting' },
  joining: 'joining',
  over: 'round finished',
  hint: {
    begin: 'breathe normally. press begin just as an out-breath ends.',
    flow: 'breathe normally. hold “breathe out” on an out-breath to join.',
    thumb: 'breathe normally. slide down on an out-breath to join.',
    touches: 'breathe normally. touch the bottom pad as an out-breath ends.',
    belly: 'breathe normally.',
  },
  bead: (part, left) => `bead: ${part}${left === null ? '' : ` ${Math.ceil(left / 1000)}`}`,
  // shown at once after a press that cannot work: the game's own lines
  tip: (id, tip) => say(`press.${id}.tip.${tip}`),
  // shown after two goes in a row that made no kite
  howTo: {
    begin: 'a kite needs all of it: press begin as an out-breath ends, then hold “breathe in”, then hold “breathe out”.',
    flow: 'a kite needs both pads: let go of “breathe out”, then hold “breathe in”, then hold “breathe out”.',
    thumb: 'a kite needs both ways: slide down to join, then up as you breathe in, then down as you breathe out.',
    touches: 'a kite needs three touches: the bottom pad, then the top pad, then the bottom pad.',
    belly: 'it felt no whole breath. lie still, or press “teach it over”.',
  },
  cue: {
    slowDown: say('cue.slowDown'),
    air: say('cue.air'),
    airSmall: say('cue.airSmall'),
    breatheOut: 'breathe out whenever you’re ready.',
    breatheIn: 'breathe in whenever you’re ready.',
    letGo: 'let go whenever you’re ready.',
    slower: 'slower is fine. stop any time.',
    beginFirst: 'first press begin, as an out-breath ends. then breathe in.',
    joinOut: 'join on an out-breath. then breathe in.',
    kiteLetGo: 'breathe however you like. come back when you are ready.',
  },
}
export const MEASURED = {
  title: 'what it measured',
  caption: 'each kite, in seconds',
  kite: 'kite',
  parts: { rest: 'rest', in: 'in', pause: 'pause', out: 'out' },
  plan: 'the plan',
  middle: 'middle',
  gone: 'let go',
  none: 'no kites were measured.',
}

export const STOP = {
  title: 'stopped. breathe however it comes.',
  line: 'nothing here needs a bigger breath.',
  goOn: 'go on',
  smaller: 'smaller kite',
  end: 'end this round',
  finish: 'finish for today',
}
export const DIZZY = {
  title: 'rest here until it passes.',
  lines: [
    ...SAFETY, say('dizzy.emergency'),
    'if you felt short of air, your own pace is enough.',
    'if it hasn’t passed in 10 minutes, ask someone for help.',
    'that’s enough for today. on this device the lab is closed until tomorrow.',
  ],
  next: 'show the results',
}
export const CLOSED = 'you pressed “dizzy or short of air” today, so the lab is closed on this device until tomorrow.'

export const ASK = {
  fit: { title: 'did it fit your breathing?', labels: ['not at all', 'a little', 'somewhat', 'quite a bit', 'very much', 'completely'] },
  sure: {
    title: 'how sure were you when to press?',
    hands: 'how sure were you when a kite started and ended?',
    labels: ['not at all sure', 'a little sure', 'somewhat sure', 'quite sure', 'very sure', 'completely sure'],
  },
  skip: 'prefer not to answer',
  next: 'next',
}
export const RANK = {
  title: 'put them in order',
  line: 'the one you would most like to play with goes first.',
  up: (name) => `move ${name} up`,
  down: (name) => `move ${name} down`,
  next: 'next',
}
export const END = {
  title: 'the results',
  privacy: 'nothing has left this device. copying puts the text below on your clipboard. no name goes with it.',
  copy: 'copy results',
  copied: 'copied.',
  byHand: 'copying did not work here. select the text below and copy it.',
  label: 'results as text',
  back: 'try another',
  clear: 'clear the results',
}
