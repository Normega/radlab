# look: Paper Hill Press

Torn and cut paper, one dark ink. See it all at `/dev/windward-look` (`Look.jsx`).

```js
import { Paper, Card, InkButton, Label, Marks, Stamp, Dialog, KiteStage, KiteStill, tokens, paper } from '../look'
```

## The rules

| What you see | What it means | How to make it |
|---|---|---|
| torn edge, cream core showing | land, sky, cloud | `paper.band`, `paper.loop` with a `lip` |
| cut edge | something made: a note, a board, a kite | `paper.sheet(w, h, { edge: 'cut' })`, CSS boxes |
| deckle edge (a fine tear, no core) | a sheet of paper to read from: the usual panel | `<Card>` |
| pencil, grey and broken | a plan, or not yet | `paper.strokePencil`, `<KiteStill plan>` |
| ink | what happened | `paper.strokeInk`, `<KiteStill parts>` |
| stitches | a side that fit | `stitched={['in', 'out']}` |
| a double ink frame | you can press this | `<InkButton>`, a `ListRow` or `ChartCell` with `onPress` |

- **Panels stay cream** at every hour. Never tint a card to match the hour.
- **Only the kite moves smoothly.** Everything else moves in steps of 83 ms: CSS `steps()`, or `useStep()` for a counter. Honour `prefersStill()`.
- **Colour never carries meaning alone.** Marks are four shapes, ranks have their name written on them, colourways each have a print.
- Lower case in all words. Text is 14 px or more. Anything pressed is 48 px or more.

## Pages and panels

```jsx
<Paper as="main" hour="morning">      // the .ww root: fonts, CSS variables, page stock and grain. One per page.
  <Card>…</Card>                      // edge="deckle|torn|cut", pin, tilt="l|r", snug, lift, tone="tracing"
  <Speech who="the kite-maker">…</Speech>
</Paper>
```

All CSS is under `.ww` (`ui/ww.css`). Type classes: `ww-title`, `ww-say` (a teacher), `ww-name`, `ww-body`, `ww-small`, `ww-label`, `ww-count`, `ww-quiet`. Rules: `<hr className="ww-rule">`. Variables: `--ww-ink`, `--ww-cream`, `--ww-pencil`, `--ww-plum`, `--ww-page`, `--ww-on-page`, `--ww-focus`, `--ww-grain`.

Hours: `morning`, `noon`, `overcast`, `dusk`, `night`. Text placed straight on the page uses `--ww-on-page` (cream at night). `tokens.stocks[hour]` has `page`, `sky` (3, top to horizon), `land` (4, far to near), `field`, `cloud`, `sun`, `wood`, `roof`, `dark`.

## Controls

| Component | Notes |
|---|---|
| `InkButton` | a real `<button>`. `quiet` for the choice not suggested, `big` for a breath pad, `held` + `aria-pressed` while a pad is down, `hint="esc"`, `wide`, `disabled` (pencil dashes) |
| `Label` | mono, spaced. `plum` for a teacher's title |
| `Marks` | `marks`: up to six of `'hit' 'miss' 'free' 'todo'` (the engine's `true false null` work). `held={[5]}`, `animate`, `label` (the row in words) |
| `Stamp` | `<Stamp sub="dec 23 · medium" fresh>earned</Stamp>`, `round` |
| `RankBadge` | `rank="novice"` to `"grandmaster"`; no rank draws the pencil "not yet" ribbon. Children replace the name |
| `Dialog` | `open`, `onClose`, `title`, `actions`. Native `<dialog>`: focus stays inside, Esc closes unless `dismissable={false}` |
| `Picker` | 1 to 6 radios: `legend`, `value`, `onChange`, `low`, `high` |
| `RatingLine` | 0 to 100, unmarked until touched: `value` (null first), `onChange`, `low`, `high`, `decline` + `onDecline`, `unmarked` (the words a screen reader hears before a mark). `readOnly marks={[{ at, kind: 'before' | 'after' }]}` shows a ring then a kite, with no words |
| `ChartCell` | one wind chart cell: `name`, `kite`, `state` (`todo flown earned aside`), `stateLabel`, `lines=[{ name, pairs: [[before, after]] }]`, `count`, `pick`. Draws no average, arrow or highlight |
| `Rows`, `ListRow` | `kite`, `name`, `line`, `side` (stamp, count, badge), `core` (the knot) + `coreLabel`, `locked`, `onPress` |
| `DayStrip` | `days=[{ name, flown, today, label }]` |

Every word comes in as a prop. Nothing here writes a sentence.

## The kite

In is up, pause is right, out is down, rest is left. Pauses and rests are drawn 1.5 times wider per second (W11). Parts are whole milliseconds: `{ rest, in, pause, out }`.

```jsx
<KiteStage plan={plan} colour="rose" label="…" live={(now) => {
  const v = round.view(now)
  return { parts: v.parts, bead: v.bead, stitched, hidden }
}} />
<KiteStage parts plan bead hidden stitched colour label />     // or plain props
<KiteStill parts={kite} colour="teal" size={56} />            // lists
<KiteStill plan={plan} />                                      // pencil: not yet
<KiteStill parts={kite} unit={9} tail core />                  // skies: one scale for all, a cream edge
```

- **The stage is a pinned pattern sheet,** not a stand: the kite is made flat on cream paper, so nothing runs behind it and the ink reads at night. `bare` drops the sheet.
- Give the stage a box; it fills it (default shape 10 to 11). It keeps room for the plan and a fifth more, and eases out if a breath runs past that. It never zooms back in during a round.
- `live` is read every frame and wins over props. Without it the stage draws only when props change.
- `hidden` lays tracing paper over the kite. It is opaque and **the kite is not drawn at all under it**, so nothing leaks. Set `hidden={false}` to lift it (six steps). Keep the stage's `label` free of the fit while hidden.
- `stitched` lists the parts whose spar fit. Stitches land one per step from the hub out.
- A real breath is often a sliver (0.3 s rest and pause). `KiteStill` scales each kite to fill its box, so slivers stand tall; use `unit` when sizes must compare.
- Colourways: `rose` (plain), `ochre` (hatch), `teal` (dots), `indigo` (bands), `moss` (check).
- `kiteShape` exports the geometry (`tip`, `facets`, `outline`, `frameFor`, `slimness`) for anything that flies a kite itself.

## Drawing scenery and characters: `paper`

Bake once, at the device's size; never draw these per frame. `paper/sample.js` (`drawHour`) is the worked example.

```js
const canvas = paper.bake(w, h, (ctx, { dpr }) => {
  const st = tokens.stocks.dusk
  const grain = paper.grainTile({ dpr, tone: st.dark ? 'dark' : 'light' })
  ctx.fillStyle = st.sky[2]; ctx.fillRect(0, 0, w, h); paper.grainOver(ctx, null, grain)
  paper.drawSheet(ctx, paper.band({ x1: w, top: (x) => 200 + Math.sin(x / 80) * 12, bottom: h, seed: 'far hill', rough: 5, lip: 6 }),
    { fill: st.land[0], grain, seed: 'far hill' })
  paper.drawSheet(ctx, paper.loop(paper.cloud(120, 80, 110, 34, { seed: 'c1' }), { seed: 'c1', rough: 1.6, lip: 0 }), { fill: st.cloud, grain })
  paper.printed(ctx, paper.circle(300, 90, 28), { fill: st.sun, grain })          // off register
  paper.drawSheet(ctx, paper.sheet(90, 60, { edge: 'cut', x: 40, y: 300 }), { fill: st.wood, grain, shadow: tokens.shadows.lifted })
  paper.strokeInk(ctx, [[40, 330], [130, 330]], { seed: 'plank' })
})
```

| Tool | Gives |
|---|---|
| `band({ x0, x1, top, bottom, seed, rough, lip })` | a strip of land torn along its top. Flip the canvas for a sheet torn along its bottom |
| `loop(points, { seed, rough, lip })` | a closed piece torn all round. Outlines: `circle`, `cloud`, or your own points |
| `sheet(w, h, { edge, x, y, seed })` | a rectangle; `edge` may be one kind or `{ top, right, bottom, left }`. Never grows past its box |
| `tear`, `setBack`, `wobble`, `stitches`, `toD` | the pieces these are built from; `toD` gives an SVG path |
| `drawSheet(ctx, shape, { fill, core, shadow, grain, seed })` | shadows, cream core, printed face, grain. `shadow`: `tokens.shadows.flat / near / lifted`, or `false` |
| `strokeInk`, `strokePencil`, `strokeStitches`, `printed`, `pin` | ink with a slight wobble, pencil, a seam, a misregistered block, a pin |
| `grainTile({ dpr, tone })`, `readGrain({ dpr })`, `grainOver(ctx, points or null, tile)` | paper grain, one grain to about one CSS px. `grainTile` has a little soft mottling, for scenery and page stock. `readGrain` has none: use it on any sheet that carries words (cards and buttons already do) |
| `bake(w, h, draw)`, `bakedURL(key, make)`, `deviceDensity()` | a canvas at the device's density (capped at 2); the same as an image address |

- **Seeds are names.** The same seed draws the same tear every time; give each piece its own.
- Sheets are drawn far to near; each casts its shadow on the one behind.
- **Nothing soft behind text.** A note, sign or board with words on it takes `readGrain`, never `grainTile`: mottling behind text reads as grey smudges.
- Grain is a few percent lighter and darker with no lone dark specks. Do not raise `strength` to make it "show"; check `/dev/windward-look` at 1× and dimmed first.
- No CSS filter or blur on anything that moves.

## Checks

```
node --test src/games/Windward/look/paper/paper.test.mjs src/games/Windward/look/kite/geometry.test.mjs
node src/games/Windward/look/shots.mjs http://localhost:5403 <folder>     # three sizes; fails on errors, small targets, small text, sideways scroll
node src/games/Windward/look/shots2.mjs http://localhost:5403 <folder>    # the growing kite, the lift, dialog, keyboard
```
