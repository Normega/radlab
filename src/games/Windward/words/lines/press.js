// How to press. One group per control, keyed by the ids in controls/index.js, each
// with the same slots, so a screen asks for say(`press.${control}.${slot}`) and never
// knows how the control works.
//
// Slots every group has: name, how.1 ... how.n (howSteps(control) gives n), hint.wait,
// hint.rest, hint.in, hint.pause, hint.out (the small line under the kite: what to do
// now), bead (how the bead starts), watch.done (after the watch, by heart), let (the
// kite was let go), keys. padWords(control, say) gives a control's Pads the names it
// reads from its `words` prop.
//
// Begin is pressed as an out-breath ends, and the short rest that follows belongs to
// the kite. The button says so itself, and so does step one.

const begin = [
  ['name', 'label', 'ui', 'two pads and begin'],
  ['how.1', 'body', 'sign', 'breathe normally. just as an out-breath ends, press begin.'],
  ['how.2', 'body', 'sign', 'your breath is out now. the short rest before you breathe in is part of the kite.'],
  ['how.3', 'body', 'sign', 'hold “breathe in” while you breathe in. let go at the top.'],
  ['how.4', 'body', 'sign', 'pause until you want to breathe out.'],
  ['how.5', 'body', 'sign', 'hold “breathe out” while you breathe out. let go as the out-breath ends. that is one kite.'],
  ['begin', 'button', 'ui', 'breath out · begin'],
  ['begin.when', 'label', 'ui', 'press as an out-breath ends'],
  ['over', 'button', 'ui', 'begin over'],
  ['over.when', 'label', 'ui', 'if your breath was not out yet'],
  ['hint.wait', 'cue', 'sign', 'breathe normally. begin as an out-breath ends.'],
  ['card', 'body', 'sign', 'press start. then press begin as an out-breath ends.'],
  ['tip.hold', 'cue', 'sign', 'keep your finger down while you breathe out.'],
  ['tip.outFirst', 'cue', 'sign', 'begin first, as an out-breath ends.'],
  ['hint.rest', 'cue', 'sign', 'breath out. hold “breathe in” as you breathe in.'],
  ['hint.in', 'cue', 'sign', 'let go at the top.'],
  ['hint.pause', 'cue', 'sign', 'hold “breathe out” as you breathe out.'],
  ['hint.out', 'cue', 'sign', 'let go as your out-breath ends.'],
  ['bead', 'body', 'sign', 'the bead sets off when you press begin, and does not wait.'],
  ['watch.done', 'cue', 'sign', 'now without the bead. begin as an out-breath ends.'],
  ['first', 'cue', 'sign', 'begin first, as an out-breath ends.'],
  ['let', 'cue', 'sign', 'breathe as you like. begin when an out-breath ends.'],
  ['keys', 'body', 'sign', 'keys: enter to begin, up arrow in, down arrow out, esc to stop.'],
]

const flow = [
  ['name', 'label', 'ui', 'two pads'],
  ['how.1', 'body', 'sign', 'breathe normally. there is no begin button: an out-breath is the way in.'],
  ['how.2', 'body', 'sign', 'hold “breathe out” through one out-breath. where it ends, let go. the first kite starts there.'],
  ['how.3', 'body', 'sign', 'the short rest before you breathe in is part of the kite.'],
  ['how.4', 'body', 'sign', 'hold “breathe in” while you breathe in. let go at the top, and pause.'],
  ['how.5', 'body', 'sign', 'hold “breathe out” while you breathe out. letting go ends this kite and starts the next.'],
  ['join', 'label', 'ui', 'hold through one out-breath'],
  ['card', 'body', 'sign', 'press start, then hold “breathe out” through one out-breath.'],
  ['hint.wait', 'cue', 'sign', 'hold “breathe out” through one out-breath.'],
  ['tip.hold', 'cue', 'sign', 'keep your finger down while you breathe out.'],
  ['tip.outFirst', 'cue', 'sign', 'an out-breath is the way in: hold “breathe out”.'],
  ['hint.runIn', 'cue', 'sign', 'let go as it ends. the kite starts there.'],
  ['hint.rest', 'cue', 'sign', 'breath out. hold “breathe in” as you breathe in.'],
  ['hint.in', 'cue', 'sign', 'let go at the top.'],
  ['hint.pause', 'cue', 'sign', 'hold “breathe out” as you breathe out.'],
  ['hint.out', 'cue', 'sign', 'let go as your out-breath ends.'],
  ['bead', 'body', 'sign', 'the bead sets off where your out-breath ends, and does not wait.'],
  ['watch.done', 'cue', 'sign', 'now without the bead. an out-breath starts it.'],
  ['let', 'cue', 'sign', 'breathe as you like. an out-breath starts it.'],
  ['away', 'cue', 'sign', 'that kite was put away. it used nothing.'],
  ['keys', 'body', 'sign', 'keys: up arrow in, down arrow out, esc to stop.'],
]

const thumb = [
  ['name', 'label', 'ui', 'one thumb on a track'],
  ['how.1', 'body', 'sign', 'one thumb on the track. only movement counts, so your thumb can start anywhere.'],
  ['how.2', 'body', 'sign', 'slide down through one out-breath. where it ends, the first kite starts.'],
  ['how.3', 'body', 'sign', 'keep still for the short rest: it is part of the kite. then slide up as you breathe in.'],
  ['how.4', 'body', 'sign', 'keep still for the pause. a lifted thumb is the same as a still one.'],
  ['how.5', 'body', 'sign', 'slide down as you breathe out. where it ends, this kite is made and the next starts.'],
  ['up', 'pad', 'ui', 'up: in'],
  ['down', 'pad', 'ui', 'down: out'],
  ['track.aria', 'aria', 'ui', 'track. slide up as you breathe in, down as you breathe out. with keys: up arrow, down arrow.'],
  ['hint.wait', 'cue', 'sign', 'slide down through one out-breath.'],
  ['card', 'body', 'sign', 'press start, then slide down through one out-breath.'],
  ['tip.hold', 'cue', 'sign', 'keep your thumb down, and slide as you breathe.'],
  ['tip.outFirst', 'cue', 'sign', 'slide down through an out-breath first.'],
  ['hint.rest', 'cue', 'sign', 'breath out. slide up as you breathe in.'],
  ['hint.in', 'cue', 'sign', 'stop where the breath stops.'],
  ['hint.pause', 'cue', 'sign', 'slide down as you breathe out.'],
  ['hint.out', 'cue', 'sign', 'stop as your out-breath ends.'],
  ['bead', 'body', 'sign', 'the bead sets off where your out-breath ends, and does not wait.'],
  ['watch.done', 'cue', 'sign', 'now without the bead. a slide down starts it.'],
  ['let', 'cue', 'sign', 'breathe as you like. a slide down starts it.'],
  ['away', 'cue', 'sign', 'that kite was put away. it used nothing.'],
  ['keys', 'body', 'sign', 'keys: hold up arrow to rise, down arrow to sink, esc to stop.'],
]

const touches = [
  ['name', 'label', 'ui', 'touch at each turn'],
  ['how.1', 'body', 'sign', 'two pads: the top of your breath and the bottom. a finger rests on one while your breath is still.'],
  ['how.2', 'body', 'sign', 'just as an out-breath ends, touch “bottom”. the kite starts there, with the rest.'],
  ['how.3', 'body', 'sign', 'lift as you start to breathe in. at the top, touch “top” and stay for the pause.'],
  ['how.4', 'body', 'sign', 'lift as you start to breathe out.'],
  ['how.5', 'body', 'sign', 'touch “bottom” as the out-breath ends. that kite is made and the next starts.'],
  ['top', 'pad', 'ui', 'top'],
  ['bottom', 'pad', 'ui', 'bottom'],
  ['top.aria', 'aria', 'ui', 'top of your breath: touch while you pause'],
  ['bottom.aria', 'aria', 'ui', 'bottom of your breath: touch while you rest'],
  ['join', 'label', 'ui', 'touch as an out-breath ends'],
  ['hint.wait', 'cue', 'sign', 'touch “bottom” as an out-breath ends.'],
  ['card', 'body', 'sign', 'press start, then touch “bottom” as an out-breath ends.'],
  ['tip.hold', 'cue', 'sign', 'lift between turns. one touch at each end.'],
  ['tip.outFirst', 'cue', 'sign', 'touch “bottom” first, as an out-breath ends.'],
  ['hint.rest', 'cue', 'sign', 'breath out. lift as you breathe in.'],
  ['hint.in', 'cue', 'sign', 'touch “top” when you reach it.'],
  ['hint.pause', 'cue', 'sign', 'pause. lift as you breathe out.'],
  ['hint.out', 'cue', 'sign', 'touch “bottom” as your out-breath ends.'],
  ['bead', 'body', 'sign', 'the bead sets off at your first touch of “bottom”, and does not wait.'],
  ['watch.done', 'cue', 'sign', 'now without the bead. touch “bottom” to start.'],
  ['let', 'cue', 'sign', 'breathe as you like. “bottom” is the way in.'],
  ['away', 'cue', 'sign', 'a turn went untouched. that kite is left out.'],
  ['keys', 'body', 'sign', 'keys: hold down arrow for the bottom, up arrow for the top, esc to stop.'],
]

const taps = [
  ['name', 'label', 'ui', 'a tap at each turn'],
  ['how.1', 'body', 'sign', 'one tap each time your breath stops or starts. nothing is held.'],
  ['how.2', 'body', 'sign', 'just as an out-breath ends, tap. the kite starts there, with the rest.'],
  ['how.3', 'body', 'sign', 'tap as you start to breathe in. tap when you reach the top.'],
  ['how.4', 'body', 'sign', 'tap as you start to breathe out.'],
  ['how.5', 'body', 'sign', 'tap as the out-breath ends. that kite is made and the next starts.'],
  ['tap', 'pad', 'ui', 'tap'],
  ['hint.wait', 'cue', 'sign', 'tap as an out-breath ends.'],
  ['card', 'body', 'sign', 'press start, then tap as an out-breath ends.'],
  ['tip.hold', 'cue', 'sign', 'one tap as each part of the breath begins.'],
  ['tip.outFirst', 'cue', 'sign', 'tap first as an out-breath ends.'],
  ['hint.rest', 'cue', 'sign', 'breath out. tap as you start to breathe in.'],
  ['hint.in', 'cue', 'sign', 'tap at the top.'],
  ['hint.pause', 'cue', 'sign', 'tap as you start to breathe out.'],
  ['hint.out', 'cue', 'sign', 'tap as your out-breath ends.'],
  ['bead', 'body', 'sign', 'the bead sets off at your first tap, and does not wait.'],
  ['watch.done', 'cue', 'sign', 'now without the bead. tap as an out-breath ends.'],
  ['let', 'cue', 'sign', 'breathe as you like. tap as an out-breath ends.'],
  ['place', 'body', 'sign', 'taps all look alike. if you lose your place, stop tapping for a few breaths.'],
  ['keys', 'body', 'sign', 'keys: space for each tap, esc to stop.'],
]

const belly = [
  ['name', 'label', 'ui', 'phone on the belly'],
  ['card', 'body', 'sign', 'press start, then lie back with the phone flat on your belly.'],
  ['tip.hold', 'cue', 'sign', 'lie still, phone flat, and breathe normally.'],
  ['tip.outFirst', 'cue', 'sign', 'nothing is amiss. it joins on your next out-breath.'],
  ['how.1', 'body', 'sign', 'hands free, and an experiment. lie back and lay the phone flat on your belly.'],
  ['how.2', 'body', 'sign', 'first it learns your breath: hold a finger on the glass through three in-breaths.'],
  ['how.3', 'body', 'sign', 'then hands off. the rise and fall of your belly draws the kites.'],
  ['how.4', 'body', 'sign', 'it is slow to see a turn, and a pause under a second can go unseen.'],
  ['how.5', 'body', 'sign', 'stop, and dizzy or short of air, stay on the glass. pick the phone up to press them.'],
  ['sensor.ask', 'button', 'ui', 'use the motion sensor'],
  ['sensor.what', 'label', 'sign', 'the phone reads how it tilts. nothing it reads is kept.'],
  ['sensor.none', 'body', 'sign', 'this device has no motion sensor the page can use. another way to press is needed.'],
  ['sensor.refused', 'body', 'sign', 'the motion sensor was not allowed. allow it in the browser settings and reload, or pick another way.'],
  ['sensor.wait', 'label', 'sign', 'looking for the sensor'],
  ['teach', 'pad', 'ui', 'hold: in'],
  ['teach.aria', 'aria', 'ui', 'hold while you breathe in'],
  ['teach.what', 'label', 'sign', 'lie back, phone on your belly. {n} of {of} in-breaths', { eg: { n: 2, of: 3 } }],
  ['teach.still', 'body', 'sign', 'the phone hardly moved. lay it lower on your belly, flat, and breathe normally.'],
  ['teach.mixed', 'body', 'sign', 'those breaths did not look alike. lie still, breathe normally, and hold only as you breathe in.'],
  ['teach.few', 'body', 'sign', 'it needs three in-breaths, each held to the top.'],
  ['teach.over', 'button', 'ui', 'teach it over'],
  ['ready', 'cue', 'sign', 'hands off. it follows your breath now.'],
  ['hint.wait', 'cue', 'sign', 'breathe normally. one out-breath is the way in.'],
  ['hint.rest', 'cue', 'sign', 'resting.'],
  ['hint.in', 'cue', 'sign', 'breathing in.'],
  ['hint.pause', 'cue', 'sign', 'pause.'],
  ['hint.out', 'cue', 'sign', 'breathing out.'],
  ['bead', 'body', 'sign', 'the bead sets off where an out-breath ends, and does not wait.'],
  ['watch.done', 'cue', 'sign', 'now without the bead. hands off.'],
  ['let', 'cue', 'sign', 'breathe as you like. an out-breath starts it.'],
  ['moved', 'cue', 'sign', 'the phone shifted. that kite is left out.'],
  ['keys', 'body', 'sign', 'keys: esc to stop.'],
]

const shared = [
  ['press.pad.in', 'pad', 'ui', 'breathe in', { src: 'kw' }],
  ['press.pad.out', 'pad', 'ui', 'breathe out', { src: 'kw' }],
  ['press.slip.in', 'cue', 'sign', 'hold for the whole in-breath, then let go.', { src: 'kw' }],
  ['press.slip.out', 'cue', 'sign', 'hold for the whole out-breath, then let go.', { src: 'kw' }],
  ['press.start', 'button', 'ui', 'start'],
  ['press.choose', 'title', 'sign', 'how would you like to press?'],
]

const GROUP = { begin, flow, thumb, touches, taps, belly }
export const CONTROL_IDS = Object.keys(GROUP)
export const howSteps = (control) => (GROUP[control] ?? []).filter(([slot]) => slot.startsWith('how.')).length

// The names a control's Pads read from their `words` prop (controls/words.js).
export function padWords(control, say) {
  const p = (slot, data) => say(`press.${control}.${slot}`, data)
  const both = { in: say('press.pad.in'), out: say('press.pad.out') }
  if (control === 'begin') return { ...both, begin: p('begin'), beginWhen: p('begin.when'), over: p('over'), overWhen: p('over.when') }
  if (control === 'flow') return { ...both, join: p('join') }
  if (control === 'thumb') return { up: p('up'), down: p('down'), track: p('track.aria') }
  if (control === 'touches') return { top: p('top.aria'), bottom: p('bottom.aria'), joinTouch: p('join') }
  if (control === 'belly') {
    return {
      sensorAsk: p('sensor.ask'), sensorWhat: p('sensor.what'), sensorNone: p('sensor.none'), sensorRefused: p('sensor.refused'),
      sensorWait: p('sensor.wait'), teach: p('teach.aria'), teachWhat: (n, of) => p('teach.what', { n, of }),
      teachWhy: { still: p('teach.still'), mixed: p('teach.mixed'), few: p('teach.few') }, ready: p('ready'), teachAgain: p('teach.over'),
    }
  }
  return {}
}

export default [
  ...shared,
  ...Object.entries(GROUP).flatMap(([control, lines]) => lines.map(([slot, ...rest]) => [`press.${control}.${slot}`, ...rest])),
]
