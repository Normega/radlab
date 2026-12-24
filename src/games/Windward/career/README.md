# career: the rules between rounds

Pure. Facts go in, a state comes out, and every screen reads the state. Import from `career/index.js` only.
`now` and `tz` are passed in. Rules are `RULES_OPEN_PLAY.md` (R) and `RULES_LISTEN.md` (L).

```js
const state = derive(store.facts(), { now: store.now(), tz, unread: store.unread(), guarded: !store.status().unguarded })
const stamp = createStamp({ now: store.now, tz: () => tz, newId, latest: () => store.facts().at(-1)?.at ?? 0 })
store.add(fact.fly(stamp()))                                        // the button was pressed
const step = nextStep(state)                                        // what happens now
if (step.type === 'round' && !mayBegin(state, step)) {
  const id = newId()
  const round = createRound({ spec: step.spec, size: step.size, control, load: loadFor(state) })
  // round.begun turns true (the first way in) -> fact.begun(stamp(), { round: id, step, control })
  // round.time(t).outside has grown           -> fact.time(stamp(), { round: id, ms: growth })
  // a kite closed (view.used went up)         -> fact.kite(stamp(), { round: id, slot, kite: round.kites[slot] })
  // called, answered, rated, resized          -> fact.call / fact.answer / fact.rating / fact.size, at once
  // round.over                                -> fact.ended(stamp(), { round: id, how: view.endedBy, kites: round.kites })
}
```
Then derive again and ask `nextStep` again.

**`guarded`** is false while this device could not keep even a dizzy press through a reload. No round with a plan or a rule
begins then; own rounds do, the first one included. It is not a fact, so derive again when `store.status()` changes and it is
gone. Anything but `true` counts as false, except leaving it out.

**When the page starts:** if `state.clock` is not null, add `fact.clock(stamp(), state.clock)`. Then
`factsFromAir(stamp, store.air(), state).forEach(store.add)` and clear the note. The note is what a page keeps outside the
facts while someone breathes: `{ round, slot, size, at, kind: 'kite' | 'run', run }`.

## Steps

`nextStep(state)` returns one of these. `answersTo(step, choice, more)` returns the facts (without stamps) that a button
on it means: `answersTo(step, 'stay').forEach((f) => store.add({ ...stamp(), ...f }))`.

| `type` | What it is | Also has | Choices |
|---|---|---|---|
| `welcome` | F1: the first line and the safety card | | `go` |
| `round` | a round to fly (below) | | `skip`, when `step.skip` |
| `resume` | a round cut off under 30 minutes ago | `round`, `step`, and `kites`, `outsideMs` for `createRound` | end it: `fact.ended(…, { how: 'stop' })` |
| `meeting` | F3 | `size`, `c0`, `said` (`{ whole, longest, alike }` or null: leave out beat 2) | `begin` |
| `lastKite` | F7: one kite, not a round, no `begun` fact | `spec` | `done` (`{ kite: round.kites[0] }`), `skip` |
| `closing` | F8 | `account`: offer one | `done` |
| `offer` | a level's core rows are earned | `level` (to open), `from` | `open`, `stay` |
| `nineOffer` | the nine breaths, offered once | | `nine` (`{ list: 0 to 8, random }`), `level3` |
| `picks` | all nine flown or set aside; draw it from `chartView` | `pass` | `done` (`{ calm, lively }`: cell ids or null) |
| `question` | a listening round whose stamp still waits; `questionsFor(step.passages, step)` | `round`, `passages`, `seed`, `heard`, `asked` | `fact.answer` |
| `ending`, `relayed` | the two closing scenes, once each | | `done` |
| `cap` | the six are used: Norm's line | | `done` |
| `free` | nothing with a plan is left for now | `why`: `six`, `minutes`, `dizzy`, `unguarded`, `ended` or `done`; `step`, an own round, **or null** with `restUntil` | |

**A round step:** `{ type: 'round', key, level, row, spec, size, uses, rate, ... }`.
- `key`: `1.even`, `2.changing`, `heart.lastFlight`, `day.wind`, `day.heartDay`, `guided`, `nine.longTail.quicker`,
  `flight.calm`. `uses`: `six`, `flight` or null.
- `rate`: `{ before: ['calm', 'energy'], after: [...], optional }`. Ask, and store `fact.rating` under the round's id.
- `skip`: show the skip button. `script`: F2, F4, F5 or F6. `nine`: `{ pass, half, opener, place }`.
- `choose`: plans to pick from (the last flight). Then `roundFor(state, key, { row })`.
- `why` (own rounds): the last one did not earn "your own kite": `fast` (under 3 s a breath) or `few` (under four finished).
- `said` (cells, flights): `{ name, whole, own, little }`. "a little quicker than your own" is true only when `little`; `name` is
  `middle` when the pace is not the player's own.
- `tired`: three rounds on this row without earning it; `from` names the row that was passed over.
- `programmes`: level 5's choice, when there is one. Then `roundFor(state, key, { programme })`.

Others: `roundFor(state, key, opts)` gives a step for any row on the list. `roundSpec(state, key)` is its spec.
`flightFor(state, 'calm' | 'lively', { rounds })` also has `choices` ([1] or [1, 2]) and `swap` (why a quicker pick flies
at your pace). `finishStep(state)` is what "finish for today" does. `loadFor(state)` goes to `createRound`.
`breakLeft(state, now)` is ms until begin may be pressed, `restLeft(state, now)` ms until anything may after a dizzy press.
`nextDay(state)` is `{ at, hour }`, when the next day opens.

`mayBegin(state, step or spec)` is null or a reason, the writer's `blocked.*` ids: `resting` (own rounds too), `level`, `row`, `dizzy`, `unguarded`, `minutes`,
`ended`, `six`, `flights`, `twoRounds`, `quickerOff`, `quickerTwo`, `quickerGap`, `dailyClosed`, `dailyBegun`, `half`,
`guided`. The break is not a reason: use `breakLeft`.

## Views

| Call | Gives |
|---|---|
| `homeView(state)` | `open`, `buttons` (`{ id: 'fly', next }`, `{ id: 'calm' \| 'lively', cell, flies, said, swap, blocked, choices }`), `sixLeft`, `closed`, `resting` (ms), `board` (`{ open, begun, kind, plans, blocked, count, rank }`), `chart`, `hill`, `mast`, `relay`, `strip` |
| `levelsView(state)` | each level: `id`, `place`, `who`, `state` (complete, open, locked), `left` |
| `listView(state, level)` | `rows`: `{ key, row, core, state: locked \| open \| earned, needs, count, shown, earnedAt, size, rank, nextRank, next }`, `left` (core rows to earn), `opens` (what "i'm ready" opens, or null) |
| `chartView(state)` | `cells` (3 × 3, with every rated pair), `own`, `pass`, `may` (`start`, `again`, `goOn` or null), `picks` |
| `profileView(state)` | every row with its count, exploration, strip, size, quicker switch, settings |
| `recapView(state, roundId)` | the round as judged, `stamp`, `first`, `count`, `newRank`, `calls`, what it added; `own` for an own round: `{ finished, median, why }`; `typical` and `rule`, the middle kite beside the rule's numbers; `answers` for a listening round |
| `kitesToday(state)` | every whole kite flown today, F7's single one included: `[{ key, round, slot, size, parts }]` |
| `logBook(state)` | level 5's episodes heard |

`state` itself has `career` (R76), `script`, `day` (R78), `rows`, `rounds`, `nine`, `picks`, `daily`, `hut`, `hill`, `explore`.

## Facts

`{ id, at, tz, type, ... }`, by type. `round` is the round's own id, made when its card's "fly" is pressed.

`begun { round, key, spec, size, control, rules, script?, nine?, which? }` · `kite { round, slot, kite, voice? }` ·
`call { round, slot, value }` · `answer { round, slot | 'round', question, choice, right }` ·
`rating { round, line, when, value | null }` · `time { round, ms }` · `ended { round, how, followed? }` · `dizzy { round | null }` ·
`script { step, kite? }` · `fly {}` · `skip { what }` · `size { size, from }` · `offer { level, answer }` · `open { level }` ·
`pass { list }` · `aside { cell }` · `pick { which, cell | null }` · `quickerOn {}` · `seen { what }` ·
`setting { name, value }` · `account {}` · `clock { from, past, spans }`

- Write `begun` **when the first way in or begin is taken**, not when the card opens: it spends one of the six.
- One `clock` fact, made from `state.clock` as it is, settles every fact that is ahead by then. `state.clock` is null after it,
  until a restore or another wrong clock brings more; then it differs from the one before, though not always in `past`.
- A new type of fact that is not about safety carries `safe: true`; an older version of the game closes the day for one that
  does not.
- Write every kite as it closes, unscored ones too. A page that dies then loses nothing, and the 12 minutes hold.
- `setting` names: `voice` (`a`, `b`), `captions` (`off`, `with`, `instead`), `dial` (`fair`, `all`), `reminder`
  (`{ every, hour }`). `derive` reads the first three and keeps the last of any other.
- `voice` on a kite is L33's record. Its `tone` matters: it is what later rounds avoid repeating.

## Where the rules left room (assumed)

- Until "your own kite" is earned, the own round that opens "fly today's kites" has no skip button. Otherwise a first round
  ended by dizzy, with every later one skipped, would lock level 2 for good.
- Each press of the button opens with an own round. When a half of the nine ends, that press's run of kites ends with it.
- An offer not taken up comes back once a day. On a day with a dizzy press, offers and closing scenes wait.
- Past the slow kite's 15 s the cue is `letGo` while a pad is held, and `breatheOut` in the pause, where nothing is held.
- A round whose begin is missing or unreadable uses one of the six and one of the two quicker ones. An unreadable record
  with no date at all is left to the store to tell the player about.
- A clock wrong by more than a day, met with no `clock` fact since, keeps its use on "today" until there is one. What was
  flown under it is dated when it was put right, until the real date gets there.
- "go on with level 3" on the nine breaths' offer opens level 3.
- The ten minutes between quicker rounds hold across 04:00.
- Cells left blocked at the end of a day, when nothing else is left in half A, join half B.
- *N* uses kites 2 to 6 that read as one breath; with under three of those, all that do; then all finished ones.
- Flights picked before any own round opened the nine use the first round's pace. With none to read there is no flight.
- Flights are marked as cells are: a kite under 3.5 s never counts, and the third in a row ends the round.
- A round's day comes from its begin. A dizzy press closes that day and the day it is pressed in.
- Two devices that both flew offline are added up. Nothing is taken away, and the caps hold from then on.
- After the ending the newest level is the relay hut, so its rows come before optional ones left lower down.

## How `derive` stays quick

It keeps the career up to the last round, and takes up from there when it is given the same fact objects with a few more after
them. So hand it the store's own list, not copies. One more fact then takes 0.3 ms at 5,000 rounds on a desktop, and 2 to 3 ms at worst. A fact that belongs to an
older round, one that comes late, or a clock put right starts it afresh, once: about 100 ms at that length on a desktop, more on
a phone. `deriveAfresh` is the same with nothing kept; `checkpoint.test.mjs` holds the two together. A state already given out
is never written to.

`player.js` is a synthetic player for tests: it plays whole careers through these calls. `testkit.js` writes facts by hand.
