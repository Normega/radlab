// Levels 4 and 5: the relay hut, night, the radio operator. Ids follow
// RULES_LISTEN.md section 9. Story text, questions and answers live in listen/.

import { BREATH } from './names.js'

export default [
  ['relay.window', 'body', 'sign', 'the relay hut. the window is lit and the door is open.'],

  // --- level 4 opens: three beats
  ['relay.meet.1', 'caption', 'op', 'your last kites went up in quiet. up here the set stays on.'],
  ['relay.meet.2', 'caption', 'op', 'a voice talks on every kite. nobody will ask you about it.'],
  ['relay.meet.3', 'caption', 'op', "that's somebody else's day coming through. let it pass.", { src: 'plan' }],
  ['relay.begin', 'button', 'ui', 'begin'],
  ['relay.card4', 'body', 'sign', 'six kites behind the sheet, as in level 3, while a voice talks. the plan is the only thing to follow.'],

  // --- the voice and the words
  ['relay.voice.choose', 'caption', 'op', "two voices on this set. pick the one you'd sooner listen to."],
  ['relay.voice.hear1', 'button', 'ui', 'hear voice one'],
  ['relay.voice.hear2', 'button', 'ui', 'hear voice two'],
  ['relay.voice.one', 'button', 'ui', 'voice one'],
  ['relay.voice.two', 'button', 'ui', 'voice two'],
  ['relay.voice.note', 'label', 'sign', 'the voice is changed in your profile, any time.'],
  ['relay.words.instead', 'button', 'ui', 'show the words instead'],
  ['relay.words.with', 'button', 'ui', 'show the words as well'],
  ['relay.words.off', 'button', 'ui', 'voice only'],
  ['relay.words.label', 'label', 'ui', 'the words'],
  ['relay.words.note', 'label', 'sign', 'with words or with a voice, it is the same level.'],
  ['relay.soundOff', 'label', 'sign', 'sound is off, so the words are shown.'],
  ['relay.noSound', 'cue', 'sign', 'the sound did not load. the words are shown.'],
  ['relay.lamp.aria', 'aria', 'ui', 'the lamp on the set is lit: a voice is talking.'],
  ['relay.stillTalking', 'cue', 'sign', 'the voice is finishing.'],

  // --- the dial
  ['relay.dial.label', 'label', 'ui', 'the dial'],
  ['relay.dial.fair', 'button', 'ui', 'fair weather'],
  ['relay.dial.all', 'button', 'ui', 'all weather'],
  ['relay.dial.fairNote', 'label', 'sign', 'fair weather: every voice is pleasant or plain.'],
  ['relay.dial.on.ask', 'title', 'sign', 'turn on all weather?'],
  ['relay.dial.on.1', 'body', 'sign', 'about one voice in three tells of an ordinary day going badly: a cancelled ticket, a burnt loaf, a rude shop assistant.'],
  ['relay.dial.on.2', 'body', 'sign', 'nobody is hurt in any of them.'],
  ['relay.dial.on.3', 'body', 'sign', 'it turns off with one press at any time, in the middle of a round too.'],
  ['relay.dial.on.yes', 'button', 'ui', 'turn it on'],
  ['relay.dial.on.no', 'button', 'ui', 'leave it as it is'],
  ['relay.dial.on.next', 'label', 'sign', 'on from your next round.'],
  ['relay.dial.off', 'button', 'ui', 'all weather off'],
  ['relay.dial.off.done', 'label', 'sign', 'off now. the voices left in this round are pleasant or plain.'],

  // --- where the voice fell: the operator's only subject
  ['relay.fell', 'caption', 'op', (d) => `the voice came in on your ${BREATH[d.start]} and ran out in your ${BREATH[d.end]}.`,
    { eg: { start: 'rest', end: 'out' }, pair: { start: 'in', end: 'out' } }],
  ['relay.fell.turn', 'caption', 'op', 'it was still talking when you turned at the top.'],
  ['relay.fell.both', 'caption', 'op', 'it talked straight through both your turns.'],
  ['relay.fell.cut', 'caption', 'op', 'you were done before it was. i faded it.'],
  ['relay.say', 'caption', 'op', [
    'the radio stays on up here. you get used to it.',
    "i don't answer them. i keep the line open.",
    'none of it is for us. i just keep the set on.',
    'night is the busy hour. everyone calls home.',
    'they all come in early, before your in-breath is done.',
    "nobody on that line knows you're here. suits everyone.",
  ]],

  // --- level 4 closes
  ['relay.level4.close.1', 'caption', 'op', '{n} voices so far. each one came in before your in-breath was done.', { eg: { n: 42 } }],
  ['relay.level4.close.2', 'caption', 'op', "here's a pad of message slips. blank, for the moment."],
  ['relay.level4.close.3', 'caption', 'op', 'same hut, same chair. next you take the message down.'],

  // --- level 5 opens
  ['relay.level5.meet.1', 'caption', 'op', '{n} voices have gone by you. now one of them is for you.', { eg: { n: 42 } }],
  ['relay.level5.meet.2', 'caption', 'op', 'one story. a piece of it comes in on each kite.'],
  ['relay.level5.meet.3', 'caption', 'op', 'one question after the sixth. two jobs. the breath is in your hands.'],
  ['relay.card5', 'body', 'sign', 'six kites behind the sheet, and a story to follow. the stamp waits for your answer.'],
  ['relay.programme.serial', 'button', 'ui', 'the story'],
  ['relay.programme.frames', 'button', 'ui', 'six scenes'],
  ['relay.programme.serialNote', 'label', 'sign', 'the story: one question after the sixth kite.'],
  ['relay.programme.framesNote', 'label', 'sign', 'six scenes: one question on each, after the round.'],
  ['relay.episode', 'label', 'sign', 'tonight: {title}', { eg: { title: 'the piano' } }],

  // --- the stamp held, the asking, the answer
  ['relay.held', 'chip', 'sign', 'held for the answer'],
  ['relay.held.aria', 'aria', 'ui', 'kite {n}: it fit, and its mark waits for the answer', { eg: { n: 5 } }],
  ['relay.ask.story', 'title', 'sign', 'about the story'],
  ['relay.ask.scene', 'title', 'sign', 'about the voices · {n} of {of}', { eg: { n: 2, of: 6 } }],
  ['relay.ask.notCaught', 'button', 'ui', "i didn't catch it"],
  ['relay.ask.said', 'label', 'sign', 'what was said:'],
  ['relay.ask.easy', 'cue', 'sign', 'no hurry. breathe normally.'],
  ['relay.lost', 'label', 'sign', 'what was being said when the kite stopped:'],
  ['relay.waiting', 'body', 'sign', 'a question is waiting from an earlier round. answering it uses nothing.'],
  ['relay.waiting.go', 'button', 'ui', 'answer it now'],
  ['relay.answers', 'body', 'sign', '{k} of {n} answers matched what was said.', { eg: { k: 5, n: 6 }, pair: { k: 2, n: 6 } }],
  ['relay.logLine', 'label', 'sign', 'in the log: {line}', { eg: { line: 'a piano came aboard with no owner.' } }],

  // --- the log book
  ['relay.log.title', 'title', 'sign', 'the log book'],
  ['relay.log.note', 'body', 'sign', 'every episode you have heard to its end. reading and playing here use nothing and count for nothing.'],
  ['relay.log.empty', 'body', 'sign', 'nothing is logged yet. the first episode is heard in level 5.'],
  ['relay.log.read', 'button', 'ui', 'read it'],
  ['relay.log.play', 'button', 'ui', 'play it'],
  ['relay.log.stop', 'button', 'ui', 'stop playing'],
  ['relay.log.open', 'button', 'ui', 'the log book'],

  // --- level 5's core is earned: one short scene, once. it closes nothing.
  ['relay.done.1', 'caption', 'op', '{n} episodes are in the log. you took each one down mid-breath.', { eg: { n: 6 } }],
  ['relay.done.2', 'caption', 'op', "the log book's yours. i've a spare under the desk."],
  ['relay.done.3', 'caption', 'op', "i'll keep the line open. somebody always calls."],
]
