# play: what a kite does once it is made

Three answers were built on the same six-kite round and can be watched at `/dev/windward-kites`. One is recommended, with one idea taken from a second. The recommended parts are packaged for the screens.

## The parts to use

```js
import { KiteAfter, RoundEnd, HomeSky, dayWind } from '../play'

const wind = dayWind(dayNumber)            // the same wind for everyone on the same day

const peg = { x: tie.x / w, y: tie.y / h, side: 1 }   // tie = layoutFor(place, w, h).ties[0], from look/scenes

<KiteAfter kites={finished} wind={wind} hour={hour} peg={peg} making={kiteIsOpen} from={{ x: 0.3, y: 0.6 }} />
<RoundEnd kites={sixKites} wind={wind} hour={hour} peg={peg} />
<HomeSky rounds={rounds} wind={wind} hour={hour} peg={peg} pegs={morePegs} />
```

Each one is a canvas that fills its parent, so the parent needs a size and `position: relative`. With `backdrop` off, which is the default, the canvas is clear and sits over a `Scene` from `look/`. Pass `backdrop` to get a stand-in hill and pegs; without it only kites, strings and tails are drawn, and the scene's own post is the peg.

| Part | When | What it takes | What it does |
|---|---|---|---|
| `KiteAfter` | through a round | `kites`: the finished kites so far, in order | The newest leaves `from` and climbs to its place in 2.8 s. The earlier ones go on flying. It takes no touch. |
| `RoundEnd` | after the sixth kite | `kites`: all six | The six fly. A finger dragged across the sky, or the left and right arrow keys, leans them. Each answers in its own time. |
| `HomeSky` | home | `rounds`: oldest first, each `{ id, kites }` | The last round flies whole. The five rounds before it send up one kite each, the middle of their six. The 12 before those are small far kites that move in half-second steps. |

- **A kite** is `{ rest, in, pause, out }` in whole milliseconds. A kite from `core/` works as it is. Nothing else on it is read.
- **Pass a new array** to `KiteAfter` when a kite is added. A kite already in the array when the part mounts is drawn aloft and does not launch again.
- **`making`** is true while a kite is open. The sky then moves at about a third of its usual sway.
- **`from`** is where the live kite sits, as shares of the box. `fromU` is its size in pixels per second of breath, if it differs from the default.
- **`quick`** (`KiteAfter`) makes the rise ease out only: the kite is half way to its place 0.6 s after it leaves, and still takes 2.8 s in all. Use it when the kite leaves from in front of the sheet the next one is made on.
- **`hour`** is one of `morning`, `noon`, `overcast`, `dusk`, `night`. The kites are the same at every hour. At night the strings and tail lines are cream.
- **`peg`** is where the kites tie on, as shares of the box: `{ x, y, side, room }`. `side` is 1 to lean right and -1 to lean left; left out, they lean to the side with more room. `room` is the share of the width they may use on that side when something stands in it. Without a peg the kites tie at 0.3 or 0.7 across and the wind picks the side.
- **`pegs`** (`HomeSky`) are up to five more points, for the one kite from each earlier round.
- **Scenery's ruling for each place:** shed leans right; fence right; hut left only; relay left with `room` about 0.4, clear of the mast; ridge right; home ties at `line.foot`. On home the scene can already draw a line of kites from `total`: use that or `HomeSky`, not both.
- **`still`** is read with look's `useStill()` unless given: `data-still` on `<html>`, or the phone's own setting. The still version is one fixed picture: kites appear in place and nothing sways.
- **`wind`** is `{ dir, strength, gust, phase }`. `dayWind(n)` makes one from a day number, and `windOf(seed)` from any seed.
- **`flightWord(traitsOf(kite))`** returns one of `square`, `hang`, `drift`, `tail`, `climb`, `steady`, `streamer`, if a screen wants a line about how a kite flies. The word is checked against seconds as well as shares, so it is true as a person would say it: `steady` means in and out alike and says nothing of pause or rest; `hang` and `drift` need a pause or rest of at least 1.5 s; `square` needs all four alike and none under 1.5 s; `tail` and `climb` mean that breath was the longer, beyond the engine's "alike". The flight itself still reads shares only. The lines on the prototype page are placeholders for the writer.

## How a kite flies

Flight follows from the kite's own proportions and the day's wind (`flight.js`). The same kite on the same day always flies the same way.

| Part of the breath | What it gives the kite |
|---|---|
| a longer out-breath than in-breath | a longer tail that swings more slowly |
| a longer in-breath than out-breath | a kite that flies higher and nods |
| a wider pause | a kite that hangs nearly still, and answers a pull slowly |
| a wider rest | a kite that wanders further from side to side |

Four rules sit under this, each with a test in `play.test.mjs`:

- **Flight reads shares, never seconds.** A small kite flies exactly as a full one of the same shape. Nothing in the sky rewards a longer breath or a longer hold.
- **Every character stops growing at a fixed share,** well inside the safety limits. A 9 s out-breath gets no more tail than a 6 s one on a 3 s in-breath.
- **Fit is never read.** A kite that missed its plan has different proportions, so it flies differently, and that is the only difference.
- **A kite let go before it was whole goes up as a small streamer.** It takes its place with the rest.

Colour comes from a kite's place in the round. It carries no meaning, and each colourway has its own print.

## How a kite is drawn

`paperKite.js` draws look/'s own kite (`look/kite/drawKite.js`: colourway, print, ink) on a cream cut edge, so it reads on every hour's sky. Each kite is baked once into a small sheet at 14 px a second and stamped smaller each frame, so a flying kite costs one image, a string and a tail. Tails are a thin line with a paper bow on every third point.

The six places in the sky are on three arcs: three far, two between them, one near. A test holds any two kites' middles at least a fifth of the line's reach apart for nine tenths of the time, for every plan shape and four winds.

## Why this one

The brief asked for pleasure at the moments when nothing is asked of the player, and almost nothing during the breath.

- **It asks nothing between breaths.** The kite leaves by itself in the three seconds after an out-breath, when the eyes are free. The hands are never needed.
- **During a breath the sky quietens** and nothing new appears.
- **The six kites of a round are six different things to look at,** because each breath was a little different. The mixed-wind round shows this best.
- **A round ends in a picture the player made,** and the one touch offered there has no goal: lean the kites and let go.
- **It still looks different on the thirtieth round.** The wind changes each day in side, strength and gustiness, the last round changes, and the five kites behind it are the middles of the five rounds before.

One idea is taken from the train: a finger on the sky after the round. In the train it leads one line. Here it leans six kites, which keeps each kite's own character visible.

## The two not chosen

**B, the train.** Six kites on one line, led by a finger between breaths and after the round.
- Steering between breaths gives the hands and eyes a job in the one place the round should be empty. The same hand has to find begin again.
- On one line the kites overlap and move together, so the differences between breaths, which are the point, are hard to see. Wide kites cover the narrow ones.
- A round always makes the same object. The thirtieth train looks like the first.

**C, the ridge.** Each breath torn into a stretch of ridge line, six making the nearest hill.
- The strip reads as a chart of the breath. A tall peak looks like a better breath, however the copy is written.
- Nothing flies, so the moment after a breath has less in it.
- Home changes slowly and the hills soon look alike.
- Worth keeping in mind: it is the calmest of the three and needs no motion at all.

## What was checked

- `node --test src/games/Windward/play/play.test.mjs src/games/Windward/play/bench/bench.test.mjs`: 14 and 10 tests.
- `watch.mjs` films each answer in a muted headless Chrome and lays the frames out as contact sheets in `F:/radlab_data/windward_council/shots/play/`: whole rounds, a launch at real speed, seven round shapes, four winds, home after 1, 8 and 30 rounds, the still versions, real presses by touch and by keys, and the paper kites at all five hours at 360, 390 and 1280 (`hours-*.png`, `close-*.png`).
- The still versions are checked to be the same picture 2.5 s apart.

Not checked: a real phone, a real breath, the kites over the real scenes, and whether a person finds any of it pleasant.

## The bench

`bench/Bench.jsx` is the first prototype of the making chapter (`F:/radlab_data/windward_council/CREATIVITY_DESIGN.md`): draw a kite with four handles, name it, fly one plan round of it and watch the six let go. It is a workshop page and not part of the game until Norm rules on the table. Until it has its own route it also opens at `/dev/windward-kites?bench=1`.

- `bench/limits.js` holds the proposed table as constants, and `move`, which stops a spar at the last place the table allows.
- `bench/bench.test.mjs` walks all 1,423 kites the editor can make against the engine's own limits, starts a plan round with each, and flies a spread of them with the synthetic breather.
- The sheet starts from the even kite. Starting from the player's own last round (`nearest`) waits for the store.
- Nothing is kept: the name and the kite last until the page is left.

## Files

| File | What |
|---|---|
| `flight.js` | traits, wind, pose, tail. Pure. |
| `train.js`, `ridge.js` | the other two answers' rules. Pure. |
| `player.js` | "play it for me" from `core/breather.js`, the round shapes, made-up past rounds |
| `paperKite.js` | the flying kite in the paper look, baked per kite |
| `paint.js` | the stand-in hill, pegs and the plain live kite of the prototype page |
| `RoundPlay.jsx` | one round on a scene, by presses or played back |
| `bench/` | the making chapter's first prototype |
| `scenes/` | the three prototypes, and `sky.js`, which the packaged parts use |
| `Stage.jsx`, `Sky.jsx` | the canvas, and the three packaged parts |
| `Kites.jsx`, `play.css` | the prototype page |
| `watch.mjs` | the filming script |
