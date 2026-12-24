# sound: every noise in the game

Made in code. No recordings, no packages. Import from `sound/index.js`.
**No person has heard any of this.** Levels and tone were set by measurement. To hear it: `/dev/windward-sounds`.

## Using it

```js
const sound = createSound()                // one for the whole game; close() when the page goes
sound.unlock()                             // from any press, as often as you like. Nothing sounds before it
sound.set({ on, bells, bed })              // three switches, any or all at once
sound.bed('fence')                         // shed | fence | hut | relay | ridge | home, or null
sound.play('pin')                          // a one-shot, now
sound.play('slide', { at: event.timeStamp })   // or heard at a moment, in event time
sound.play('flight', { parts })            // the kite that was made: only its outline is heard

if (mayRing(spec)) sound.ring(guideSchedule(row, size), beginAt)   // one kite's bells, all placed at begin
sound.quiet()                              // no more bells: stop, dizzy, size change, a kite let go
sound.breeze('in'); sound.breeze('out'); sound.breeze(null)        // while a button is held

sound.radio(true); sound.tune(); sound.radio(false)
const voice = createRadio({ context: sound.context, out: sound.voiceOut })   // listen/radio.js
if (voice.speak(cue, beginAt)) sound.under(beginAt + cue.startsAt, beginAt + cue.endsAt)
voice.fade(); sound.over()                 // cut short: everything comes back up

sound.stop()                               // silence, and forget the place and the radio
sound.state()                              // { started, running, hidden, sounding }
```

`ring` takes any `{ turns: [{ part, at, ms }], ms }`, so a wind or cell plan works the same way.

## Names

| Name | Plays when |
|---|---|
| `cut` `fold` `tear` | paper is cut, folded, or a strip comes away |
| `slide` | a card arrives or leaves |
| `pin` | something goes up on a wall |
| `stitch` | something is sewn that is sewn every time (see the rules) |
| `stamp` | a page is stamped. Adds one low bell if bells are on |
| `pencil` | a line is drawn |
| `traceDown` `traceUp` | a plan is laid over a kite, or taken off it |
| `flight` | any finished kite goes up, or drifts off |
| `string` | a kite is let out along its line |
| `radioSwitch` `radioTune` | played by `radio()` and `tune()` |
| `bell.in` `bell.pause` `bell.out` `bell.rest` | played by `ring()`. By hand only on a page about bells |

## Rules a screen keeps

- **Nothing sounds different because a breath fit.** `flight` is the same call for every kite, and there is no way to
  tell it about fit. Stitches drawn on the sides that fit are **silent** (Kitewright D32): `stitch` would count them aloud.
  The same goes for the reveal in level 3: `traceUp` or nothing, every time.
- **Bells follow the plan, never the player.** Nothing rings on begin. In, pause and out ring as they start; the low bell
  says the out-breath is over. `mayRing` is false for by heart, the last flight and level 1 (R40, R41).
- **While a kite is open** only bells, breeze, bed, carrier and voice sound. Paper waits until it closes. No music, ever.
- Sound never carries anything alone: whatever a bell says, the page shows as well.

## Levels

All in `levels.js`, as the loudest 400 ms in LUFS at full volume: voice -18, bells -28, stamp's bell -30, paper -37 to -40,
breeze -41, beds and carrier -45. Under a voice the bells drop 4 dB more and the rest 12.

## What it looks after

- **Time.** Bells are placed on the sound card's clock when begin is pressed, early by the card's own delay (Bluetooth
  included, where the browser reports it). A slow page cannot move them. A bell more than 80 ms late is left out.
  Each bell swells over 0.12 s, as Kitewright settled, so it is a soft edge and not a tick.
- **A call or an alarm.** Coming bells are taken off. The next press brings sound back, with only the bells not yet due.
  A card that says it runs and does not is replaced.
- **A hidden page.** Fades, stops the bells, sleeps. The bed is back when the page is.
- **The silent switch.** Obeyed: the switch wins and the player's own music keeps playing. `set({ throughSilent: true })`
  sounds anyway and stops their music. Only phones with `navigator.audioSession` (iOS 16.4 on) can be told either way.
- **Cost.** Paper and bells are worked out once, in spare moments after the first press, and kept. With nothing to play
  for about half a minute the card sleeps.

## Changing a sound

Paper is in `paper.js`, bells in `bells.js`, places in `beds.js`. Then, from the repo root:

```
node --test src/games/Windward/sound/sound.test.mjs
node src/games/Windward/sound/measure.mjs <folder>                 # renders everything to WAV and measures it
node src/games/Windward/sound/playthrough.mjs <page> <folder>      # presses the page's buttons and records it
```

Both open a muted browser. If a bed's level has moved, change its `trim`. Watch `swing`: a bed that rises and falls at the
speed of a breath could pull a breath along.
