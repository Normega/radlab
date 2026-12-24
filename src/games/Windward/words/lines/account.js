// The profile, the settings, and the three emails.

import { SIZE, RANK } from './names.js'
import { rounds } from '../fmt.js'

export default [
  // --- profile
  ['profile.title', 'title', 'sign', 'profile'],
  ['profile.guest', 'body', 'sign', 'you are flying as a guest. your kites live in this browser only.'],
  ['profile.guestWarn', 'body', 'sign', 'a browser can clear them. an iphone does after seven days without a visit.'],
  ['profile.keep', 'button', 'ui', 'keep my kites'],
  ['profile.account', 'label', 'sign', 'signed in as {email}', { eg: { email: 'you@example.org' } }],
  ['profile.signOut', 'button', 'ui', 'sign out'],
  ['profile.achievements', 'title', 'sign', 'every kite'],
  ['profile.col.kite', 'label', 'ui', 'kite'],
  ['profile.col.rounds', 'label', 'ui', 'rounds'],
  ['profile.col.rank', 'label', 'ui', 'rank'],
  ['profile.row', 'label', 'sign', (d) => rounds(d.count), { eg: { count: 0 } }],
  ['profile.explore', 'label', 'sign', (d) => `your own kite · ${rounds(d.count)}${d.rank ? ` · exploration ${RANK[d.rank]}` : ''}`, { eg: { count: 12, rank: 'adept' } }],
  ['profile.hill', 'label', 'sign', (d) => `the whole hill · ${rounds(d.count)}${d.rank ? ` · ${RANK[d.rank]}` : ''}`, { eg: { count: 40, rank: 'expert' } }],
  ['profile.ranks', 'body', 'sign', 'each successful round adds one. ranks: novice 1, apprentice 3, adept 10, expert 25, veteran 50, master 100, grandmaster 1,000.', { src: 'd8' }],
  ['profile.nineRow', 'label', 'sign', 'the nine breaths take no rounds and no ranks.'],
  ['profile.size', 'body', 'sign', (d) => `your kites are cut ${SIZE[d.size]}. the size is changed on any kite's card.`, { eg: { size: 'medium' } }],
  ['profile.quicker.off', 'body', 'sign', 'quicker breaths are switched off, since a dizzy press on {date}.', { eg: { date: '3 march' } }],
  ['profile.quicker.on', 'button', 'ui', 'switch quicker breaths on'],
  ['profile.quicker.wait', 'label', 'sign', 'the switch opens tomorrow.'],
  ['profile.quicker.limits', 'label', 'sign', 'two quicker rounds a day at most, never one after another.'],
  ['profile.reminders', 'title', 'sign', 'reminders'],
  ['profile.reminders.guest', 'label', 'sign', 'reminders go by email, so they need an account.'],
  ['profile.records', 'title', 'sign', 'your records'],
  ['profile.export', 'button', 'ui', 'copy my records'],
  ['profile.exported', 'label', 'sign', 'copied. every kite, mark and call is in it.'],
  ['profile.delete', 'button', 'ui', 'delete everything'],
  ['profile.delete.ask', 'title', 'sign', 'delete every kite and mark?'],
  ['profile.delete.what', 'body', 'sign', 'this removes your kites, marks, calls and account. it cannot be undone.'],
  ['profile.delete.yes', 'button', 'ui', 'delete everything'],
  ['profile.delete.no', 'button', 'ui', 'leave them be'],
  ['profile.deleted', 'body', 'sign', 'deleted. nothing of yours is kept.'],
  ['profile.research', 'label', 'ui', 'let the lab use my game records in research'],
  ['profile.research.note', 'body', 'sign', 'off unless you tick it. the game is the same either way.', { hold: 'ethics' }],

  // --- settings
  ['set.title', 'title', 'sign', 'settings'],
  ['set.sound', 'label', 'ui', 'sound'],
  ['set.bells.on', 'button', 'ui', 'bells on', { src: 'kw' }],
  ['set.bells.off', 'button', 'ui', 'bells off', { src: 'kw' }],
  ['set.bells.note', 'label', 'sign', 'the bells ring the plan, never your kite.'],
  ['set.breeze', 'label', 'ui', 'the breeze'],
  ['set.motion', 'label', 'ui', 'less motion', { src: 'kw' }],
  ['set.control', 'label', 'ui', 'how you press'],
  ['set.control.note', 'label', 'sign', 'changed between rounds. every way earns the same.'],
  ['set.on', 'button', 'ui', 'on'],
  ['set.off', 'button', 'ui', 'off'],

  // --- email 1: confirm your address (sent once)
  ['email.confirm.subject', 'subject', 'sign', 'confirm your email for windward'],
  ['email.confirm.1', 'mail', 'sign', 'someone made a windward account with this address.'],
  ['email.confirm.2', 'mail', 'sign', 'if that was you, the button below confirms it. your kites are then kept in your account.'],
  ['email.confirm.button', 'button', 'ui', 'confirm my email'],
  ['email.confirm.3', 'mail', 'sign', 'if it was not you, do nothing. nothing more will be sent.'],

  // --- email 2: the reminder (opt-in; sent at the chosen hour whether or not you flew)
  ['email.remind.subject', 'subject', 'km', 'your kites are ready when you are.', { src: 'norm' }],
  ['email.remind.1', 'mail', 'km', [
    "the shed door is open and there's paper on the bench.",
    "i've strung six frames today. they'll keep.",
    'the wind is from the gate side. the bench is clear.',
    "there's a new roll of paper in. i've cut a few sheets.",
    "i'm in the yard most of the day, mending spools.",
    'the spars are sanded and stacked by the door.',
  ]],
  ['email.remind.2', 'mail', 'km', 'your kites are ready when you are.', { src: 'norm' }],
  ['email.remind.sign', 'mail', 'km', 'the kite-maker'],
  ['email.remind.button', 'button', 'ui', 'open windward'],
  ['email.remind.stop', 'button', 'ui', 'stop these reminders', { src: 'd8' }],
  ['email.remind.change', 'button', 'ui', 'change how often'],
  ['email.stop.title', 'title', 'sign', 'stop the reminders?'],
  ['email.stop.yes', 'button', 'ui', 'stop them'],
  ['email.stop.done', 'body', 'sign', 'stopped. no more reminders will be sent. your kites are untouched.'],

  // --- email 3: every 12 weeks, in place of a reminder
  ['email.renew.subject', 'subject', 'km', 'your windward reminders stop here'],
  ['email.renew.1', 'mail', 'km', "these reminders stop here unless you'd like them to go on.", { src: 'plan' }],
  ['email.renew.2', 'mail', 'sign', 'that is twelve weeks of them. to stop, do nothing at all.'],
  ['email.renew.button', 'button', 'ui', 'go on with the reminders'],
  ['email.renew.done', 'body', 'sign', 'set. reminders go on for another twelve weeks.'],
  ['email.foot', 'mail', 'sign', 'sent because you asked for reminders in your windward profile.'],
]
