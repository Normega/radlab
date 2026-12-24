// Every word on the page. Lower case, short, plain. Nothing says what a breath
// does, and nothing comments on how a kite went.

import { RULES, planOf } from '../core/index.js'

export const TITLE = 'breath controls test'
export const CONTROL = { two: 'two pads', one: 'one button' }

const s = (ms) => String(Math.round(ms / 100) / 10)
export const secs = (ms) => (ms === null || ms === undefined ? '–' : s(ms))

// word for word from kitewright_design.md: intro.safe1 to 3
export const SAFETY = [
  'if you feel dizzy, light-headed or tingly, stop and breathe normally.',
  'these are common signs of breathing more air than your body needs.',
  'if you feel short of air or uneasy, stop and breathe normally.',
]

export const INTRO = {
  what: 'you press along with your own breathing, and each breath draws a kite. there are two ways to press, and this test compares them.',
  long: (quick) => (quick ? 'it takes about seven minutes.' : 'it takes about fifteen minutes.'),
  seat: 'sit down for this one, somewhere steady.',
  privacy: 'nothing leaves this device unless you copy it at the end.',
  start: 'start',
  saved: 'there is an unfinished test on this device.',
  savedEnd: 'there are results from an earlier test on this device.',
  carryOn: 'carry on with it',
  show: 'show them',
  clear: 'clear it and start new',
}

export const HOW = {
  title: (control) => CONTROL[control],
  next: 'next',
  two: [
    'breathe normally. press begin just as an out-breath ends.',
    'your breath is out now. wait until you want to breathe in: that short rest is part of the kite.',
    'hold “breathe in” while you breathe in. let go at the top.',
    'pause until you want to breathe out.',
    'hold “breathe out” while you breathe out. let go when it is all out. that is one kite.',
  ],
  one: [
    'breathe normally. press begin just as an out-breath ends.',
    'your breath is out now. wait until you want to breathe in: that short rest is part of the kite.',
    'hold the button while you breathe in. let go at the top.',
    'pause until you want to breathe out.',
    'hold the button while you breathe out. let go when it is all out. that is one kite.',
  ],
  turn: 'press when your breath turns.',
  easy: 'between kites, breathe normally for as long as you like.',
  keys: {
    two: 'with a keyboard: enter to begin, up arrow to breathe in, down arrow to breathe out, esc to stop.',
    one: 'with a keyboard: enter to begin, space to breathe, esc to stop.',
  },
}

const numbers = (row, size) => {
  const p = planOf(row, size)
  return `in ${s(p.in)} · pause ${s(p.pause)} · out ${s(p.out)} · rest ${s(p.rest)} seconds`
}
const small = "small breaths are fine. it's the timing."

export function roundCard(spec, size) {
  if (spec.kind === 'own') return { name: 'own kite', lines: ['six kites, breathing as you like.', 'there is no shape to make.'] }
  if (spec.kind === 'rule') {
    return { name: 'long tail', lines: ['six kites, with an out-breath longer than the in-breath.', 'half as long over is enough. there is no bead: go at your own pace.', small] }
  }
  const name = spec.row === 'square' ? 'square sail' : 'even kite'
  if (spec.kind === 'heart') {
    return { name: `${name}, by heart`, lines: ['watch the bead go round once. then make six kites without it.', numbers(spec.row, size), small] }
  }
  return {
    name, plan: true,
    lines: ['six kites, following the bead. it starts when you press begin, as an out-breath ends.', numbers(spec.row, size), small],
  }
}

export const BREAK = {
  line: `first, ${RULES.BREAK_S} seconds of breathing normally.`,
  skip: 'skip the wait',
  start: 'start',
}

export const PLAY = {
  begin: 'begin',
  beginWhen: 'press as your out-breath ends',
  over: 'begin over',
  overWhen: 'if your breath was not out yet',
  watch: 'watch the bead',
  watching: 'watching',
  stop: 'stop',
  dizzy: 'dizzy or short of air',
  dizzyLabel: 'I feel dizzy or short of air; stop the test',
  in: 'breathe in',
  out: 'breathe out',
  one: 'breathe',
  kite: (n) => `kite ${n} of ${RULES.SLOTS_PER_ROUND}`,
  phase: { rest: 'your breath is out', in: 'breathing in', pause: 'pause', out: 'breathing out', done: 'kite made' },
  wait: 'between kites',
  ended: 'round finished',
  bead: (part) => `the bead: ${part}`,
  beadLeft: (part, left) => `bead: ${part} ${Math.ceil(left / 1000)}`,
  hint: {
    wait: 'breathe normally. press begin just as an out-breath ends.',
    rest: { two: 'hold “breathe in” as you start breathing in.', one: 'hold as you start breathing in.' },
    in: 'let go at the top.',
    pause: { two: 'hold “breathe out” as you start breathing out.', one: 'hold as you start breathing out.' },
    out: 'let go when it is all out.',
    done: '',
    watchBefore: 'breathe normally while you watch.',
    watchDone: 'now without the bead. press begin just as an out-breath ends.',
    flown: 'breathe normally.',
    cap: 'that is the longest a round can be. breathe normally.',
  },
  cue: {
    breatheOut: "breathe out whenever you're ready.",
    breatheIn: "breathe in whenever you're ready.",
    letGo: "let go whenever you're ready.",
    slower: 'slower is fine. stop any time.',
    beginFirst: 'first press begin, as an out-breath ends. then breathe in.',
    kiteLetGo: 'breathe however you like. when you are ready, press begin as an out-breath ends.',
  },
}

export const STOP = {
  title: 'stopped. breathe however it comes.',
  line: 'nothing here needs a bigger breath.',
  carryOn: 'carry on',
  finish: 'finish for today',
}

// dizzy.1 to dizzy.4 in kitewright_design.md, less its words about plans and kites
export const DIZZY = {
  title: 'rest here until it passes.',
  lines: [
    SAFETY[0], SAFETY[1],
    'if you felt short of air, your own pace is enough.',
    "if it hasn't passed in 10 minutes, ask someone for help.",
    "that's enough for today. on this device the test is closed until tomorrow.",
  ],
  next: 'show the results',
}

export const DIZZY_DAY = {
  line: 'you pressed “dizzy or short of air” today, so the test is closed on this device until tomorrow.',
  results: 'the results so far are still here.',
}

export const BLOCKED = {
  title: 'that is all the breathing for this visit.',
  line: 'a visit has a limit of twelve minutes of patterned breathing, and the next round would pass it.',
  next: 'go on',
}

export const FIT = {
  title: (control) => `${CONTROL[control]}: did pressing fit your breathing?`,
  labels: ['not at all', 'a little', 'somewhat', 'quite a bit', 'very much', 'completely'],
  skip: 'prefer not to answer',
  next: 'next',
}
export const PREFER = {
  title: 'which control felt more like breathing?',
  options: [['two', 'two pads'], ['one', 'one button'], ['same', 'no difference'], ['skip', 'prefer not to answer']],
  next: 'next',
}

export const END = {
  title: 'the results',
  stopped: 'the test ended early. these are the rounds so far.',
  bounds: '“up to” and “cannot be told” mean the presses of one button do not say which breath they were.',
  none: 'no rounds were flown.',
  size: { full: 'full size', medium: 'medium size', small: 'small size' },
  succeeded: 'kites that met the shape',
  finished: 'kites finished',
  unscored: 'kites let go, not scored',
  outOf: (n, of) => `${n} of ${of}`,
  outOfScored: (n, of) => `${n} of ${of} scored`,
  atMost: (n) => `up to ${n}`,
  atLeast: (n) => `${n} or more`,
  shortStill: 'held back only by a pause or rest under 0.3 s',
  leftOut: 'kites in doubt, left out of pace and medians',
  whole: 'median whole breath',
  under4: 'breaths under 4 s',
  under3: 'breaths under 3 s',
  lost: 'pauses lost',
  rule: { twoPads: 'two pads', oneButtonOrder: 'one button, by order', oneButton300: 'one button, 0.3 s rule' },
  unknown: 'cannot be told',
  split: 'in-breaths with a lift of 0.3 s or more',
  reversed: 'kites started on the out-breath',
  outside: 'presses with no kite open',
  ignored: 'presses that did nothing',
  second: 'second fingers on a held pad',
  slides: 'slides from pad to pad',
  cancelled: 'touches the phone took away',
  medians: 'median parts, in seconds',
  parts: { rest: 'rest', in: 'in', pause: 'pause', out: 'out' },
  ended: { stop: 'stopped early', dizzy: 'ended by dizzy or short of air', cap: 'ended by the 3 minute limit', reload: 'cut short by a reload' },
  answers: 'your answers',
  fit: (control) => `${CONTROL[control]} fit your breathing`,
  prefer: 'felt more like breathing',
  privacy: 'nothing has left this device. copying puts the presses, your answers, the day and the screen size on your clipboard. no name goes with them.',
  copy: 'copy results',
  copied: 'copied.',
  byHand: 'copying did not work here. select the text below and copy it.',
  text: 'results as text',
  clear: 'clear the results',
  cleared: 'cleared. nothing is kept on this device.',
}
