# look/scenes: one hill, climbed over one day

Six places, one hill. See them at `/dev/windward-scenes` (`Scenes.jsx`; add `?place=ridge&mast&teacher&zones&panel=0` to open one with no controls).

```jsx
import { Scene, useScene, layoutFor } from '../look/scenes/index.js'

<Paper as="main" hour="morning" style={{ height: '100svh' }}>
  <Scene place="shed" focus="place">
    {(l) => <Teacher who="kitemaker" style={{ position: 'absolute', left: l.teacher.x, top: l.teacher.y - l.teacher.height, height: l.teacher.height }} />}
  </Scene>
</Paper>
```

`Scene` fills its box, so **give it a box with a height** (use `svh`, not `dvh`: a phone's address bar sliding away should not repaint the hill). It must sit inside `<Paper>`.

| Place | Its own hour | What stands there | What can be seen further up |
|---|---|---|---|
| `shed` | morning | shed with an open door and pinned plans, spars, workbench | the fence, the weather hut, the tree on the ridge |
| `fence` | noon | four bells on a frame, the fence, barley, the shed far below | the weather hut, the tree |
| `hut` | overcast | weather hut with the board and the wind chart, screen box, windsock, rain | the ridge, its wall and tree |
| `ridge` | dusk | dry wall, windbreak with three plans, tying pole, the tree, the sea | the next rise, and the mast when `mast` is on |
| `relay` | night | mast, round-backed hut, lit window, harbour and ferry | the ridge, now below |
| `home` | morning | all of it | |

## Props

| Prop | Meaning |
|---|---|
| `place` | one of `PLACES` |
| `hour` | another hour's papers. Any place can be drawn at any hour |
| `focus` | `'place'` (default), or `'kite'` while a breath is being flown: clouds hold still, and so does everything within 48 px of `quiet` |
| `children` | what lies on top. A function gets the layout; or call `useScene()` anywhere inside |
| `figures` | teachers (the cast's own puppets) drawn tiny, at work far off: any of `'kitemaker' 'bellkeeper' 'forecaster' 'operator'` that the place has room for (see `layout.figures`). Defaults: the bell-keeper from the shed, the forecaster from the fence |
| `bare` | no people drawn at all, the operator in the lit window included |
| `kites` | the player's kites, `[{ parts, colour }]`. In a place they fly on strings from the tie (up to `layout.kiteSpots.length`); at home they are the shapes used along the line. Leave out in a place if something else flies kites there |
| `mast` | show the mast and relay hut on the next rise (`ridge`, `home`, and small from `shed` and `fence`). **Off unless asked for.** Turning it on fades it in over four steps |
| `plans` | `ridge`: up to three plans (parts in ms) pinned to the windbreak, `[]` for none. Left out: square, long tail, tall top |
| `ring` | `fence`: each new number rings the four bells once, left to right (rest, in, pause, out), 700 ms apart. Pictures only; the sound is yours |
| `total` | `home`: the hill total. One kite a round up to 20, then slower; 1,000 fills the sky |
| `calm`, `lively` | `home`: `{ parts, colour }` flown from the gate. `undefined` is a pencil kite (not picked yet), `null` is nothing |
| `spots` | `home`: the pressable parts, below |
| `board`, `chart` | what the hut shows: `'chalked' 'done' 'cloth' 'blank'`, and 0 to 9 squares marked. At home these follow `spots` unless given |
| `onLayout(layout)`, `onReady()` | the positions, whenever they change; a finished picture |

## Positions

From the function child, `useScene()`, `onLayout`, or `layoutFor(place, w, h)` (pure, no browser needed). All in CSS px from the scene's top left.

| Name | What |
|---|---|
| `quiet` `{x,y,w,h}` | the pattern sheet of the live kite, 10 to 11. Below stop and dizzy, above the controls |
| `top`, `controls` | the strip for stop and dizzy (72 px); the bottom third for the pads |
| `talk` | where a speech card goes while a teacher stands here: under them on a phone, beside them on a wide screen |
| `teacher` `{x,y,height,face}` | **feet** at x, y. `face` is the side they turn to, `'l'` or `'r'`. `teachers` lists them all (three on the ridge) |
| `figures[who]` `{x,y,height}` | feet of a small figure far off |
| `ties` `[{x,y}]` | where a kite string ends. `ties[0]` in each place; both gate posts at home |
| `kiteSpots` `[{x,y,size}]` | good middles for kites in this sky |
| `wide` | true for the wide composition |
| `home` only | `spots[id]` `{ box, tag }`, `line.foot` (top of the pole), `flags` (the two tethered kites), `rest` (a clear strip at the bottom for a card) |

## Home

```jsx
<Scene place="home" total={12} calm={pick} spots={{
  door:   { label: say('home.fly'), onPress },          // the shed door. starts a round
  calm:   { label: say('home.calm'), onPress },         // at the gate. leave out until picked
  lively: { label: say('home.lively'), onPress },
  list:   { label: say('home.list'), onPress },         // plans pinned to the shed
  board:  { label, onPress, state: 'locked', note },    // the hut's left wall
  wall:   { label, onPress },                           // the hut's right wall
  line:   { label: say('home.hill', …), onPress },
  mast:   { label, onPress },                           // drawn only with the mast prop on
}} />
```

- Each is one real button: the drawing and its paper label together, at least 48 px, with a focus ring. A part with no entry is scenery.
- `state`: `'open'` (default), `'locked'` (label in pencil dashes; the board under its cloth, the chart in pencil), `'done'` (the board struck through), `'closed'` (shed door shut). It can still be pressed, so the page can say why. `note` is added for screen readers.
- Only `door`, `calm` and `lively` start a round, so home never has more than three (R54).
- Keep labels short: they wrap at about 14 letters a line on a phone.

## Cost

One picture per scene, painted in slices of about 10 ms and then never touched again; the old one stays up, stretched, until the new one is ready. Memory is width x height x density² x 4 bytes: 3.7 MB at 360x640, 5.3 MB at 390x844, 6.4 MB at 430x932 (all at density 2, the cap), 4.1 MB at 1280x800. Never above 20 MB. Double for under half a second while one place fades into another. The moving parts add under 0.3 MB and run in CSS steps with no script; under reduced motion they stand still. **None of them may move at the pace of a breath**: gusts, shivers and blinks are quick, uneven and rare. Do not add a slow regular loop.

`paintScene({ place, w, h, hour, … })` returns a finished canvas, for a small picture of a place in a list. `still: true` draws the parts that otherwise move.

## Changing it

`layout.js` has every position, once for a phone and once for a wide screen, as fractions of the picture. `sizes.js` has the things in their own units. `draw/places.js` paints the places far to near, `draw/buildings.js`, `things.js` and `kites.js` the things, `people.js` the far figures, `draw/brush.js` the papers for each hour.

```
node --test src/games/Windward/look/scenes/scenes.test.mjs
node src/games/Windward/look/scenes/shots.mjs http://localhost:5407 <folder>
```
