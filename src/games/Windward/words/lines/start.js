// The landing, the safety notice, the first round, the meeting, sizes, the rest of
// the first session, "keep your kites?", sign-up and the reminder question.

import { ROW, SIZE, BREATH } from './names.js'
import { kites } from '../fmt.js'

export default [
  // --- everywhere
  ['app.title', 'title', 'ui', 'windward'],
  ['app.next', 'button', 'ui', 'next'],
  ['app.back', 'button', 'ui', 'back'],
  ['app.close', 'button', 'ui', 'close'],
  ['app.skip', 'button', 'ui', 'skip'],
  ['app.notNow', 'button', 'ui', 'not now'],
  ['app.home', 'button', 'ui', 'back to the hill'],
  ['app.wait', 'label', 'sign', 'one moment.'],
  ['app.broken', 'body', 'sign', 'this page did not load. your kites are still on this device.'],
  ['app.reload', 'button', 'ui', 'load the page'],

  // --- the landing: one line, one button
  ['land.lead', 'lead', 'sign', 'shape your breath into kites, and find out whether one settles you and whether any wakes you up.', { src: 'plan' }],
  ['land.go', 'button', 'ui', 'fly a kite', { src: 'plan' }],
  ['land.note', 'label', 'sign', 'about ten minutes. no account needed.'],
  ['land.signIn', 'button', 'ui', 'i have an account'],

  // --- the notice on the shed door
  ['safe.title', 'title', 'sign', 'before you fly'],
  ['safe.seat', 'body', 'sign', 'sit down for this one, somewhere steady.', { src: 'kw' }],
  ['safe.1', 'body', 'sign', 'if you feel dizzy, light-headed or tingly, stop and breathe normally.', { src: 'kw' }],
  ['safe.2', 'body', 'sign', 'these are common signs of breathing more air than your body needs.', { src: 'kw' }],
  ['safe.3', 'body', 'sign', 'if you feel short of air or uneasy, stop and breathe normally.', { src: 'kw' }],
  ['safe.exits', 'body', 'sign', 'two buttons stay on screen: stop, and dizzy or short of air.'],
  ['safe.sound', 'label', 'sign', 'paper, a breeze and bells. sound is your choice.'],
  ['safe.soundOn', 'button', 'ui', 'sound on'],
  ['safe.soundOff', 'button', 'ui', 'sound off'],
  ['safe.go', 'button', 'ui', "i'm sitting down"],

  // --- the first round: the yard, morning, nobody there
  ['first.title', 'title', 'sign', 'the shed yard'],
  ['first.1', 'body', 'sign', 'six kites, breathing as you like.'],
  ['first.2', 'body', 'sign', 'there is no shape to make. each breath draws one kite.'],
  ['first.go', 'button', 'ui', 'start'],
  ['first.dizzy', 'body', 'sign', 'the yard is still here. your own breath is enough for today.'],

  // --- the meeting: Norm's four beats, as he wrote them
  ['meet.1', 'caption', 'km', 'i was watching you fly.', { src: 'norm' }],
  ['meet.2', 'caption', 'km', (d) => `your breath took about ${d.seconds} seconds, and your ${BREATH[d.part]} was the longest part.`,
    { src: 'norm', eg: { seconds: 9, part: 'out' } }],
  ['meet.3', 'caption', 'km', 'you already have a feel for the wind. i can teach you to shape it.', { src: 'norm' }],
  ['meet.begin', 'button', 'ui', 'begin training', { src: 'norm' }],
  ['meet.4', 'caption', 'km', "i'll cut your kites to your breath.", { src: 'norm' }],
  ['meet.core', 'caption', 'km', 'kites with a knot open the fence line. the rest are extras.'],
  ['meet.toList', 'button', 'ui', 'to the kite list'],

  // --- sizes
  ['size.label', 'label', 'ui', 'kite size', { src: 'kw' }],
  ['size.cut', 'body', 'sign', (d) => `${SIZE[d.size]} size: an even kite lasts ${d.seconds} seconds.`, { eg: { size: 'medium', seconds: 9 } }],
  ['size.fallback', 'caption', 'km', "i'll start you on medium. i can recut any time."],
  ['size.same', 'caption', 'km', 'a smaller kite is the same kite.', { src: 'plan' }],
  ['size.option', 'button', 'ui', (d) => `${SIZE[d.size]} · ${d.seconds} s a breath`, { eg: { size: 'full', seconds: 11 } }],
  ['size.yours', 'chip', 'ui', 'cut for you'],
  ['size.smaller', 'button', 'ui', 'smaller kite', { src: 'kw' }],
  ['size.air', 'body', 'sign', 'short of air at any point? pick a smaller kite.', { src: 'kw' }],
  ['size.any', 'body', 'sign', 'every size earns the same. smaller costs nothing, at any moment.'],
  ['size.larger', 'body', 'sign', 'a larger size is picked here, between rounds, and only by you.'],
  ['size.changed', 'cue', 'sign', (d) => `${SIZE[d.size]} size now. that kite is left out.`, { eg: { size: 'small' } }],

  // --- the rest of the first session
  ['s1.next', 'label', 'sign', (d) => `next: ${ROW[d.row] ?? d.step}`, { eg: { row: 'slow' } }],
  ['s1.goOn', 'button', 'ui', 'go on'],
  ['s1.finish', 'button', 'ui', 'finish for today', { src: 'd8' }],
  ['s1.guided.1', 'caption', 'km', 'hear that? bells, down from the fence line.'],
  ['s1.guided.2', 'caption', 'km', 'the pencil outline is a plan. the bead walks its four sides.'],
  ['s1.guided.3', 'caption', 'km', 'lay your kite over it. this round earns nothing.'],
  ['s1.guided.title', 'title', 'sign', 'one round with a plan'],
  ['s1.guided.card', 'body', 'sign', 'six even kites with the bead. nothing is earned or counted here.'],
  ['s1.last.1', 'caption', 'km', "i've put the plan away. one more kite, any shape you like."],
  ['s1.last.title', 'title', 'sign', 'one kite on your own'],
  ['s1.close.1', 'caption', 'km', (d) => `${kites(d.kites)} went up from this yard today.`, { eg: { kites: 25 } }],
  ['s1.close.2', 'caption', 'km', "they're on the line now. paper keeps overnight."],
  ['s1.close.3', 'caption', 'km', 'that figure up at the fence rings the bells.'],
  ['s1.close.done', 'button', 'ui', 'done for today'],
  ['s1.close.home', 'button', 'ui', 'stay on the hill'],

  // --- "keep your kites?"
  ['keep.ask', 'title', 'sign', 'keep your kites?', { src: 'plan' }],
  ['keep.why', 'body', 'sign', 'an account keeps them, on this device and any other.'],
  ['keep.guest', 'body', 'sign', 'without one they live in this browser only. an iphone clears them after seven days without a visit.'],
  ['keep.yes', 'button', 'ui', 'keep them'],
  ['keep.no', 'button', 'ui', 'not now'],
  ['keep.later', 'label', 'sign', 'the offer stays in your profile.'],
  ['keep.email', 'label', 'ui', 'email'],
  ['keep.password', 'label', 'ui', 'password'],
  ['keep.passwordHint', 'label', 'sign', '8 characters or more'],
  ['keep.age', 'label', 'ui', 'i am 16 or older'],
  ['keep.terms', 'label', 'ui', 'i accept the terms'],
  ['keep.readTerms', 'button', 'ui', 'read the terms'],
  ['keep.make', 'button', 'ui', 'make my account'],
  ['keep.err.email', 'label', 'sign', 'that does not read as an email address.'],
  ['keep.err.password', 'label', 'sign', 'the password needs 8 characters or more.'],
  ['keep.err.boxes', 'label', 'sign', 'both boxes need a tick.'],
  ['keep.err.taken', 'label', 'sign', 'that email has an account already.'],
  ['keep.err.net', 'label', 'sign', 'that did not go through. your kites are still here.'],
  ['keep.sent', 'body', 'sign', (d) => `a link is on its way to ${d.email}. open it to confirm.`, { eg: { email: 'you@example.org' } }],
  ['keep.moved', 'body', 'sign', (d) => `${kites(d.kites)} from this device are in your account now.`, { eg: { kites: 31 } }],
  ['keep.signIn', 'button', 'ui', 'sign in'],
  ['keep.forgot', 'button', 'ui', 'send a new password link'],
  ['keep.signInFail', 'label', 'sign', 'that email and password do not match an account.'],

  // --- the reminder question, only after an account is made
  ['remind.ask', 'caption', 'km', 'would you like me to send you a reminder to practise?', { src: 'norm' }],
  ['remind.none', 'button', 'ui', 'no reminders', { src: 'norm' }],
  ['remind.weekly', 'button', 'ui', 'once a week', { src: 'norm' }],
  ['remind.alternate', 'button', 'ui', 'every other day', { src: 'norm' }],
  ['remind.daily', 'button', 'ui', 'every day', { src: 'norm' }],
  ['remind.change', 'label', 'sign', 'you can change this any time in your profile.', { src: 'd8' }],
  ['remind.when', 'caption', 'km', 'when would this fit your day?', { src: 'plan' }],
  ['remind.morning', 'button', 'ui', 'morning'],
  ['remind.midday', 'button', 'ui', 'midday'],
  ['remind.afternoon', 'button', 'ui', 'mid-afternoon'],
  ['remind.evening', 'button', 'ui', 'evening'],
  ['remind.hour', 'label', 'ui', 'or pick the hour'],
  ['remind.set', 'label', 'sign', (d) => `set: ${d.often}, around ${d.hour}.`, { eg: { often: 'once a week', hour: '3 pm' } }],
  ['remind.what', 'label', 'sign', 'one short email. it never counts days.'],
]
