# career: the rules between rounds

Pure. Facts go in, a state comes out, and every screen reads the state. Import from `career/index.js` only.
`now` and `tz` are passed in. Rules are `RULES_OPEN_PLAY.md` (R) and `RULES_LISTEN.md` (L).

```js
const state = derive(store.facts(), { now: store.now(), tz })       // cheap to call after every fact
const stamp = createStamp({ now: store.now, tz: () => tz, newId, latest: () => state.latest })
store.add(fact.fly(stamp()))                                        // the button was pressed
const step = nextStep(state)                                        // what happens now
if (step.type === 'round' && !mayBegin(state, step)) {
  const id = newId()
  const round = createRound({ spec: step.spec, size: step.size, control, load: loadFor(state) })
  // begin accepted for the first time -> fact.begun(stamp(), { round: id, step, control })
  // a kite closed (view.used went up) -> fact.kite(stamp(), { round: id, slot, kite: round.kites[slot] })
  // called, answered, rated           -> fact.call / fact.answer / fact.rating
  // round.over                        -> fact.ended(stamp(), { round: id, how: view.endedBy, kites: round.kites, log: round.result().log })
}
```
Then derive again and ask `nextStep` again.

## Steps

`nextStep(state)` returns one of these. `answersTo(step, choice, more)` returns the facts (without stamps) that a button
on it means: `answersTo(step, 'stay').forEach((f) => store.add({ ...stamp(), ...f }))`.

| `type` | What it is | Also has | Choices |
|---|---|---|---|
| `welcome` | F1: the first line and the safety card | | `go` |
| `round` | a round to fly (below) | | `skip`, when `step.skip` |
| `resume` | a round cut off under 30 minutes ago | `round`, `step`, `kites` for `createRound({ kites })` | end it: `fact.ended(…, { how: 'stop' })` |
| `meeting` | F3 | `size`, `c0`, `said` (`{ whole, longest, alike }` or null: leave out beat 2) | `begin` |
| `lastKite` | F7: one kite, not a round, no `begun` fact | `spec` | `done`, `skip` |
| `closing` | F8 | `account`: offer one | `done` |
| `offer` | a level's core rows are earned | `level` (to open), `from` | `open`, `stay` |
| `nineOffer` | the nine breaths, offered once | | `nine` (`{ list: 0 to 8, random }`), `level3` |
| `picks` | all nine flown or set aside; draw it from `chartView` | `pass` | `done` (`{ calm, lively }`: cell ids or null) |
| `question` | a listening round whose stamp still waits; `questionsFor(step.passages, step)` | `round`, `passages`, `seed`, `heard`, `asked` | `fact.answer` |
| `ending`, `relayed` | the two closing scenes, once each | | `done` |
| `cap` | the six are used: Norm's line | | `done` |
| `free` | nothing with a plan is left for now | `why`: `six`, `minutes`, `dizzy`, `ended` or `done`; `step`, an own round | |

**A round step:** `{ type: 'round', key, level, row, spec, size, uses, rate, ... }`.
- `key`: `1.even`, `2.changing`, `heart.lastFlight`, `day.wind`, `day.heartDay`, `guided`, `nine.longTail.quicker`,
  `flight.calm`. `uses`: `six`, `flight` or null.
- `rate`: `{ before: ['calm', 'energy'], after: [...], optional }`. Ask, and store `fact.rating` under the round's id.
- `skip`: show the skip button. `script`: F2, F4, F5 or F6. `nine`: `{ pass, half, opener, place }`.
- `choose`: plans to pick from (the last flight). Then `roundFor(state, key, { row })`.
- `tired`: three rounds on this row without earning it; `from` names the row that was passed over.
- `programmes`: level 5's choice, when there is one. Then `roundFor(state, key, { programme })`.

Others: `roundFor(state, key, opts)` gives a step for any row on the list. `roundSpec(state, key)` is its spec.
`flightFor(state, 'calm' | 'lively', { rounds })` also has `choices` ([1] or [1, 2]) and `swap` (why a quicker pick flies
at your pace). `finishStep(state)` is what "finish for today" does. `loadFor(state)` goes to `createRound`.
`breakLeft(state, now)` is ms until begin may be pressed.

`mayBegin(state, step or spec)` is null or a reason, the writer's `blocked.*` ids: `level`, `row`, `dizzy`, `minutes`,
`ended`, `six`, `flights`, `twoRounds`, `quickerOff`, `quickerTwo`, `quickerGap`, `dailyClosed`, `dailyBegun`, `half`,
`guided`. Own rounds may always begin. The break is not a reason: use `breakLeft`.

## Views

| Call | Gives |
|---|---|
| `homeView(state)` | `open`, `buttons` (`{ id: 'fly', next }`, `{ id: 'calm' \| 'lively', cell, flies, swap, blocked, choices }`), `sixLeft`, `closed`, `board` (`{ open, begun, kind, plans, blocked, count, rank }`), `chart`, `hill`, `mast`, `relay`, `strip` |
| `levelsView(state)` | each level: `id`, `place`, `who`, `state` (complete, open, locked), `left` |
| `listView(state, level)` | `rows`: `{ key, row, core, state: locked \| open \| earned, needs, count, shown, earnedAt, size, rank, nextRank, next }`, `left` (core rows to earn), `opens` (what "i'm ready" opens, or null) |
| `chartView(state)` | `cells` (3 × 3, with every rated pair), `own`, `pass`, `may` (`start`, `again`, `goOn` or null), `picks` |
| `profileView(state)` | every row with its count, exploration, strip, size, quicker switch, settings |
| `recapView(state, roundId)` | the round as judged, `stamp`, `first`, `count`, `newRank`, `calls`, what it added |
| `logBook(state)` | level 5's episodes heard |

`state` itself has `career` (R76), `script`, `day` (R78), `rows`, `rounds`, `nine`, `picks`, `daily`, `hut`, `hill`, `explore`.

## Facts

`{ id, at, tz, type, ... }`, by type. `round` is the round's own id, made when its card's "fly" is pressed.

`begun { round, key, spec, size, control, script?, nine?, which? }` · `kite { round, slot, kite, voice? }` ·
`call { round, slot, value }` · `answer { round, slot | 'round', question, choice, right }` ·
`rating { round, line, when, value | null }` · `ended { round, how, followed?, log? }` · `dizzy { round | null }` ·
`script { step }` · `fly {}` · `skip { what }` · `size { size, from }` · `offer { level, answer }` · `open { level }` ·
`pass { list }` · `aside { cell }` · `pick { which, cell | null }` · `quickerOn {}` · `seen { what }` ·
`setting { name, value }` · `account {}`

- Write `begun` **when begin is accepted**, not when the card opens: it spends one of the six.
- Write every kite as it closes, unscored ones too. A page that dies then loses nothing, and the 12 minutes hold.
- `setting` names: `voice` (`a`, `b`), `captions` (`off`, `with`, `instead`), `dial` (`fair`, `all`), `reminder`
  (`{ every, hour }`). `derive` reads the first three and keeps the last of any other.
- `voice` on a kite is L33's record. Its `tone` matters: it is what later rounds avoid repeating.

## Where the rules left room (assumed)

- Until "your own kite" is earned, the own round that opens "fly today's kites" has no skip button. Otherwise a first round
  ended by dizzy, with every later one skipped, would lock level 2 for good.
- Each press of the button opens with an own round. When a half of the nine ends, that press's run of kites ends with it.
- An offer not taken up comes back once a day. On a day with a dizzy press, offers and closing scenes wait.
- "go on with level 3" on the nine breaths' offer opens level 3.
- The 20 s break and the ten minutes between quicker rounds hold across 04:00.
- Cells left blocked at the end of a day, when nothing else is left in half A, join half B.
- *N* falls back to the first round's pace, then to 6.0 s, when half A's own round has under three readable kites.
- Flights are marked as cells are: a kite under 3.5 s never counts, and the third in a row ends the round.
- A round's day comes from its begin. A dizzy press closes that day and the day it is pressed in.
- Two devices that both flew offline are added up. Nothing is taken away, and the caps hold from then on.
- After the ending the newest level is the relay hut, so its rows come before optional ones left lower down.

`player.js` is a synthetic player for tests: it plays whole careers through these calls. `testkit.js` writes facts by hand.
