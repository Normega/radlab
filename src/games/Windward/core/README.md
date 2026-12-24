# core: the rules engine

Plain JavaScript. No page, clock, storage, network or React. Import from `core/index.js` only.
All times are whole milliseconds on any one clock; use event timestamps, not frame times.

## Playing a round

```js
const load = createLoad({ patternedMs })          // one per page load; pass the saved total after a reload
load.blocks(spec)                                 // null, 'dizzy' or 'load': why a round may not start
const round = createRound({ spec, size, control, load })   // control: 'two' | 'one'
round.begin(t); round.press(pad, t); round.release(pad, t, { how })   // pad: 'in' | 'out' | 'one'
round.note(what, t, { pad })                      // kept in the log, changes nothing
round.letGo(why, t)                               // stop button, hidden page: the kite goes, the round waits
round.setSize('medium', t); round.end('dizzy', t) // or end('stop', t)
round.run(t); round.runEnd(t)                     // breathing that is not a kite yet: the way in, a rest put away
round.time(t)                                     // patterned ms: { total, outside, pending }
round.call(value, t)                              // hidden kinds: 1 to 6, after each kite
round.answer(slot, right, t, { choice })          // listening rounds, at the end. slot, or 'round' for a story
round.advance(t)                                  // each frame while round.kiteOpen
round.view(t)                                     // what to draw now
round.kites                                       // the kites that have closed: store each as it lands
round.result()                                    // when it is over. Plain data: save it, replay it
```

| `spec` | The round |
|---|---|
| `{ kind: 'own' }` | breathe as you like; nothing is judged (`success` and `earned` are null) |
| `{ kind: 'rule', row }` | a level 1 shape at your own pace; rows in `RULE_ROWS` |
| `{ kind: 'plan', row }` | a plan with the bead; rows in `RULES.plans` |
| `{ kind: 'wind', plans }` | a plan for each kite: six names, or six sets of four numbers |
| `{ kind: 'guided', row }` | as `plan`, never earned |
| `{ kind: 'hidden', row }` | as `plan`, out of sight until it is called. `plans` instead of `row` for the changing wind |
| `{ kind: 'heart', row }` | a plan from memory. Show it once first with `guideSchedule` and `guideAt` |
| `{ kind: 'lastflight', row }` | from memory and out of sight |
| `{ kind: 'cell', cell, plan }` | one of the nine breaths: `plan` is `{ rest, in, pause, out }`. Has no size |
| `{ kind: 'flight', cell, plan, rounds }` | the same breath, never earned. `rounds: 2` is twelve kites without a break |
| `{ kind: 'through', row }` | as `hidden`, with a voice playing (level 4) |
| `{ kind: 'listen', row, programme, gated }` | and questions after it (level 5) |

`KINDS[kind]` says what each one shows. `slots: 1` makes a round of one kite.

`view(t)` gives `state` (wait, kite, call, ask, over), `phase`, `parts` so far, `bead`, `cue`, `last` kite, `used` of six
slots, `marks`, `earned`, `cannotEarn`, `endedBy`, and `beginIs`: what begin would do now (begin, over, null). Cues are names (`breatheOut`, `breatheIn`, `letGo`,
`beginFirst`, `slowDown`, `slower`, `air`, `kiteLetGo`); the words belong to the page.

Also in the view: `slot`, `row` and `plan` of the kite in hand or next; `show` (`{ kite, ghost }`: what may be drawn);
`watch` (from memory: run the bead through the plan whenever this changes); `toCall`, `toAnswer`; `slots`, one of `yes`,
`no`, `dash`, `held`, `first` or null for each place; `earnedSlot`, where the stamp lands; `heldSlot`, where it waits for an
answer; `calls` (`{ matched, of, slots }`). In a listening round `slots` says which kites fit, answered or not, and `answers`
(`{ each, round, right, of }`, with `right`, `missed`, `waiting` or null) what became of the questions. The stamp needs both.

`typicalOf(kites)` is a round's middle kite and `numbersOf(spec, size, typical)` the rule's own numbers beside it.

## Reading it back

`replayRound(result, rule)` reads the same presses under any rule in `INPUT_RULES`. It also counts
`outside`: presses made with no kite open. `readLog` gives `{ kites, outside }` alone.
A kite is `{ begin, end, rest, in, pause, out, ended, scored, flags, success, failed, relations }`.
`ownPace(kites)` describes an own round and `preselectSize(kites)` picks a size from it.

## Things to know

- Every number is in `rules.js`. Change one and change `RULES.version`.
- A kite runs begin, rest, in, pause, out, and is settled 300 ms after the out-breath is let go.
- Begin works from the moment the out-breath is let go, and in the rest starts the kite over. Anywhere else it
  only leaves a note.
- `inDoubt(kite)`: its parts may not be one breath. Such kites are left out of the pace and the size. On a
  one-button log `pauseLost` means "may have been lost"; never show it as certain.
- Any kite that closes uses one of six slots. One let go by stop, a cap or a hidden page is unscored.
- Caps act at their exact times however late `advance` runs. `createRound` throws if the load blocks it.
- The bead starts at begin and never waits, hurries or follows. Between kites it is parked (`bead` is null).
- A log holds presses, not breaths. The blind spots of each input rule are written above it in `input.js`.
- `breather.js` is the synthetic player for tests. It says what the rules do with a breath, not how people breathe.
- In a hidden kind nothing is said about a kite, and no other can begin, until it is called. `round.over` waits for
  the last call, and for the answers. After dizzy neither is asked for, and after a cap no answer is.
- `createDay({ patternedMs, dizzy })` is the game's allowance: one local day's. The kite that uses up its 12 minutes is
  flown and scored, and the round ends (`time`). `createLoad` is the controls test's, and cuts the kite.
- `createRound({ kites, outsideMs })` goes on with a round cut off by a closed page.
- Patterned time is the run and the kites in it, never twice. A `begin` with no run counts its kite alone. A run uses no slot;
  with no kite open the limits end the round at their exact time. `round.begun` is true from the first run or kite.
- `createDay({ resting: true })` refuses every round, own rounds too: the ten minutes after a dizzy press.
- `slowDown`: two whole breaths in a row under 3 s, in any round. `air`: two kites whose pause or rest is under half of a planned
  1.5 s or more. A slow kite over 15 s does not count, and `letGo` shows as it passes.
- A result names its `rules`. One that names none is read by the first ones, `windward-1`.
  `windward-3`: a pause or rest counts from 0.1 s. Rounds flown under 1 and 2 keep their 0.3 s.
- `endedBy`: `flown`, `stop`, `dizzy`, `cap` (180 s), `time`, `quick` (three cells in a row under 3.5 s).
- Days, caps across rounds, what is earned over a career: `../career`.
