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
round.advance(t)                                  // each frame while round.kiteOpen
round.view(t)                                     // what to draw now
round.result()                                    // plain data: save it, replay it
```

| `spec` | The round |
|---|---|
| `{ kind: 'own' }` | breathe as you like; nothing is judged (`success` and `earned` are null) |
| `{ kind: 'rule', row }` | a level 1 shape at your own pace; rows in `RULE_ROWS` |
| `{ kind: 'plan', row }` | a plan with the bead; rows in `RULES.plans` |
| `{ kind: 'heart', row }` | a plan from memory. Show it once first with `guideSchedule` and `guideAt` |

`view(t)` gives `state` (wait, kite, over), `phase`, `parts` so far, `bead`, `cue`, `last` kite, `used` of six
slots, `marks`, `earned`, `cannotEarn`, `endedBy`, and `beginIs`: what begin would do now (begin, over, null). Cues are names (`breatheOut`, `breatheIn`, `letGo`,
`beginFirst`, `slower`, `kiteLetGo`); the words belong to the page.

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
- Not here yet: daily limits, changing wind, hidden rounds, ratings, the nine breaths.
