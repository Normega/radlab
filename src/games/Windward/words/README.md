# words: every line a player reads

Plain data and one function. No React, no clock, no storage, no randomness.

```js
import { say, has, line, variants, speaker, padWords, howSteps, CONTROL_IDS, SCRIPT, TITLE } from '../words'

say('land.go')                                   // 'fly a kite'
say('meet.2', { seconds: 9, part: 'out' })       // Norm's second beat, with the player's numbers
say('home.km', { seed: dayNumber })              // one of eight, the same all day
say('l1.fact', { row, kite, size, before })      // R71: two short lines joined by '\n'
say(`press.${control}.hint.${phase}`)            // what to do now, for the control in use
padWords(control)                                // the names controls/ Pads read from `words`
speaker('l2.open.1')                             // 'bellkeeper': who to draw; null for cards and buttons
```

- **An id you cannot find.** Use `say('todo.<where>.<what>')`. It returns `[todo.<where>.<what>]` on screen, so it is seen. List it in your report and the writer adds it.
- **Variants.** A line seen often is a list. Pass `seed`: any whole number you hold steady for as long as the line should stay the same (the local day for home, the round number for a break, the kite number for a teacher's remark). `variants(id)` says how many there are.
- **Lines with numbers** take the data named in the table below. Durations are whole milliseconds; the line does the rounding. Rows, sizes, parts and paces are passed as the engine's own ids (`longTail`, `medium`, `out`, `slower`); the line finds the name.
- **Two-line facts.** `l1.fact` and `fit.fact` return two lines joined by `\n`, each at most 40 characters. Set them with `white-space: pre-line`.
- **Who says it.** `by` is `km`, `bk`, `fc`, `op` (a teacher, shown as a caption with their title: `say('name.who.kitemaker')`), `sign` (a card or notice, nobody's voice) or `ui` (a button or label).
- **Place** sets the length limit a line was written to (`lint.js`): `button` 26 characters, `pad` 12, `chip` 32, `cue` 56 and 9 words, `caption` 76 and 13 words, `label` 64, `title` 44, `body` 130, `fact` 40 a line. If a line does not fit where you put it, tell the writer; do not shorten it in the screen.
- **Fixed lines.** `src` marks words that are not the writer's: `norm` (Norm's own), `d8` (draft 8 as he approved it), `kw` (Kitewright's signed-off safety and control lines), `plan`, `mock`. `fixed.js` holds them word for word and the tests compare. `cap.six` is the long one: it needs its own panel, said once by the kite-maker when the sixth round closes.

## Things a screen has to get right

- **Begin.** With the `begin` control the button reads `press.begin.begin` ("breath out · begin") and carries `press.begin.begin.when` under it at all times. Norm's note: people must see it is pressed as an out-breath ends.
- **After a kite, the same line whatever the mark.** `l1.fact`, `fit.fact`, `fit.sides`, `call.reveal`, `recap.plan`, `recap.shape` and `relay.answers` each have one form. Never add a word beside them for a kite that fit.
- **A round that did not earn says nothing.** There is no line for it. Show the recap and move on (R16).
- **Cues.** One at a time, safety first: `cue.breatheOut`, `cue.breatheIn`, `cue.letGo`, `cue.slower`, `cue.air`, then the control's hint, then a teacher's remark (`l1.say`, `l2.say`, `l3.say`, `heart.say`, `relay.say`), which is dropped if anything else is due.
- **Blocked rounds.** `say('blocked.' + reason)` for: `six`, `minutes`, `dizzy`, `ended`, `quickerTwo`, `quickerGap` ({minutes}), `quickerOff`, `flights`, `twoRounds`, `dailyBegun`, `dailyClosed`, `half`, `guided`, `level` ({level, rows}), `row` ({row, rows}), `break` ({seconds}). If `career.mayBegin` uses other reason ids, map them in the screen and tell the writer.
- **Level scenes.** Three captions each, shown one at a time, then one button: `l2.open.1` to `.3` then `l2.begin`; `l2.close.1` to `.3` then the offer (`offer.open`, `offer.go`, `offer.stay`). Level 1 opens with the meeting (`meet.1` to `meet.4`). By heart opens with one line from each teacher (`heart.open.1` bell-keeper, `.2` forecaster, `.3` kite-maker). The ending is `end.1` to `end.4`, then `end.day` and `end.tomorrow`. The mast has no caption, only `end.mast.aria`.
- **The offer** (`offer.open`) is said by the teacher of the level just finished: draw them yourself, since the line has no speaker of its own.
- **The stamp.** `earn.km` in level 1, `earn.bk` in level 2, `earn.fc` in level 3, `earn.heart` in by heart, `earn.op` in levels 4 and 5. Pass `{ row, seed }` with the engine's row id.
- **The first session's "next".** `s1.next` takes `{ row }`, or `{ step }` with a ready string such as `say('s1.guided.title')`.
- **How to press.** Six groups, one per control id in `controls/index.js` (`begin`, `flow`, `thumb`, `touches`, `belly`) and `taps` for the four-tap control in `controls/marks.js`. `howSteps(control)` gives the number of `how.n` cards. `padWords(control)` returns the object the control's `Pads` take as `words`.
- **Levels 4 and 5** use the ids RULES_LISTEN.md section 9 suggests, under `relay.`. No teacher line mentions the dial: the rules say it is never suggested by a teacher.
- **Kites, not rounds.** Two lines count kites and say so: `s1.close.1` takes `{ kites }` = kites flown today; `end.4` takes `{ kites }` = earned kites on the line. Every other count is in rounds (R67).
- **Safety changes of 23 December (SAFETY_CHANGES.md).**
  - First notice: `safe.title`, `safe.who`, `safe.where`, `safe.seat`, `safe.read`, then the three safety lines as before. `safe.who` is place `notice` (170 characters). First card of a later day: `safe.daily`.
  - Dizzy screen: see the fixes of 24 December below. During the ten minutes: `blocked.resting` ({minutes}). First session ended by a dizzy press: `dizzy.opens` with `first: true`, then `first.close`.
  - Fast breathing: `cue.slowDown` (Norm's words) after two kites in a row under 3.0 s; `recap.ownQuick` ({median}) in place of `recap.own` when an own round's median is under 3.0 s.
  - Stop panel: `stop.air` above `stop.smaller`. `stop.kite`, `stop.endNote`, `stop.endNoteOwn` and `play.free` are gone. `card.begun` goes on the card before a round.
  - Slow kite: `row.slow.top` on its card. `l1.fact` gives "slow kite: up to 15.0 s" for a whole breath over 15 s.
  - Paces: `nine.quicker.1` only when quicker by 30% or less, otherwise `nine.quicker.numbers` ({plan, own} in ms). `name.pace.middle` when the limits moved the middle pace.
  - Picks: `pick.chance`; home: `home.picked` under each picked kite. Calls: `call.free` on every level 3 card; `l3.close.1` and `end.2` take no data.
  - Sizes: `size.slowerEven` ({size, seconds, own}, whole seconds) under `size.cut` when the even kite is longer than the player's own breath.
  - Privacy: `keep.backups`, `keep.owner` with the account offer; `rate.private` where feelings are first asked.
- **Fixes from a stranger's play, 24 December (PLAYER_FIXES.md).**
  - Y1: `card.shortRest` on the first-round card and the even and slow cards. `l1.fact` answers a pause or rest under 0.1 s (0.3 s until N6) with what to do ("rest a moment before you breathe out"), unless the shape was also missed; then it names the shape.
  - Y2: `press.<control>.tip.hold` (a press too short to be a breath) and `press.<control>.tip.outFirst`.
  - Y3: `recap.shape` ({row, kite: the round's middle kite in ms, size}), said by the kite-maker, in place of the count. `recap.each` under it, always: the typical kite and the six marks can disagree, since each kite is judged on its own. `recap.shape` takes no outcome and must never be given one. `recap.fine` after a round with two or fewer. `recap.rule` is gone.
  - Y4: dizzy screen, first view: `dizzy.1`, `dizzy.now`, `dizzy.emergency`, `dizzy.3`, `dizzy.opens` ({clock, first}), `dizzy.done`. Under `dizzy.more`: `dizzy.drive`, `safe.1`, `safe.2`, `safe.3`, `dizzy.2`, `dizzy.4`, `dizzy.quicker`. `dizzy.sit`, `dizzy.wait` and `dizzy.day` are gone.
  - Y8: the first session's own round shows `recap.own` only. `recap.ownQuick` and `recap.ownFew` from the second own round on.
  - Y10: `play.flight.square` is new; `steady` speaks of in and out only. `play.picture.1` to `.3` for the first three kites.
  - Y11: `chart.lines`. Y12: `call.six`; `call.reveal` and `call.under` read "you said 5 · 4 sides"; `call.recap` and `call.rule` are gone.
  - Y13: `press.<control>.card`, the line on the first card above start. Y16: `cap.own`. Y19: every line says "tomorrow morning"; none takes an hour. Y20: `safe.exits`.
- **Nothing about absence.** There is no line for a returning player, a gap or a missed day, on purpose.
- **Held for ethics.** `profile.research` and `profile.research.note` are not shown until the ethics ruling.

## Files

`index.js` (say), `lines/*.js` (the lines, by part of the game), `order.js` (playing order), `lint.js` (the banned words and length limits, usable on any text), `fixed.js` (the lines not ours to change), `script.mjs` (prints `SCRIPT.md` and the table below), `words.test.mjs`.

```
node --test src/games/Windward/words/words.test.mjs
node src/games/Windward/words/script.mjs > F:/radlab_data/windward_council/SCRIPT.md
node src/games/Windward/words/script.mjs --readme
```

## Every id

In playing order. `data` lists what `say` needs; `seed (n)` means n variants. The text column shows the first variant with sample data.

<!-- ids: printed by script.mjs --readme -->

### the landing

| id | place | by | data | text |
|---|---|---|---|---|
| `land.lead` | lead | sign · plan |  | shape your breath into kites, and find out whether one settles you and whether any wakes you up. |
| `land.go` | button | ui · plan |  | fly a kite |
| `land.note` | label | sign |  | about ten minutes. no account needed. |
| `land.signIn` | button | ui |  | i have an account |

### the notice on the shed door

| id | place | by | data | text |
|---|---|---|---|---|
| `safe.title` | title | sign |  | before you fly |
| `safe.who` | notice | sign |  | this is for adults. ask your doctor first if you are pregnant, or have a heart, lung or blood pressure condition, epilepsy, panic attacks or a history of fainting. |
| `safe.where` | body | sign |  | never while driving, standing, or in or near water. |
| `safe.read` | button | ui |  | i have read this |
| `safe.daily` | label | sign |  | sitting down, not driving, not in water. |
| `safe.seat` | body | sign · kw |  | sit down for this one, somewhere steady. |
| `safe.1` | body | sign · kw |  | if you feel dizzy, light-headed or tingly, stop and breathe normally. |
| `safe.2` | body | sign · kw |  | these are common signs of breathing more air than your body needs. |
| `safe.3` | body | sign · kw |  | if you feel short of air or uneasy, stop and breathe normally. |
| `safe.exits` | body | sign |  | while you fly, two buttons stay on screen: stop, and dizzy or short of air. |
| `safe.sound` | label | sign |  | paper, a breeze and bells. sound is your choice. |
| `safe.goSound` | button | ui |  | go on with sound |
| `safe.goQuiet` | button | ui |  | go on without sound |

### how to press: shared

| id | place | by | data | text |
|---|---|---|---|---|
| `press.choose` | title | sign |  | how would you like to press? |
| `press.start` | button | ui |  | start |
| `press.pad.in` | pad | ui · kw |  | breathe in |
| `press.pad.out` | pad | ui · kw |  | breathe out |
| `press.slip.in` | cue | sign · kw |  | hold for the whole in-breath, then let go. |
| `press.slip.out` | cue | sign · kw |  | hold for the whole out-breath, then let go. |

### how to press: two pads and begin

| id | place | by | data | text |
|---|---|---|---|---|
| `press.begin.name` | label | ui |  | two pads and begin |
| `press.begin.how.1` | body | sign |  | breathe normally. just as an out-breath ends, press begin. |
| `press.begin.how.2` | body | sign |  | your breath is out now. the short rest before you breathe in is part of the kite. |
| `press.begin.how.3` | body | sign |  | hold “breathe in” while you breathe in. let go at the top. |
| `press.begin.how.4` | body | sign |  | pause until you want to breathe out. |
| `press.begin.how.5` | body | sign |  | hold “breathe out” while you breathe out. let go as the out-breath ends. that is one kite. |
| `press.begin.begin` | button | ui |  | breath out · begin |
| `press.begin.begin.when` | label | ui |  | press as an out-breath ends |
| `press.begin.over` | button | ui |  | begin over |
| `press.begin.over.when` | label | ui |  | if your breath was not out yet |
| `press.begin.hint.wait` | cue | sign |  | breathe normally. begin as an out-breath ends. |
| `press.begin.card` | body | sign |  | press start. then press begin as an out-breath ends. |
| `press.begin.tip.hold` | cue | sign |  | keep your finger down while you breathe out. |
| `press.begin.tip.outFirst` | cue | sign |  | begin first, as an out-breath ends. |
| `press.begin.hint.rest` | cue | sign |  | breath out. hold “breathe in” as you breathe in. |
| `press.begin.hint.in` | cue | sign |  | let go at the top. |
| `press.begin.hint.pause` | cue | sign |  | hold “breathe out” as you breathe out. |
| `press.begin.hint.out` | cue | sign |  | let go as your out-breath ends. |
| `press.begin.bead` | body | sign |  | the bead sets off when you press begin, and does not wait. |
| `press.begin.watch.done` | cue | sign |  | now without the bead. begin as an out-breath ends. |
| `press.begin.first` | cue | sign |  | begin first, as an out-breath ends. |
| `press.begin.let` | cue | sign |  | breathe as you like. begin when an out-breath ends. |
| `press.begin.keys` | body | sign |  | keys: enter to begin, up arrow in, down arrow out, esc to stop. |

### how to press: two pads, no begin

| id | place | by | data | text |
|---|---|---|---|---|
| `press.flow.name` | label | ui |  | two pads |
| `press.flow.how.1` | body | sign |  | breathe normally. there is no begin button: an out-breath is the way in. |
| `press.flow.how.2` | body | sign |  | hold “breathe out” through one out-breath. where it ends, let go. the first kite starts there. |
| `press.flow.how.3` | body | sign |  | the short rest before you breathe in is part of the kite. |
| `press.flow.how.4` | body | sign |  | hold “breathe in” while you breathe in. let go at the top, and pause. |
| `press.flow.how.5` | body | sign |  | hold “breathe out” while you breathe out. letting go ends this kite and starts the next. |
| `press.flow.join` | label | ui |  | hold through one out-breath |
| `press.flow.card` | body | sign |  | press start, then hold “breathe out” through one out-breath. |
| `press.flow.hint.wait` | cue | sign |  | hold “breathe out” through one out-breath. |
| `press.flow.tip.hold` | cue | sign |  | keep your finger down while you breathe out. |
| `press.flow.tip.outFirst` | cue | sign |  | an out-breath is the way in: hold “breathe out”. |
| `press.flow.hint.runIn` | cue | sign |  | let go as it ends. the kite starts there. |
| `press.flow.hint.rest` | cue | sign |  | breath out. hold “breathe in” as you breathe in. |
| `press.flow.hint.in` | cue | sign |  | let go at the top. |
| `press.flow.hint.pause` | cue | sign |  | hold “breathe out” as you breathe out. |
| `press.flow.hint.out` | cue | sign |  | let go as your out-breath ends. |
| `press.flow.bead` | body | sign |  | the bead sets off where your out-breath ends, and does not wait. |
| `press.flow.watch.done` | cue | sign |  | now without the bead. an out-breath starts it. |
| `press.flow.let` | cue | sign |  | breathe as you like. an out-breath starts it. |
| `press.flow.away` | cue | sign |  | that kite was put away. it used nothing. |
| `press.flow.keys` | body | sign |  | keys: up arrow in, down arrow out, esc to stop. |

### how to press: one thumb on a track

| id | place | by | data | text |
|---|---|---|---|---|
| `press.thumb.name` | label | ui |  | one thumb on a track |
| `press.thumb.how.1` | body | sign |  | one thumb on the track. only movement counts, so your thumb can start anywhere. |
| `press.thumb.how.2` | body | sign |  | slide down through one out-breath. where it ends, the first kite starts. |
| `press.thumb.how.3` | body | sign |  | keep still for the short rest: it is part of the kite. then slide up as you breathe in. |
| `press.thumb.how.4` | body | sign |  | keep still for the pause. a lifted thumb is the same as a still one. |
| `press.thumb.how.5` | body | sign |  | slide down as you breathe out. where it ends, this kite is made and the next starts. |
| `press.thumb.up` | pad | ui |  | up: in |
| `press.thumb.down` | pad | ui |  | down: out |
| `press.thumb.track.aria` | aria | ui |  | track. slide up as you breathe in, down as you breathe out. with keys: up arrow, down arrow. |
| `press.thumb.hint.wait` | cue | sign |  | slide down through one out-breath. |
| `press.thumb.card` | body | sign |  | press start, then slide down through one out-breath. |
| `press.thumb.tip.hold` | cue | sign |  | keep your thumb down, and slide as you breathe. |
| `press.thumb.tip.outFirst` | cue | sign |  | slide down through an out-breath first. |
| `press.thumb.hint.rest` | cue | sign |  | breath out. slide up as you breathe in. |
| `press.thumb.hint.in` | cue | sign |  | stop where the breath stops. |
| `press.thumb.hint.pause` | cue | sign |  | slide down as you breathe out. |
| `press.thumb.hint.out` | cue | sign |  | stop as your out-breath ends. |
| `press.thumb.bead` | body | sign |  | the bead sets off where your out-breath ends, and does not wait. |
| `press.thumb.watch.done` | cue | sign |  | now without the bead. a slide down starts it. |
| `press.thumb.let` | cue | sign |  | breathe as you like. a slide down starts it. |
| `press.thumb.away` | cue | sign |  | that kite was put away. it used nothing. |
| `press.thumb.keys` | body | sign |  | keys: hold up arrow to rise, down arrow to sink, esc to stop. |

### how to press: a touch at each turn

| id | place | by | data | text |
|---|---|---|---|---|
| `press.touches.name` | label | ui |  | touch at each turn |
| `press.touches.how.1` | body | sign |  | two pads: the top of your breath and the bottom. a finger rests on one while your breath is still. |
| `press.touches.how.2` | body | sign |  | just as an out-breath ends, touch “bottom”. the kite starts there, with the rest. |
| `press.touches.how.3` | body | sign |  | lift as you start to breathe in. at the top, touch “top” and stay for the pause. |
| `press.touches.how.4` | body | sign |  | lift as you start to breathe out. |
| `press.touches.how.5` | body | sign |  | touch “bottom” as the out-breath ends. that kite is made and the next starts. |
| `press.touches.top` | pad | ui |  | top |
| `press.touches.bottom` | pad | ui |  | bottom |
| `press.touches.top.aria` | aria | ui |  | top of your breath: touch while you pause |
| `press.touches.bottom.aria` | aria | ui |  | bottom of your breath: touch while you rest |
| `press.touches.join` | label | ui |  | touch as an out-breath ends |
| `press.touches.hint.wait` | cue | sign |  | touch “bottom” as an out-breath ends. |
| `press.touches.card` | body | sign |  | press start, then touch “bottom” as an out-breath ends. |
| `press.touches.tip.hold` | cue | sign |  | lift between turns. one touch at each end. |
| `press.touches.tip.outFirst` | cue | sign |  | touch “bottom” first, as an out-breath ends. |
| `press.touches.hint.rest` | cue | sign |  | breath out. lift as you breathe in. |
| `press.touches.hint.in` | cue | sign |  | touch “top” when you reach it. |
| `press.touches.hint.pause` | cue | sign |  | pause. lift as you breathe out. |
| `press.touches.hint.out` | cue | sign |  | touch “bottom” as your out-breath ends. |
| `press.touches.bead` | body | sign |  | the bead sets off at your first touch of “bottom”, and does not wait. |
| `press.touches.watch.done` | cue | sign |  | now without the bead. touch “bottom” to start. |
| `press.touches.let` | cue | sign |  | breathe as you like. “bottom” is the way in. |
| `press.touches.away` | cue | sign |  | a turn went untouched. that kite is left out. |
| `press.touches.keys` | body | sign |  | keys: hold down arrow for the bottom, up arrow for the top, esc to stop. |

### how to press: a tap at each turn

| id | place | by | data | text |
|---|---|---|---|---|
| `press.taps.name` | label | ui |  | a tap at each turn |
| `press.taps.how.1` | body | sign |  | one tap each time your breath stops or starts. nothing is held. |
| `press.taps.how.2` | body | sign |  | just as an out-breath ends, tap. the kite starts there, with the rest. |
| `press.taps.how.3` | body | sign |  | tap as you start to breathe in. tap when you reach the top. |
| `press.taps.how.4` | body | sign |  | tap as you start to breathe out. |
| `press.taps.how.5` | body | sign |  | tap as the out-breath ends. that kite is made and the next starts. |
| `press.taps.tap` | pad | ui |  | tap |
| `press.taps.hint.wait` | cue | sign |  | tap as an out-breath ends. |
| `press.taps.card` | body | sign |  | press start, then tap as an out-breath ends. |
| `press.taps.tip.hold` | cue | sign |  | one tap as each part of the breath begins. |
| `press.taps.tip.outFirst` | cue | sign |  | tap first as an out-breath ends. |
| `press.taps.hint.rest` | cue | sign |  | breath out. tap as you start to breathe in. |
| `press.taps.hint.in` | cue | sign |  | tap at the top. |
| `press.taps.hint.pause` | cue | sign |  | tap as you start to breathe out. |
| `press.taps.hint.out` | cue | sign |  | tap as your out-breath ends. |
| `press.taps.bead` | body | sign |  | the bead sets off at your first tap, and does not wait. |
| `press.taps.watch.done` | cue | sign |  | now without the bead. tap as an out-breath ends. |
| `press.taps.let` | cue | sign |  | breathe as you like. tap as an out-breath ends. |
| `press.taps.place` | body | sign |  | taps all look alike. if you lose your place, stop tapping for a few breaths. |
| `press.taps.keys` | body | sign |  | keys: space for each tap, esc to stop. |

### how to press: hands free, phone on the belly

| id | place | by | data | text |
|---|---|---|---|---|
| `press.belly.name` | label | ui |  | phone on the belly |
| `press.belly.card` | body | sign |  | press start, then lie back with the phone flat on your belly. |
| `press.belly.tip.hold` | cue | sign |  | lie still, phone flat, and breathe normally. |
| `press.belly.tip.outFirst` | cue | sign |  | nothing is amiss. it joins on your next out-breath. |
| `press.belly.how.1` | body | sign |  | hands free, and an experiment. lie back and lay the phone flat on your belly. |
| `press.belly.how.2` | body | sign |  | first it learns your breath: hold a finger on the glass through three in-breaths. |
| `press.belly.how.3` | body | sign |  | then hands off. the rise and fall of your belly draws the kites. |
| `press.belly.how.4` | body | sign |  | it is slow to see a turn, and a pause under a second can go unseen. |
| `press.belly.how.5` | body | sign |  | stop, and dizzy or short of air, stay on the glass. pick the phone up to press them. |
| `press.belly.sensor.ask` | button | ui |  | use the motion sensor |
| `press.belly.sensor.what` | label | sign |  | the phone reads how it tilts. nothing it reads is kept. |
| `press.belly.sensor.none` | body | sign |  | this device has no motion sensor the page can use. another way to press is needed. |
| `press.belly.sensor.refused` | body | sign |  | the motion sensor was not allowed. allow it in the browser settings and reload, or pick another way. |
| `press.belly.sensor.wait` | label | sign |  | looking for the sensor |
| `press.belly.teach` | pad | ui |  | hold: in |
| `press.belly.teach.aria` | aria | ui |  | hold while you breathe in |
| `press.belly.teach.what` | label | sign | n, of | lie back, phone on your belly. 2 of 3 in-breaths |
| `press.belly.teach.still` | body | sign |  | the phone hardly moved. lay it lower on your belly, flat, and breathe normally. |
| `press.belly.teach.mixed` | body | sign |  | those breaths did not look alike. lie still, breathe normally, and hold only as you breathe in. |
| `press.belly.teach.few` | body | sign |  | it needs three in-breaths, each held to the top. |
| `press.belly.teach.over` | button | ui |  | teach it over |
| `press.belly.ready` | cue | sign |  | hands off. it follows your breath now. |
| `press.belly.hint.wait` | cue | sign |  | breathe normally. one out-breath is the way in. |
| `press.belly.hint.rest` | cue | sign |  | resting. |
| `press.belly.hint.in` | cue | sign |  | breathing in. |
| `press.belly.hint.pause` | cue | sign |  | pause. |
| `press.belly.hint.out` | cue | sign |  | breathing out. |
| `press.belly.bead` | body | sign |  | the bead sets off where an out-breath ends, and does not wait. |
| `press.belly.watch.done` | cue | sign |  | now without the bead. hands off. |
| `press.belly.let` | cue | sign |  | breathe as you like. an out-breath starts it. |
| `press.belly.moved` | cue | sign |  | the phone shifted. that kite is left out. |
| `press.belly.keys` | body | sign |  | keys: esc to stop. |

### the first round

| id | place | by | data | text |
|---|---|---|---|---|
| `first.title` | title | sign |  | the shed yard |
| `first.1` | body | sign |  | six kites, breathing as you like. |
| `first.2` | body | sign |  | there is no shape to make. each breath draws one kite. |
| `first.go` | button | ui |  | start |
| `first.close` | body | sign |  | this page can be closed now. the yard is kept as it is. |

### on screen in every round

| id | place | by | data | text |
|---|---|---|---|---|
| `play.kite` | chip | ui | n | kite 3 of 6 |
| `play.phase.rest` | chip | ui · kw |  | resting |
| `play.phase.in` | chip | ui · kw |  | breathing in |
| `play.phase.pause` | chip | ui · kw |  | pause |
| `play.phase.out` | chip | ui · kw |  | breathing out |
| `play.between` | chip | ui |  | between kites |
| `play.easy` | cue | sign |  | breathe normally for as long as you like. |
| `play.stop` | button | ui |  | stop |
| `play.dizzy` | button | ui · kw |  | dizzy or short of air |
| `play.dizzy.aria` | aria | ui · kw |  | i feel dizzy or short of air; stop the plans |
| `play.list` | button | ui · d8 |  | kite list |
| `play.flight.tail` | caption | km | seed (3) | that long tail is your out-breath. it's slow to come round. |
| `play.flight.hang` | caption | km | seed (3) | it hangs there, barely moving. the wide pause did that. |
| `play.flight.climb` | caption | km | seed (3) | it's up high and nodding. the long in-breath gave it that top. |
| `play.flight.drift` | caption | km | seed (3) | it wanders side to side. that's the rest at the foot. |
| `play.flight.steady` | caption | km | seed (3) | it sits level and holds its place. in and out were alike. |
| `play.flight.square` | caption | km | seed (3) | four sides near even, so it sits square on the wind. |
| `play.flight.streamer` | caption | km | seed (3) | that one's a streamer. it was let go before the last spar. |
| `play.picture.1` | cue | sign |  | the kite grows tall as you breathe. |
| `play.picture.2` | cue | sign |  | it grows wide while you rest. |
| `play.picture.3` | cue | sign |  | tall is breathing. wide is resting. |
| `play.sky.lean` | cue | sign |  | a finger on the sky leans the kites. |
| `play.sky.lean.aria` | aria | ui |  | the sky. the left and right arrow keys lean the kites. |
| `play.stage.aria` | aria | ui · kw | n, kite | kite 3: in 4.1, pause 0.6, out 4.4, rest 0.8 seconds |
| `mark.legend` | body | sign |  | a filled kite met the rule or plan. an outline was flown. a dash was let go. |
| `mark.dot` | aria | ui | n | kite 5: not yet flown |
| `mark.filled` | aria | ui | n, what | kite 1: flown, and it met the plan |
| `mark.outline` | aria | ui | n, what | kite 2: flown, and it did not meet the plan |
| `mark.dash` | aria | ui | n | kite 3: let go, left out |
| `mark.flown` | aria | ui | n | kite 4: flown |
| `cue.breatheOut` | cue | sign · kw |  | breathe out whenever you're ready. |
| `cue.breatheIn` | cue | sign · kw |  | breathe in whenever you're ready. |
| `cue.letGo` | cue | sign · kw |  | let go whenever you're ready. |
| `cue.slowDown` | cue | sign · norm |  | slow down a bit! |
| `cue.slower` | cue | sign · kw |  | slower is fine. smaller is fine too. |
| `cue.slowerSmall` | cue | sign · kw |  | slower is fine. stop any time. |
| `cue.air` | cue | sign |  | short of air? a smaller kite fits. |
| `cue.airSmall` | cue | sign · kw |  | short of air? stop and breathe normally. |
| `cue.idle` | cue | sign · kw |  | breathe however you like. carry on when ready. |
| `cue.held` | cue | sign |  | that kite was let go. breathe normally. |
| `cue.smallBreaths` | cue | sign · kw |  | small breaths are fine. it's the timing. |
| `cue.soft` | cue | sign · kw |  | the pause and rest are soft. no clamping. |
| `cue.settle` | cue | sign · kw |  | the first one is for settling in. |
| `cue.turn` | cue | sign · kw |  | press when your breath turns, not when the kite does. |
| `cue.round180` | cue | sign |  | three minutes is a full round. breathe normally. |

### stop

| id | place | by | data | text |
|---|---|---|---|---|
| `stop.1` | title | sign · kw |  | stopped. breathe however it comes. |
| `stop.2` | body | sign · kw |  | nothing here needs a bigger breath. |
| `stop.air` | body | sign |  | short of air? a smaller kite, or your own pace. |
| `stop.goOn` | button | ui |  | go on |
| `stop.smaller` | button | ui · kw |  | smaller kite |
| `stop.end` | button | ui |  | end this round |

### dizzy or short of air

| id | place | by | data | text |
|---|---|---|---|---|
| `dizzy.1` | title | sign · kw |  | rest here until it passes. |
| `dizzy.2` | body | sign · kw |  | if you felt short of air, your own pace is enough. |
| `dizzy.3` | body | sign · kw |  | if it hasn't passed in 10 minutes, ask someone for help. |
| `dizzy.4` | body | sign · kw |  | that's enough plans for today. the kites will keep. |
| `dizzy.emergency` | body | sign |  | chest pain, fainting, or trouble speaking or moving: call emergency services now. |
| `dizzy.now` | body | sign |  | sit or lie down. breathe normally. do not drive. |
| `dizzy.opens` | body | sign | clock | your own kite opens at 9:52 pm. plans and rules open tomorrow morning. |
| `dizzy.more` | button | ui |  | more about this |
| `dizzy.drive` | body | sign |  | do not drive until it passes. |
| `dizzy.quicker` | body | sign |  | quicker breaths are now switched off. your profile can switch them on, from tomorrow. |
| `dizzy.done` | button | ui · kw |  | done for today |

### the meeting

| id | place | by | data | text |
|---|---|---|---|---|
| `meet.1` | caption | km · norm |  | i was watching you fly. |
| `meet.2` | caption | km · norm | seconds, part | your breath took about 9 seconds, and your out-breath was the longest part. |
| `meet.3` | caption | km · norm |  | you already have a feel for the wind. i can teach you to shape it. |
| `meet.begin` | button | ui · norm |  | begin training |
| `meet.4` | caption | km · norm |  | i'll cut your kites to your breath. |
| `meet.core` | caption | km |  | kites with a knot open the fence line. the rest are extras. |
| `meet.toList` | button | ui |  | to the kite list |

### sizes

| id | place | by | data | text |
|---|---|---|---|---|
| `size.label` | label | ui · kw |  | kite size |
| `size.cut` | body | sign | size, seconds | medium size: an even kite lasts 9 seconds. |
| `size.slowerEven` | body | sign | size, seconds, own | an even kite at medium takes 9 seconds. your own breath took 5. slower than yours, and any size is fine. |
| `size.fallback` | caption | km |  | i'll start you on medium. i can recut any time. |
| `size.same` | caption | km · plan |  | a smaller kite is the same kite. |
| `size.option` | button | ui | size, seconds | full · 11 s a breath |
| `size.yours` | chip | ui |  | cut for you |
| `size.smaller` | button | ui · kw |  | smaller kite |
| `size.air` | body | sign · kw |  | short of air at any point? pick a smaller kite. |
| `size.any` | body | sign |  | every size earns the same. smaller costs nothing, at any moment. |
| `size.larger` | body | sign |  | a larger size is picked here, between rounds, and only by you. |
| `size.changed` | cue | sign | size | small size now. that kite is left out. |

### the kite list

| id | place | by | data | text |
|---|---|---|---|---|
| `list.levels` | button | ui · d8 |  | levels |
| `list.profile` | button | ui |  | profile |
| `list.core` | label | sign · d8 | next | earn these to open level 2 |
| `list.coreEnd` | label | sign |  | earn these to reach the ending |
| `list.optional` | label | sign |  | these open nothing. fly them when you like. |
| `list.knot.aria` | aria | ui |  | knotted: one of the kites that open the next level |
| `list.next` | chip | ui · d8 |  | next |
| `list.notYet` | chip | ui |  | not yet |
| `list.lockedRow` | chip | ui · d8 |  | locked |
| `list.earned` | chip | sign | date, size | earned 3 march · medium |
| `list.count` | chip | sign | count | 3 rounds |
| `list.three` | body | sign |  | three rounds flown on this one. the next kite is marked, and a smaller size is on the card. |
| `list.allEarned` | label | sign |  | every kite here is earned. any of them flies when you like. |

### a kite's card

| id | place | by | data | text |
|---|---|---|---|---|
| `card.fly` | button | ui · d8 |  | fly this one |
| `card.back` | button | ui · d8 |  | back to the list |
| `card.rule` | label | sign · d8 |  | four of five in one round |
| `card.six` | body | sign |  | a round is six kites. it uses one of the six rounds in a day. |
| `card.inNumbers` | button | ui |  | the rule in numbers |
| `card.shortRest` | body | sign |  | with a short rest at each end: a moment still at the top, and at the bottom. |
| `card.begun` | body | sign |  | a round counts as one of the six once it is begun, finished or not. |
| `card.numbers` | label | sign · kw | plan | in 4 · pause 0.5 · out 6 · rest 0.5 |
| `card.whole` | label | sign | plan | 11 seconds a breath |
| `card.small` | body | sign · kw |  | small breaths are fine. it's the timing. |
| `card.half` | body | sign · d8 |  | half again as long is enough. |
| `card.limits` | body | sign |  | nothing is earned by a breath under 4 seconds, or by any hold over 4. |
| `card.noBead` | body | sign |  | no bead and no plan. go at your own pace. |
| `card.plan` | body | sign |  | six kites with the bead. a side is stitched when it lands on the plan. |
| `card.hidden` | body | sign |  | six kites with the bead, behind the sheet. you call each one before it is shown. |
| `card.heart` | body | sign |  | the bead goes round once. then six kites without it. the plan returns after each. |
| `card.ranks` | body | sign · d8 |  | each successful round adds one. ranks: novice 1, apprentice 3, adept 10, expert 25, veteran 50, master 100, grandmaster 1,000. |
| `card.nextRank` | label | sign · d8 | more, rank | 7 more for adept |
| `row.own.skill` | label | sign · d8 |  | kites flown breathing as you like |
| `row.own.card` | body | sign |  | no rule. a round with four finished kites, at 3 seconds a breath or more, earns it. |
| `row.own.free` | body | sign |  | this one uses none of the six rounds in a day. |
| `row.even.skill` | label | sign · d8 |  | an in-breath and an out-breath the same length |
| `row.even.card` | body | sign |  | the same means within 0.6 seconds, or a fifth of the longer one if that is more. |
| `row.slow.skill` | label | sign · d8 | seconds | one whole breath lasting 8 seconds or more |
| `row.slow.card` | body | sign |  | any shape. the rest and the pause count toward the whole. |
| `row.slow.top` | body | sign |  | a whole breath over 15 seconds is not counted. longer adds nothing. |
| `row.longTail.skill` | label | sign · d8 |  | an out-breath longer than the in-breath |
| `row.longTail.card` | body | sign |  | longer means 1.5 times as long, and at least 1 second more. |
| `row.tallTop.skill` | label | sign · d8 |  | an in-breath longer than the out-breath |
| `row.tallTop.card` | body | sign |  | longer means 1.5 times as long, and at least 1 second more. |
| `row.rightWing.skill` | label | sign · d8 |  | a pause at the top longer than the rest at the bottom |
| `row.rightWing.card` | body | sign |  | longer means 1.5 times as long, and 1 second more. a pause over 4 seconds earns nothing. |
| `row.leftWing.skill` | label | sign · d8 |  | a rest at the bottom longer than the pause at the top |
| `row.leftWing.card` | body | sign |  | longer means 1.5 times as long, and 1 second more. a rest over 4 seconds earns nothing. |
| `row.square.skill` | label | sign · d8 |  | all four parts the same length |
| `row.square.card` | body | sign |  | each part 2 to 4 seconds. the pause and the rest are soft, not a clamped hold. |
| `row.matched.skill` | label | sign · d8 |  | each kite the same as the one before |
| `row.matched.card` | body | sign |  | the first kite sets the shape and is left out. the next five are compared. |
| `row.changing.skill` | label | sign · d8 |  | the plan changes on every kite |
| `row.changing.card` | body | sign |  | even kite, long tail and square sail, never the same twice running. |
| `row.changing.locked` | label | sign |  | opens when even kite, long tail and square sail are earned here |
| `row.lastFlight.skill` | label | sign |  | no bead, and no kite to see |
| `row.lastFlight.card` | body | sign |  | the bead goes round once. then six kites behind the sheet, each one called. |
| `row.lastFlight.choose` | label | sign |  | which plan? the choice is yours. |
| `row.lastFlight.locked` | label | sign |  | opens when the first three kites here are earned |
| `row.wind.skill` | label | sign |  | six kites, a plan each, new every day |
| `row.heartDay.skill` | label | sign |  | one plan from memory, picked by the date |

### level 1: the shed yard

| id | place | by | data | text |
|---|---|---|---|---|
| `l1.say` | caption | km | seed (6) | four spars, four parts. the paper only shows what you did. |
| `l1.fact` | fact | sign | row, kite, size | in 4.1 s · out 4.4 s · 0.3 s apart / even kite: up to 0.9 s apart |

### the end of a round

| id | place | by | data | text |
|---|---|---|---|---|
| `recap.title` | title | sign |  | the round |
| `recap.plan` | body | sign | k, s | 4 of 6 kites lay on the plan, all four sides. |
| `recap.shape` | say | km | row, kite, size | your in-breaths ran about 3.0 seconds, your out-breaths 4.0. the even kite wants them within 0.8. |
| `recap.each` | label | sign |  | each kite is laid against the shape on its own. |
| `recap.fine` | caption | km |  | some shapes take a few rounds. the next one is open either way. |
| `recap.left` | body | sign | n | 1 let go and left out. |
| `recap.early` | body | sign | n | the round ended at kite 3. |
| `recap.own` | body | sign | median | six kites, your own way. a typical breath took 4.9 seconds. |
| `recap.ownQuick` | body | sign | median | a typical breath took 2.6 seconds. three seconds a breath earns this kite. |
| `recap.ownFew` | body | sign | n | 3 kites were finished. four finished kites earn this one. |
| `recap.typical` | body | sign · kw | rest, in, pause, out | your typical kite: in 4.1 · pause 0.6 · out 4.4 · rest 0.8 s. |
| `recap.noStamp` | label | sign |  | there is no stamp to earn in this one. |
| `recap.saved` | label | sign |  | your kites are still saved. |
| `recap.stamp` | chip | sign | row, n | long tail · earned at kite 5 |
| `recap.count` | chip | sign | row, count | even kite · 4 rounds |
| `recap.rank` | chip | sign · d8 | row, rank | tall top: adept |
| `recap.explore` | chip | sign | count | your own kite · 7 rounds |
| `recap.exploreRank` | chip | sign · norm | rank | exploration apprentice |
| `recap.next` | button | ui |  | next |
| `recap.toList` | button | ui |  | to the kite list |
| `recap.finish` | button | ui · d8 |  | finish for today |
| `earn.km` | caption | km | row, seed (4) | long tail: stamped. i'll hang it on the hill line. |
| `break.1` | body | sign · kw |  | round's done. a 20-second break: breathe your own way. no need to press anything. |
| `break.first` | body | sign |  | first, 20 seconds of breathing normally. |
| `break.count` | chip | ui | seconds | 12 |
| `break.ready` | label | sign · kw |  | ready when you are. stay as long as you like. |
| `break.km` | caption | km | seed (5) | i'm restringing an old one. no hurry. |
| `break.bk` | caption | bk | seed (3) | twenty seconds. i count them. you needn't. |
| `break.fc` | caption | fc | seed (3) | i'm writing that round up. where did i put the pencil. |
| `break.op` | caption | op | seed (3) | changing the reel. twenty seconds of static. |

### the rest of the first session

| id | place | by | data | text |
|---|---|---|---|---|
| `s1.next` | label | sign | row | next: slow kite |
| `s1.goOn` | button | ui |  | go on |
| `s1.finish` | button | ui · d8 |  | finish for today |
| `s1.guided.1` | caption | km |  | hear that? bells, down from the fence line. |
| `s1.guided.1quiet` | caption | km |  | see that figure up at the fence? there are bells on that line. |
| `s1.guided.2` | caption | km |  | the pencil outline is a plan. the bead walks its four sides. |
| `s1.guided.3` | caption | km |  | lay your kite over it. this round is for practice. |
| `s1.guided.title` | title | sign |  | one round with a plan |
| `s1.guided.card` | body | sign |  | six even kites with the bead, for practice. there is no stamp to earn. |
| `s1.last.1` | caption | km |  | i've put the plan away. one more kite, any shape you like. |
| `s1.last.title` | title | sign |  | one kite on your own |
| `s1.close.1` | caption | km | kites | 25 kites went up from this yard today. |
| `s1.close.2` | caption | km |  | they're on the line now. paper keeps overnight. |
| `s1.close.kept` | body | sign |  | your kites are kept in this browser only. a phone can clear them. |
| `s1.close.3` | caption | km |  | that figure up at the fence rings the bells. |
| `s1.close.done` | button | ui |  | done for today |
| `s1.close.home` | button | ui |  | stay on the hill |

### keep your kites?

| id | place | by | data | text |
|---|---|---|---|---|
| `keep.ask` | title | sign · plan |  | keep your kites? |
| `keep.why` | body | sign |  | an account keeps them, on this device and any other. |
| `keep.guest` | body | sign |  | without one they live in this browser only. an iphone clears them after seven days without a visit. |
| `keep.backups` | body | sign |  | if you delete your account, backup copies clear in time, not at once. |
| `keep.owner` | body | sign |  | nobody reads your records as routine. the site's owner could look by hand. |
| `keep.yes` | button | ui |  | keep them |
| `keep.no` | button | ui |  | not now |
| `keep.later` | label | sign |  | the offer stays in your profile. |
| `keep.email` | label | ui |  | email |
| `keep.password` | label | ui |  | password |
| `keep.passwordHint` | label | sign |  | 8 characters or more |
| `keep.age` | label | ui |  | i am 16 or older |
| `keep.terms` | label | ui |  | i accept the terms |
| `keep.readTerms` | button | ui |  | read the terms |
| `keep.make` | button | ui |  | make my account |
| `keep.err.email` | label | sign |  | that does not read as an email address. |
| `keep.err.password` | label | sign |  | the password needs 8 characters or more. |
| `keep.err.boxes` | label | sign |  | both boxes need a tick. |
| `keep.err.taken` | label | sign |  | that email has an account already. |
| `keep.err.net` | label | sign |  | that did not go through. your kites are still here. |
| `keep.sent` | body | sign | email | a link is on its way to you@example.org. open it to confirm. |
| `keep.moved` | body | sign | kites | 31 kites from this device are in your account now. |
| `keep.signIn` | button | ui |  | sign in |
| `keep.forgot` | button | ui |  | send a new password link |
| `keep.signInFail` | label | sign |  | that email and password do not match an account. |
| `keep.notOpenYet` | body | sign |  | accounts are not open yet. |
| `keep.textInstead` | body | sign |  | for now your kites travel as text: copy them here, then put them back on another device. |

### the reminder question

| id | place | by | data | text |
|---|---|---|---|---|
| `remind.ask` | caption | km · norm |  | would you like me to send you a reminder to practise? |
| `remind.none` | button | ui · norm |  | no reminders |
| `remind.weekly` | button | ui · norm |  | once a week |
| `remind.alternate` | button | ui · norm |  | every other day |
| `remind.daily` | button | ui · norm |  | every day |
| `remind.change` | label | sign · d8 |  | you can change this any time in your profile. |
| `remind.when` | caption | km · plan |  | when would this fit your day? |
| `remind.morning` | button | ui |  | morning |
| `remind.midday` | button | ui |  | midday |
| `remind.afternoon` | button | ui |  | mid-afternoon |
| `remind.evening` | button | ui |  | evening |
| `remind.hour` | label | ui |  | or pick the hour |
| `remind.set` | label | sign | often, hour | set: once a week, around 3 pm. |
| `remind.what` | label | sign |  | one short email. it never counts days. |

### home

| id | place | by | data | text |
|---|---|---|---|---|
| `home.fly` | button | ui · plan |  | fly today's kites |
| `home.calm` | button | ui · d8 |  | your calm kite |
| `home.lively` | button | ui · d8 |  | your lively kite |
| `home.picked` | label | sign |  | picked by you |
| `home.door` | label | ui |  | the shed door |
| `home.board` | label | ui |  | the forecaster's board |
| `home.wall` | label | ui |  | the wind chart |
| `home.line` | label | ui |  | the line of kites |
| `home.gate` | label | ui |  | the gate |
| `home.list` | label | ui · d8 |  | kite list |
| `home.hill` | chip | sign | count | 12 rounds on the hill |
| `home.hillRank` | chip | sign | rank | the hill: adept |
| `home.strip` | label | sign · d8 | days | kites flown on 3 of the last 7 days |
| `home.stripNone` | label | sign · d8 |  | the last 7 days |
| `home.next` | label | sign | steps | first up: your own kite and long tail |
| `home.sixLeft` | chip | sign | n | 4 of 6 rounds left today |
| `home.ownOnly` | label | sign |  | six rounds flown today. your own kite is open. |
| `home.km` | caption | km | seed (8) | door's open. i'm waxing string. |
| `home.own.1` | body | sign |  | first, your own kite: six breaths, any shape. |
| `home.own.skip` | button | ui |  | skip to the next kite |

### the day's limits

| id | place | by | data | text |
|---|---|---|---|---|
| `cap.six` | speech | km · norm |  | nicely done! that's enough striving for today, my friend. focused achievements are good! yet they must be balanced with open exploration, sensation, and play. remain here if you like, but use your remaining time to explore. there will be time for more achievements tomorrow. |
| `cap.own` | button | ui |  | fly my own kite |
| `cap.done` | button | ui · d8 |  | finish for today |
| `cap.minutes` | body | sign |  | that is 12 minutes of plan breathing today, the most in one day. the round ends here. |
| `blocked.six` | body | sign |  | today's six rounds are flown. your own kite is open. it adds to no count. |
| `blocked.minutes` | body | sign |  | today's 12 minutes of plan breathing are used. your own kite is open. |
| `blocked.unguarded` | body | sign |  | this browser is not letting windward keep anything, so only your own kite is open. |
| `blocked.unguarded.help` | body | sign |  | a private window, or a device with no room left, is often the cause. |
| `blocked.resting` | body | sign | minutes | you pressed “dizzy or short of air”. nothing flies for 7 more min. |
| `blocked.dizzy` | body | sign |  | you pressed “dizzy or short of air” today. plans and rules open tomorrow morning. |
| `blocked.ended` | body | sign |  | the ending closed today's rounds. your own kite and your flights are open. |
| `blocked.guided` | body | sign |  | the round with a plan is flown once, on the first day. level 2 has the bead. |
| `blocked.quickerTwo` | body | sign |  | two quicker rounds are flown today. two is the most in a day. |
| `blocked.quickerGap` | body | sign | minutes | a quicker round never follows a quicker one. this one opens in 7 min. |
| `blocked.quickerOff` | body | sign |  | quicker breaths are switched off since a dizzy press. your profile holds the switch. |
| `blocked.flights` | body | sign |  | today's two flights are flown, and the six rounds as well. |
| `blocked.twoRounds` | body | sign |  | two rounds do not fit in what is left of today. one round does. |
| `blocked.dailyBegun` | body | sign |  | today's round was begun once, and once is all. a new one is chalked tomorrow morning. |
| `blocked.dailyClosed` | body | sign |  | today's wind opens when level 2's four knotted kites are earned. |
| `blocked.half` | body | sign |  | the other half of the nine would pass today's six. it waits for another day. |
| `blocked.level` | body | sign | level, rows | level 2 opens when these are earned: tall top, square sail. |
| `blocked.row` | body | sign | row, rows | changing wind opens when these are earned: long tail, square sail. |
| `blocked.break` | label | sign | seconds | begin opens in 14 s |
| `blocked.tomorrow` | label | sign |  | the day turns tomorrow morning. |

### leaving and returning

| id | place | by | data | text |
|---|---|---|---|---|
| `away.clock` | body | sign |  | this device's clock has changed. what was flown under the old time counts as today's. |
| `away.elsewhere` | body | sign |  | windward is flying in another tab. this one goes on when that round is over. |
| `away.back` | body | sign |  | you were away, so that kite was let go and left out. |
| `away.late` | body | sign | n | that round closed while you were away. its 3 kites are kept. |
| `away.lateNone` | body | sign |  | that round closed while you were away, with no kite made yet. |
| `away.script` | body | sign | n | the first round starts over. the 2 kites you flew are kept. |

### level 1 closes

| id | place | by | data | text |
|---|---|---|---|---|
| `l1.close.1` | caption | km | row | square sail makes six knotted kites off this bench. |
| `l1.close.2` | caption | km |  | here's a spool, wound for your size. it's yours. |
| `l1.close.3` | caption | km |  | see the fence line? the bells you heard start there. |
| `l1.close.3quiet` | caption | km |  | see the fence line? the bells hang there. a plan comes with them. |
| `offer.open` | caption | sign · d8 | level | level 3 is open. stay here, or go on? |
| `offer.go` | button | ui · d8 | level | open level 3 |
| `offer.stay` | button | ui · d8 | level | stay in level 2 |
| `offer.ready` | button | ui · norm |  | i'm ready for the next level of my training |
| `offer.left` | body | sign | rows | still to earn here: tall top and square sail. |

### the levels, seen whole

| id | place | by | data | text |
|---|---|---|---|---|
| `level.title` | title | sign | level, place | level 2 · the fence line |
| `level.new.1` | label | sign · plan |  | shapes, at your own pace |
| `level.new.2` | label | sign · plan |  | a plan to follow and a moving bead |
| `level.new.nine` | label | sign · plan |  | nine breaths, and how each one leaves you |
| `level.new.3` | label | sign · plan |  | your kite is hidden; you say how close it was |
| `level.new.heart` | label | sign · plan |  | no bead, and one last flight with no kite either |
| `level.new.4` | label | sign · plan |  | keep flying while a voice plays |
| `level.new.5` | label | sign |  | listen, and keep flying |
| `level.complete` | chip | ui |  | complete |
| `level.open` | chip | ui |  | open |
| `level.locked` | chip | ui |  | locked |
| `level.why.2` | label | sign |  | opens with level 1's six knotted kites |
| `level.why.nine` | label | sign |  | opens with level 2's four knotted kites |
| `level.why.3` | label | sign |  | opens with level 2's four knotted kites |
| `level.why.heart` | label | sign |  | opens with level 3's four knotted kites |
| `level.why.4` | label | sign |  | opens the day after the ending |
| `level.why.5` | label | sign |  | opens with level 4's four knotted kites |
| `level.openIt` | button | ui · d8 | level | open level 3 |

### level 2: the fence line

| id | place | by | data | text |
|---|---|---|---|---|
| `l2.open.1` | caption | bk | seconds | your last round: about 9 seconds a kite. your own clock. |
| `l2.open.2` | caption | bk |  | here the bead keeps the clock. four bells, four turns. |
| `l2.open.3` | caption | bk · plan |  | i ring the plan. i don't ring you. |
| `l2.begin` | button | ui |  | begin |
| `l2.say` | caption | bk | seed (6) | the bead leads. follow at your own lag. |
| `fit.fact` | fact | sign | kite, plan | rest 0.8 · in 4.1 · pause 0.6 · out 4.4 / plan 0.5 · 5.0 · 0.5 · 5.0 |
| `fit.sides` | chip | sign | n | 3 of 4 sides stitched |
| `fit.aria` | aria | ui | sides | stitched: in, pause, out |
| `earn.bk` | caption | bk | row, seed (3) | square sail. four of five on the bell. stamped. |
| `l2.close.1` | caption | bk | k | 5 of that six, inside the bells on every side. |
| `l2.close.2` | caption | bk |  | take the hand bell. the low one. it rings the rest. |
| `l2.close.3` | caption | bk |  | the hut with the board is next. they cover the kite there. |

### today's wind

| id | place | by | data | text |
|---|---|---|---|---|
| `wind.title` | title | sign · plan |  | today's wind |
| `wind.card` | body | sign |  | six kites, a plan for each. drawn from the date, out of the plans you have earned. |
| `wind.plans` | body | sign | plans | today: square sail, left wing, even, left wing, long tail and tall top. |
| `wind.once` | label | sign |  | begun once a day. it uses one of the six. |
| `wind.fc` | caption | fc | seed (5) | i chalked today up at four. i'd guessed square sail first. |
| `wind.flown` | label | sign |  | flown for today. the next is chalked tomorrow morning. |
| `wind.heart.title` | title | sign |  | by heart of the day |
| `wind.heart.card` | body | sign | row | today: long tail. the bead goes round once, then six kites without it. |
| `wind.kite` | chip | sign | n, row | kite 2: left wing |

### the nine breaths: the weather hut

| id | place | by | data | text |
|---|---|---|---|---|
| `offer.nine.1` | caption | fc |  | two doors today. nine breaths to fly and mark, or level 3. |
| `offer.nine.2` | caption | fc |  | i'd forecast which you'll pick. i'd lose. |
| `offer.nine.go` | button | ui |  | fly the nine breaths |
| `offer.nine.stay` | button | ui |  | go on with level 3 |
| `offer.nine.later` | label | sign |  | the nine breaths stay on the wind chart. |
| `nine.open.1` | caption | fc |  | this is the weather hut. the board and the book are mine. |
| `nine.open.2` | caption | fc |  | nine breaths. you fly, you mark the line, i write it down. |
| `nine.open.3` | caption | fc |  | i won't forecast how any of them leaves you. i'd only be guessing. |
| `nine.begin` | button | ui |  | begin |
| `nine.title` | title | sign |  | the nine breaths |
| `nine.card.1` | body | sign · d8 |  | nine breaths: three shapes, each at three paces. |
| `nine.card.2` | body | sign · d8 |  | after each one, say how you feel. |
| `nine.card.3` | body | sign · d8 |  | there is no right answer. some may change nothing. |
| `nine.halfA` | body | sign |  | today: your own kite, then five of the nine. the other four need another day. |
| `nine.halfB` | body | sign | n | today: your own kite, then the 4 that are left. |
| `nine.own` | body | sign |  | your own kite comes first, with the same two lines. it sets your pace. |
| `nine.cell` | title | sign · d8 | shape, pace | long tail · slower |
| `nine.numbers` | label | sign · kw | plan | in 3.2 · pause 0.5 · out 4.8 · rest 0.5 |
| `nine.place` | chip | sign | n | 4 of 9 |
| `nine.quicker.numbers` | body | sign | plan, own | this one takes 5.0 seconds a breath. your own took 7.6. |
| `nine.slower.numbers` | body | sign | plan, own | this one takes 9.5 seconds a breath. your own took 7.6. |
| `nine.quicker.1` | body | sign · d8 |  | this one is a little quicker than your own breath. |
| `nine.quicker.2` | body | sign · d8 |  | keep the breaths small. |
| `nine.quicker.cue` | cue | sign · d8 |  | small breaths. it's the timing. |
| `nine.aside` | button | ui |  | set this one aside |
| `nine.asideNote` | label | sign |  | set aside counts as done. nothing is lost. |
| `nine.shortDone` | body | sign |  | three breaths ran under 3.5 seconds, so this one is set aside. it counts as done. |
| `nine.wait` | body | sign |  | the quicker one moves to the end. a quicker round never follows a quicker one. |
| `nine.halfDone` | body | sign | left | 4 of the nine are left. they wait on the wind chart. |
| `nine.done` | caption | fc |  | that's all nine in the book. every mark in it is yours. |

### the two lines

| id | place | by | data | text |
|---|---|---|---|---|
| `rate.ask` | title | sign · d8 |  | right now i feel |
| `rate.tense` | label | ui · norm |  | tense |
| `rate.relaxed` | label | ui · norm |  | relaxed |
| `rate.drowsy` | label | ui · norm |  | drowsy |
| `rate.alert` | label | ui · norm |  | alert |
| `rate.private` | label | sign |  | kept in this browser only. |
| `rate.how` | label | sign |  | tap anywhere on the line. |
| `rate.skip` | button | ui · d8 |  | prefer not to answer |
| `rate.line.aria` | aria | ui | low, high | a line from tense to relaxed. tap it, or use the arrow keys, to place your mark. |
| `rate.both.aria` | aria | ui | low, high, before, after | your two marks on the line from tense to relaxed: before at 40, after at 55, out of 100. |
| `rate.before` | label | ui |  | before |
| `rate.after` | label | ui |  | after |

### the picks

| id | place | by | data | text |
|---|---|---|---|---|
| `pick.1` | body | sign · d8 |  | these are your own ratings. |
| `pick.calm` | body | sign · d8 |  | which would you call your calm breath? any of them, or none. |
| `pick.shape` | title | sign |  | first, the shape |
| `pick.pace` | title | sign | shape | long tail: now the pace |
| `pick.lively` | body | sign |  | and which your lively breath? any of them, or none. |
| `pick.chance` | body | sign |  | one round each. a small difference may be chance. |
| `pick.3` | body | sign · d8 |  | it may be a different one on another day. |
| `pick.none` | button | ui · d8 |  | none of these |
| `pick.fc` | caption | fc · plan |  | these are your own readings. i only keep the book. |
| `pick.kept` | body | sign | shape, pace, which | long tail · slower is tied at the gate as your calm kite. |
| `pick.change` | label | sign |  | either pick is changed on the wind chart, any time. |

### the wind chart

| id | place | by | data | text |
|---|---|---|---|---|
| `chart.title` | title | sign · plan |  | the wind chart |
| `chart.lines` | body | sign |  | each breath has two lines: |
| `chart.what` | body | sign |  | your marks, before and after, as you made them. the chart adds nothing up. |
| `chart.empty` | body | sign |  | nothing is marked yet. the nine breaths fill it. |
| `chart.notFlown` | chip | ui |  | not yet flown |
| `chart.flown` | chip | ui · d8 |  | flown |
| `chart.earned` | chip | ui · d8 |  | earned |
| `chart.aside` | chip | ui · d8 |  | set aside |
| `chart.rated` | chip | sign | n | marked 3 times |
| `chart.pair` | label | sign | date, part, source, rounds | 3 march, afternoon · a flight · one round |
| `chart.pass` | label | ui | k | pass 2 |
| `chart.flight` | label | ui |  | a flight |
| `chart.ownRow` | label | ui |  | your own kite |
| `chart.calmMark` | chip | ui · d8 |  | your calm kite |
| `chart.livelyMark` | chip | ui · d8 |  | your lively kite |
| `chart.setCalm` | button | ui |  | make this my calm kite |
| `chart.setLively` | button | ui |  | make this my lively kite |
| `chart.unset` | button | ui |  | untie it |
| `chart.more` | button | ui |  | fly the nine once more |
| `chart.moreNote` | label | sign |  | a new pass adds marks beside the old ones. nothing is replaced. |
| `chart.goOn` | button | ui |  | go on with the nine |
| `chart.cell.aria` | aria | ui | shape, pace, state, n | long tail · slower: flown, marked 2 times |

### a calm or lively flight

| id | place | by | data | text |
|---|---|---|---|---|
| `flight.title` | title | sign · d8 | which | your lively kite |
| `flight.what` | body | sign |  | six kites with the bead. stitches show, and there is no stamp to earn. |
| `flight.mark` | label | sign |  | mark the line if you like, or just begin. |
| `flight.one` | button | ui |  | one round |
| `flight.two` | button | ui |  | two rounds |
| `flight.twoNote` | label | sign | seconds | two rounds run together: twelve kites, about 108 seconds. |
| `flight.quickerOne` | label | sign |  | a quicker kite flies one round at a time. |
| `flight.swap` | body | sign | shape | quicker rounds: two a day, never one after another. this is long tail at your pace. |
| `flight.swapOff` | body | sign | shape | quicker breaths are switched off. this is even kite at your pace. |
| `flight.uses` | label | sign |  | today's two flights are flown. this one uses one of the six. |
| `flight.done` | body | sign |  | flown. your two marks are on the wind chart. |
| `flight.doneBare` | body | sign |  | flown. |

### level 3: the weather hut

| id | place | by | data | text |
|---|---|---|---|---|
| `l3.open.1` | caption | fc | k | 5 of your last six lay on the plan. you saw each land. |
| `l3.open.2` | caption | fc |  | here a sheet covers the kite. you call it first, 1 to 6. |
| `l3.open.3` | caption | fc |  | i called rain for tuesday. it stayed dry. now it's your call. |
| `l3.begin` | button | ui |  | begin |
| `call.hidden` | chip | sign |  | your kite is behind the sheet |
| `call.ask` | title | sign · mock |  | how close was that kite to the plan? |
| `call.low` | label | ui · mock |  | not close at all |
| `call.high` | label | ui |  | very close |
| `call.six` | label | sign |  | 6 means all four sides. |
| `call.n` | button | ui | n | 4 |
| `call.n.aria` | aria | ui | n | 4, on a line from 1, not close at all, to 6, very close |
| `call.easy` | cue | sign |  | breathe normally while you choose. |
| `call.reveal` | caption | fc | r, n | you said 5 · 3 sides |
| `call.free` | body | sign |  | calls earn nothing and cost nothing. only the kite is stamped. |
| `call.under` | label | ui | r, sides | you said 5 · 4 sides |
| `l3.say` | caption | fc | seed (6) | say the number first. then we lift the sheet. |
| `earn.fc` | caption | fc | row, seed (3) | even kite, from under the sheet. i've entered it in ink. |
| `l3.close.1` | caption | fc |  | you called every kite before the sheet came off. i only lift it. |
| `l3.close.2` | caption | fc |  | this page of the log is yours. your calls, beside my forecasts. |
| `l3.close.3` | caption | fc |  | the ridge is above us. i never know what the wind does there. |

### by heart: the ridge

| id | place | by | data | text |
|---|---|---|---|---|
| `heart.open.1` | caption | bk |  | once round with the bell. then i set it down. |
| `heart.open.2` | caption | fc |  | one look at the plan. after that i've nothing to read from. |
| `heart.open.3` | caption | km |  | the plan stays pinned to the wall. the kite goes up without it. |
| `heart.begin` | button | ui |  | begin |
| `watch.title` | title | sign |  | watch once |
| `watch.1` | body | sign |  | the bead goes round the plan one time. breathe normally while you watch. |
| `watch.2` | body | sign |  | then the bead and the plan are taken away. |
| `watch.go` | button | ui |  | watch the bead |
| `watch.now` | chip | ui |  | watching |
| `watch.resize` | cue | sign |  | new size, new numbers. one more look. |
| `watch.after` | cue | sign |  | the plan is back until your next kite. |
| `heart.say` | caption | km | seed (3) | the wall's behind you. the plan is still on it. |
| `earn.heart` | caption | km | row, seed (2) | square sail, with the plan still on the wall. stamped. |
| `heart.last.1` | caption | fc |  | the last flight. no bead, no kite to see. i'll hold the sheet. |
| `heart.last.2` | caption | km |  | three plans on the wall. take whichever one you like. |

### the ending

| id | place | by | data | text |
|---|---|---|---|---|
| `end.1` | caption | bk |  | that's the bell down. it only ever rang the plan. |
| `end.2` | caption | fc |  | the sheet comes off. every call in the book is yours. |
| `end.3` | caption | km · plan |  | you don't need the wall for this one. |
| `end.4` | caption | km | kites | 18 kites on the line. every one was cut to your breath. |
| `end.day` | body | sign |  | that closes today's rounds. your own kite and your flights stay open. |
| `end.tomorrow` | body | sign |  | tomorrow the board carries a round for the day, and every kite on the list still flies. |
| `end.mast.aria` | aria | ui |  | on the next rise, a mast. one window is lit. |
| `end.done` | button | ui |  | done for today |
| `end.stay` | button | ui |  | stay on the ridge |

### the day after

| id | place | by | data | text |
|---|---|---|---|---|
| `after.turns` | body | sign |  | the board takes turns now: today's wind one day, one plan by heart the next. |
| `after.list` | body | sign |  | the knotted kites are all earned. any kite on the list flies when you like. |
| `after.mast` | body | sign |  | the relay hut. one window is lit. nothing opens there yet. |
| `after.km` | caption | km | seed (3) | same bench, same paper. pick any plan off the wall. |

### levels 4 and 5: the relay hut

| id | place | by | data | text |
|---|---|---|---|---|
| `relay.window` | body | sign |  | the relay hut. the window is lit and the door is open. |
| `relay.meet.1` | caption | op |  | your last kites went up in quiet. up here the set stays on. |
| `relay.meet.2` | caption | op |  | a voice talks on every kite. nobody will ask you about it. |
| `relay.meet.3` | caption | op · plan |  | that's somebody else's day coming through. let it pass. |
| `relay.begin` | button | ui |  | begin |
| `relay.card4` | body | sign |  | six kites behind the sheet, as in level 3, while a voice talks. the plan is the only thing to follow. |
| `relay.voice.choose` | caption | op |  | two voices on this set. press one to hear it, and keep whichever. |
| `relay.voice.one` | button | ui |  | voice one |
| `relay.voice.two` | button | ui |  | voice two |
| `relay.voice.note` | label | sign |  | the voice is changed in your profile, any time. |
| `relay.words.instead` | button | ui |  | show the words instead |
| `relay.words.with` | button | ui |  | show the words as well |
| `relay.words.off` | button | ui |  | voice only |
| `relay.words.label` | label | ui |  | the words |
| `relay.words.note` | label | sign |  | with words or with a voice, it is the same level. |
| `relay.soundOff` | label | sign |  | sound is off, so the words are shown. |
| `relay.noSound` | cue | sign |  | the sound did not load. the words are shown. |
| `relay.lamp.aria` | aria | ui |  | the lamp on the set is lit: a voice is talking. |
| `relay.stillTalking` | cue | sign |  | the voice is finishing. |
| `relay.dial.label` | label | ui |  | the dial |
| `relay.dial.fair` | button | ui |  | fair weather |
| `relay.dial.all` | button | ui |  | all weather |
| `relay.dial.fairNote` | label | sign |  | fair weather: every voice is pleasant or plain. |
| `relay.dial.on.ask` | title | sign |  | turn on all weather? |
| `relay.dial.on.1` | body | sign |  | about one voice in three tells of an ordinary day going badly: a cancelled ticket, a burnt loaf, a rude shop assistant. |
| `relay.dial.on.2` | body | sign |  | nobody is hurt in any of them. |
| `relay.dial.on.3` | body | sign |  | it turns off with one press at any time, in the middle of a round too. |
| `relay.dial.on.yes` | button | ui |  | turn it on |
| `relay.dial.on.no` | button | ui |  | leave it as it is |
| `relay.dial.on.next` | label | sign |  | on from your next round. |
| `relay.dial.off` | button | ui |  | all weather off |
| `relay.dial.off.done` | label | sign |  | off now. the voices left in this round are pleasant or plain. |
| `relay.fell` | caption | op | start, end | the voice came in on your rest and ran out in your out-breath. |
| `relay.fell.turn` | caption | op |  | it was still talking when you turned at the top. |
| `relay.fell.both` | caption | op |  | it talked straight through both your turns. |
| `relay.fell.cut` | caption | op |  | you were done before it was. i faded it. |
| `relay.say` | caption | op | seed (6) | the radio stays on up here. you get used to it. |
| `relay.level4.close.1` | caption | op | n | 42 voices so far. each one came in before your in-breath was done. |
| `relay.level4.close.2` | caption | op |  | here's a pad of message slips. blank, for the moment. |
| `relay.level4.close.3` | caption | op |  | same hut, same chair. next you take the message down. |
| `relay.level5.meet.1` | caption | op | n | 42 voices have gone by you. now one of them is for you. |
| `relay.level5.meet.2` | caption | op |  | one story. a piece of it comes in on each kite. |
| `relay.level5.meet.3` | caption | op |  | one question after the sixth. two jobs. the breath is in your hands. |
| `relay.card5` | body | sign |  | six kites behind the sheet, and a story to follow. the stamp waits for your answer. |
| `relay.programme.serial` | button | ui |  | the story |
| `relay.programme.frames` | button | ui |  | six scenes |
| `relay.programme.serialNote` | label | sign |  | the story: one question after the sixth kite. |
| `relay.programme.framesNote` | label | sign |  | six scenes: one question on each, after the round. |
| `relay.episode` | label | sign | title | tonight: the piano |
| `relay.held` | chip | sign |  | held for the answer |
| `relay.held.aria` | aria | ui | n | kite 5: it fit, and its mark waits for the answer |
| `relay.ask.story` | title | sign |  | about the story |
| `relay.ask.scene` | title | sign | n, of | about the voices · 2 of 6 |
| `relay.ask.notCaught` | button | ui |  | i didn't catch it |
| `relay.ask.said` | label | sign |  | what was said: |
| `relay.ask.easy` | cue | sign |  | no hurry. breathe normally. |
| `relay.lost` | label | sign |  | what was being said when the kite stopped: |
| `relay.waiting` | body | sign |  | a question is waiting from an earlier round. answering it uses nothing. |
| `relay.waiting.go` | button | ui |  | answer it now |
| `relay.answers` | body | sign | k, n | 5 of 6 answers matched what was said. |
| `relay.logLine` | label | sign | line | in the log: a piano came aboard with no owner. |
| `relay.log.title` | title | sign |  | the log book |
| `relay.log.note` | body | sign |  | every episode you have heard to its end. reading and playing here use nothing and count for nothing. |
| `relay.log.empty` | body | sign |  | nothing is logged yet. the first episode is heard in level 5. |
| `relay.log.read` | button | ui |  | read it |
| `relay.log.play` | button | ui |  | play it |
| `relay.log.stop` | button | ui |  | stop playing |
| `relay.log.open` | button | ui |  | the log book |
| `relay.done.1` | caption | op | n | 6 episodes are in the log. you took each one down mid-breath. |
| `relay.done.2` | caption | op |  | the log book's yours. i've a spare under the desk. |
| `relay.done.3` | caption | op |  | i'll keep the line open. somebody always calls. |
| `earn.op` | caption | op | row, seed (2) | long tail, with the set switched on. logged. |

### profile

| id | place | by | data | text |
|---|---|---|---|---|
| `profile.title` | title | sign |  | profile |
| `profile.guest` | body | sign |  | you are flying as a guest. your kites live in this browser only. |
| `profile.guestWarn` | body | sign |  | a browser can clear them. an iphone does after seven days without a visit. |
| `profile.keep` | button | ui |  | keep my kites |
| `profile.account` | label | sign | email | signed in as you@example.org |
| `profile.signOut` | button | ui |  | sign out |
| `profile.achievements` | title | sign |  | every kite |
| `profile.col.kite` | label | ui |  | kite |
| `profile.col.rounds` | label | ui |  | rounds |
| `profile.col.rank` | label | ui |  | rank |
| `profile.row` | label | sign | count | 0 rounds |
| `profile.explore` | label | sign | count, rank | your own kite · 12 rounds · exploration adept |
| `profile.hill` | label | sign | count, rank | the whole hill · 40 rounds · expert |
| `profile.ranks` | body | sign · d8 |  | each successful round adds one. ranks: novice 1, apprentice 3, adept 10, expert 25, veteran 50, master 100, grandmaster 1,000. |
| `profile.nineRow` | label | sign |  | the nine breaths take no rounds and no ranks. |
| `profile.size` | body | sign | size | your kites are cut medium. the size is changed on any kite's card. |
| `profile.quicker.off` | body | sign | date | quicker breaths are switched off, since a dizzy press on 3 march. |
| `profile.quicker.on` | button | ui |  | switch quicker breaths on |
| `profile.quicker.wait` | label | sign |  | the switch opens tomorrow. |
| `profile.quicker.limits` | label | sign |  | two quicker rounds a day at most, never one after another. |
| `profile.reminders` | title | sign |  | reminders |
| `profile.reminders.guest` | label | sign |  | reminders go by email, so they need an account. |
| `profile.records` | title | sign |  | your records |
| `profile.export` | button | ui |  | copy my records |
| `profile.exported` | label | sign |  | copied. every kite, mark and call is in it. |
| `profile.delete` | button | ui |  | delete everything |
| `profile.delete.ask` | title | sign |  | delete every kite and mark? |
| `profile.delete.what` | body | sign |  | this removes your kites, marks, calls and account. it cannot be undone. |
| `profile.delete.yes` | button | ui |  | delete everything |
| `profile.delete.no` | button | ui |  | leave them be |
| `profile.deleted` | body | sign |  | deleted. nothing of yours is kept. |
| `profile.research` | label | ui |  | let the lab use my game records in research |
| `profile.research.note` | body | sign |  | off unless you tick it. the game is the same either way. |
| `records.what` | body | sign |  | every kite, mark and call, as text you can copy out and put back. |
| `records.copyByHand` | body | sign |  | the copy was refused. select the text below and copy it by hand. |
| `records.restore` | button | ui |  | put records back |
| `records.pasteHere` | body | sign |  | paste the text you copied from windward. |
| `records.putBack` | button | ui |  | put them back |
| `records.added` | body | sign |  | put back. those kites are on this device now. |
| `records.addedNotSaved` | body | sign |  | read, but this browser would not save them. they last until the page closes. |
| `records.nothingNew` | body | sign |  | every record in that text is already here. |
| `records.unreadable` | body | sign |  | that text could not be read. nothing was changed. |
| `records.notKites` | body | sign |  | that text is not a set of windward records. nothing was changed. |
| `records.newer` | body | sign |  | those records come from a newer windward. load the page, then put them back. |
| `records.clearWhat` | body | sign |  | this removes every kite, mark and call from this device. it cannot be undone. |
| `records.notCleared` | body | sign |  | this browser would not delete them. nothing was removed. |
| `reminders.notYet` | body | sign |  | reminders are not open yet. these are the three choices to come. |
| `quicker.title` | title | sign |  | quicker breaths |

### settings

| id | place | by | data | text |
|---|---|---|---|---|
| `set.title` | title | sign |  | settings |
| `set.sound` | label | ui |  | sound |
| `set.bells.on` | button | ui · kw |  | bells on |
| `set.bells.off` | button | ui · kw |  | bells off |
| `set.bells.note` | label | sign |  | the bells ring the plan, never your kite. |
| `set.breeze` | label | ui |  | the breeze |
| `set.motion` | label | ui · kw |  | less motion |
| `set.control` | label | ui |  | how you press |
| `set.control.note` | label | sign |  | changed between rounds. every way earns the same. |
| `set.on` | button | ui |  | on |
| `set.off` | button | ui |  | off |

### the three emails

| id | place | by | data | text |
|---|---|---|---|---|
| `email.confirm.subject` | subject | sign |  | confirm your email for windward |
| `email.confirm.1` | mail | sign |  | someone made a windward account with this address. |
| `email.confirm.2` | mail | sign |  | if that was you, the button below confirms it. your kites are then kept in your account. |
| `email.confirm.button` | button | ui |  | confirm my email |
| `email.confirm.3` | mail | sign |  | if it was not you, do nothing. nothing more will be sent. |
| `email.remind.subject` | subject | km · norm |  | your kites are ready when you are. |
| `email.remind.1` | mail | km | seed (6) | the shed door is open and there's paper on the bench. |
| `email.remind.2` | mail | km · norm |  | your kites are ready when you are. |
| `email.remind.sign` | mail | km |  | the kite-maker |
| `email.remind.button` | button | ui |  | open windward |
| `email.remind.stop` | button | ui · d8 |  | stop these reminders |
| `email.remind.change` | button | ui |  | change how often |
| `email.stop.title` | title | sign |  | stop the reminders? |
| `email.stop.yes` | button | ui |  | stop them |
| `email.stop.done` | body | sign |  | stopped. no more reminders will be sent. your kites are untouched. |
| `email.renew.subject` | subject | km |  | your windward reminders stop here |
| `email.renew.1` | mail | km · plan |  | these reminders stop here unless you'd like them to go on. |
| `email.renew.2` | mail | sign |  | that is twelve weeks of them. to stop, do nothing at all. |
| `email.renew.button` | button | ui |  | go on with the reminders |
| `email.renew.done` | body | sign |  | set. reminders go on for another twelve weeks. |
| `email.foot` | mail | sign |  | sent because you asked for reminders in your windward profile. |

### everywhere

| id | place | by | data | text |
|---|---|---|---|---|
| `app.title` | title | ui |  | windward |
| `app.next` | button | ui |  | next |
| `app.back` | button | ui |  | back |
| `app.close` | button | ui |  | close |
| `app.skip` | button | ui |  | skip |
| `app.notNow` | button | ui |  | not now |
| `app.home` | button | ui |  | back to the hill |
| `app.wait` | label | sign |  | one moment. |
| `app.broken` | body | sign |  | this page did not load. your kites are still on this device. |
| `app.reload` | button | ui |  | load the page |
| `save.low` | body | sign |  | this device has little room left. everything so far is saved. “copy my records” in your profile keeps a copy. |
| `save.lost` | body | sign |  | on an earlier visit some kites could not be saved. what was saved is here. |
| `save.full` | body | sign |  | this browser's storage is full. new kites last until the page closes. |
| `save.blocked` | body | sign |  | this browser is not saving. your kites last until the page closes. |
| `save.conflict` | body | sign |  | two records had the same label. the one already here was kept, the other left out. your profile has “copy my records”. |
| `save.bad` | body | sign |  | one record could not be saved. the others are kept. |
| `save.damaged` | body | sign |  | some saved kites could not be read. the others are untouched. |
| `save.missing` | body | sign |  | some kites on this page are no longer on this device. something cleared them. your profile has “copy my records”. |
| `save.newer` | body | sign |  | some kites were saved by a newer windward. load the page to see them. |

### names

| id | place | by | data | text |
|---|---|---|---|---|
| `name.row.own` | label | ui · d8 |  | your own kite |
| `name.row.even` | label | ui · d8 |  | even kite |
| `name.row.slow` | label | ui · d8 |  | slow kite |
| `name.row.longTail` | label | ui · d8 |  | long tail |
| `name.row.tallTop` | label | ui · d8 |  | tall top |
| `name.row.rightWing` | label | ui · d8 |  | right wing |
| `name.row.leftWing` | label | ui · d8 |  | left wing |
| `name.row.square` | label | ui · d8 |  | square sail |
| `name.row.matched` | label | ui · d8 |  | matched set |
| `name.row.changing` | label | ui · d8 |  | changing wind |
| `name.row.lastFlight` | label | ui · plan |  | the last flight |
| `name.row.wind` | label | ui · plan |  | today's wind |
| `name.row.heartDay` | label | ui · plan |  | by heart of the day |
| `name.size.full` | label | ui |  | full |
| `name.size.medium` | label | ui |  | medium |
| `name.size.small` | label | ui |  | small |
| `name.part.rest` | label | ui · kw |  | rest |
| `name.part.in` | label | ui · kw |  | in |
| `name.part.pause` | label | ui · kw |  | pause |
| `name.part.out` | label | ui · kw |  | out |
| `name.breath.rest` | label | ui |  | rest |
| `name.breath.in` | label | ui |  | in-breath |
| `name.breath.pause` | label | ui |  | pause |
| `name.breath.out` | label | ui |  | out-breath |
| `name.pace.quicker` | label | ui · d8 |  | quicker |
| `name.pace.yours` | label | ui · d8 |  | your pace |
| `name.pace.slower` | label | ui · d8 |  | slower |
| `name.pace.middle` | chip | ui |  | middle |
| `name.rank.novice` | label | ui · norm |  | novice |
| `name.rank.apprentice` | label | ui · norm |  | apprentice |
| `name.rank.adept` | label | ui · norm |  | adept |
| `name.rank.expert` | label | ui · norm |  | expert |
| `name.rank.veteran` | label | ui · norm |  | veteran |
| `name.rank.master` | label | ui · norm |  | master |
| `name.rank.grandmaster` | label | ui · norm |  | grandmaster |
| `name.who.kitemaker` | label | ui · plan |  | the kite-maker |
| `name.who.bellkeeper` | label | ui · plan |  | the bell-keeper |
| `name.who.forecaster` | label | ui · plan |  | the forecaster |
| `name.who.operator` | label | ui · plan |  | the radio operator |
| `name.place.shed` | label | ui · plan |  | the shed yard |
| `name.place.fence` | label | ui · plan |  | the fence line |
| `name.place.hut` | label | ui · plan |  | the weather hut |
| `name.place.ridge` | label | ui · plan |  | the ridge |
| `name.place.relay` | label | ui · plan |  | the relay hut |
| `name.place.home` | label | ui · plan |  | the hill |
| `name.level.1` | label | ui |  | level 1 |
| `name.level.2` | label | ui |  | level 2 |
| `name.level.3` | label | ui |  | level 3 |
| `name.level.4` | label | ui |  | level 4 |
| `name.level.5` | label | ui |  | level 5 |
| `name.level.nine` | label | ui |  | the nine breaths |
| `name.level.heart` | label | ui |  | by heart |
| `name.daypart.morning` | label | ui |  | morning |
| `name.daypart.afternoon` | label | ui |  | afternoon |
| `name.daypart.evening` | label | ui |  | evening |
