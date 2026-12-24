// The game in playing order. Each id sits in exactly one section (the tests check).
// An entry ending in ".*" takes every id under it, in the order they are written.
// script.mjs prints this as SCRIPT.md.

export const SCRIPT = [
  { title: 'the landing', note: 'one line, one button. no account.', ids: ['land.*'] },
  { title: 'the notice on the shed door', note: 'seat, three safety lines, sound. sound stays off until something is pressed.', ids: ['safe.*'] },
  { title: 'how to press: shared', note: 'the pads, and the two slip lines. one control is in use at a time; the groups below are alternatives.', ids: ['press.choose', 'press.start', 'press.pad.*', 'press.slip.*'] },
  { title: 'how to press: two pads and begin', note: 'begin is pressed as an out-breath ends. the rest that follows is part of the kite.', ids: ['press.begin.*'] },
  { title: 'how to press: two pads, no begin', note: 'an out-breath is the way in.', ids: ['press.flow.*'] },
  { title: 'how to press: one thumb on a track', ids: ['press.thumb.*'] },
  { title: 'how to press: a touch at each turn', ids: ['press.touches.*'] },
  { title: 'how to press: a tap at each turn', ids: ['press.taps.*'] },
  { title: 'how to press: hands free, phone on the belly', note: 'experimental.', ids: ['press.belly.*'] },
  { title: 'the first round', note: 'the shed yard, morning. nobody is there. only the control is explained.', ids: ['first.*'] },
  { title: 'on screen in every round', note: 'the frame, the six marks, and the cues. a cue is at most one short line; safety cues come first.', ids: ['play.*', 'mark.*', 'cue.*'] },
  { title: 'stop', note: 'on screen at every moment of every round.', ids: ['stop.*'] },
  { title: 'dizzy or short of air', note: 'on screen wherever stop is. shown with the three safety lines of the notice.', ids: ['dizzy.*'] },
  { title: 'the meeting', note: 'after the sixth kite the kite-maker arrives. the four beats are Norm\'s and stand as written.', ids: ['meet.*'] },
  { title: 'sizes', ids: ['size.*'] },
  { title: 'the kite list', ids: ['list.*'] },
  { title: 'a kite\'s card', note: 'the name, the skill in one line, the rule in numbers, the three sizes.', ids: ['card.*', 'row.*'] },
  { title: 'level 1: the shed yard', note: 'shapes at your own pace. the kite-maker speaks rarely while you fly. after every kite, the fact.', ids: ['l1.say', 'l1.fact'] },
  { title: 'the end of a round', note: 'the recap, the stamp, then twenty seconds.', ids: ['recap.*', 'earn.km', 'break.*'] },
  { title: 'the rest of the first session', note: 'even kite, slow kite, one round with a plan, one kite alone, then the closing scene.', ids: ['s1.*'] },
  { title: 'keep your kites?', note: 'offered once, at the end of the first session. then it lives in the profile.', ids: ['keep.*'] },
  { title: 'the reminder question', note: 'only after an account is made. nothing is preselected for the hour.', ids: ['remind.*'] },
  { title: 'home', note: 'the hill seen whole. the kite-maker\'s line changes with the day.', ids: ['home.*'] },
  { title: 'the day\'s limits', note: 'the cap line is Norm\'s, said once by the kite-maker when the sixth round closes.', ids: ['cap.*', 'blocked.*'] },
  { title: 'leaving and returning', note: 'nothing is said about a gap or a return.', ids: ['away.*'] },
  { title: 'level 1 closes', note: 'a fact, something for the kit, a look up the hill. then the offer.', ids: ['l1.close.*', 'offer.open', 'offer.go', 'offer.stay', 'offer.ready', 'offer.left'] },
  { title: 'the levels, seen whole', ids: ['level.*'] },
  { title: 'level 2: the fence line', note: 'noon. the bell-keeper. a plan to follow and a moving bead.', ids: ['l2.open.*', 'l2.begin', 'l2.say', 'fit.*', 'earn.bk', 'l2.close.*'] },
  { title: 'today\'s wind', note: 'the forecaster\'s board. opens with level 2\'s four knotted kites.', ids: ['wind.*'] },
  { title: 'the nine breaths: the weather hut', note: 'offered once by the forecaster, then started from the wind chart.', ids: ['offer.nine.*', 'nine.*'] },
  { title: 'the two lines', note: 'asked before and after each of the nine. words at the two ends only.', ids: ['rate.*'] },
  { title: 'the picks', ids: ['pick.*'] },
  { title: 'the wind chart', ids: ['chart.*'] },
  { title: 'a calm or lively flight', ids: ['flight.*'] },
  { title: 'level 3: the weather hut', note: 'overcast. the forecaster. the kite is hidden until it is called.', ids: ['l3.open.*', 'l3.begin', 'call.*', 'l3.say', 'earn.fc', 'l3.close.*'] },
  { title: 'by heart: the ridge', note: 'dusk. all three teachers have come up.', ids: ['heart.open.*', 'heart.begin', 'watch.*', 'heart.say', 'earn.heart', 'heart.last.*'] },
  { title: 'the ending', note: 'plays once, after the round that earns the last flight. each teacher puts something down. the mast has no caption.', ids: ['end.*'] },
  { title: 'the day after', ids: ['after.*'] },
  { title: 'levels 4 and 5: the relay hut', note: 'night. the radio operator. the stories and their questions are written in listen/.', ids: ['relay.*', 'earn.op'] },
  { title: 'profile', ids: ['profile.*', 'records.*', 'reminders.*', 'quicker.*'] },
  { title: 'settings', ids: ['set.*'] },
  { title: 'the three emails', note: 'confirm; the reminder (opt-in, with a changing first line); the twelve-week renewal.', ids: ['email.*'] },
  { title: 'everywhere', ids: ['app.*', 'save.*'] },
  { title: 'names', ids: ['name.*'] },
]

// -> [{ title, note, ids: [every id, in order] }]
export function expand(script, allIds) {
  return script.map((section) => ({
    ...section,
    ids: section.ids.flatMap((entry) =>
      entry.endsWith('.*') ? allIds.filter((id) => id.startsWith(entry.slice(0, -1))) : [entry]),
  }))
}
