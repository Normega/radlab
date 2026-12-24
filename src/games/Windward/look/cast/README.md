# look/cast: the four teachers

Paper puppets on one pinned rig. See them all at `/dev/windward-cast` (`Cast.jsx`), or without the app's routes at `/src/games/Windward/look/cast/dev.html`.

```jsx
import Teacher, { teacherBox, handAt } from '../look/cast/Teacher.jsx'
import TeacherMark from '../look/cast/Mark.jsx'

<Teacher who="kitemaker" pose="speak" size={200} facing="right" hour="morning" label="…" />
<Teacher who="bellkeeper" far size={56} hour="morning" />        // the small figure seen before they are met
<Teacher who="forecaster" bust size={56} />                       // head and shoulders on a chip, for a speech card
<TeacherMark who="operator" size={24} />                          // their tool in ink, for lists
```

## The people

| who | Who they are | Silhouette | Print | Tools | Hands over |
|---|---|---|---|---|---|
| `kitemaker` | a broad woman near sixty | cloth cap with a peak, grey curls, a bell of a coat | hatch (the cap) | spool, small kite; pencil and scissors in the apron pocket | `spool` |
| `bellkeeper` | a tall, spare woman of about forty | hair in a knot on top, narrow, long legs | a fine stripe (the work shirt) | hand bell, polishing cloth | `bell` |
| `forecaster` | a lanky man of about thirty | watch cap, long straight waterproof with a hood, head to one side | dots (the coat) | wind cups on a stick, log board | `page` |
| `operator` | a heavy man past seventy, white hair at the sides, bent a little toward the set | headphones, round, in a chair | check (the cardigan) | headphones, pencil, pad, mug | `slips`, or `object="book"` |

Skin is four kraft papers from buff to deep brown. Nobody has a mouth or eyebrows, and the eyes are the same ink dot on everyone. Nothing worn or carried comes from a spiritual or national tradition.

## Props of `<Teacher>`

| Prop | |
|---|---|
| `who` | `kitemaker`, `bellkeeper`, `forecaster`, `operator` |
| `pose` | see below. Changing it moves the puppet there in five steps |
| `size` | px for 200 rig units. The bell-keeper is about 204 tall, the forecaster 200, the kite-maker 172, the operator 150 seated. Default 200; 56 for `far` and `bust` |
| `facing` | `right` (default) or `left`. The arm on the facing side does the gesturing |
| `hour` | `morning` `noon` `overcast` `dusk` `night`: the puppet is cut from that hour's stock. Pass the scene's hour |
| `far` | flat, a little paler, no fine lines, no shadows |
| `bust` | a square chip of the teacher's own sky with head and shoulders |
| `empty` | the tool has been put down for good: nothing in the hands in any pose |
| `object` | what `hand` holds out, where there is more than one (`book` for the operator) |
| `still` | no movement. `data-still` on `<html>`, or the phone's own setting, does the same on its own |
| `shade` | `false` drops the patch of shade at the feet |
| `ink` | a solid black cut-out, for checking silhouettes |
| `label` | words for a screen reader. Without it the figure is hidden from one |

It is a transparent canvas and does no layout. `teacherBox(size)` gives `{ width, height, feetX, feetY }`: the box is `size` wide and 1.27 × `size` tall and the feet stand at `feetX, feetY`. Place a teacher by the feet. `handAt(who, pose, { size, facing, hand })` gives a hand's place in that box, for a kite line; no line is drawn here.

The operator sits in every pose but `fly` and is drawn with his chair. The desk and the radio set belong to the hut.

## Poses, and the moments they suit

| Pose | What it is | Use it for |
|---|---|---|
| `work` | their own trade, in uneven bouts: winding the spool; rubbing the bell bright; holding the cups to the wind, then reading the board; a hand to one ear, writing on the pad | the default while a round is played; the far figure; "i'm mending a spool" and the other `*.say` lines |
| `notice` | the work stops and the face turns to you | the beat before a teacher speaks; "i was watching you fly" |
| `speak` | an open hand out at the waist, tool in the other | any caption |
| `show` | holding something up for you: the kite, an open hand at the plan, the board turned round, a hand toward the set | "here the bead keeps the clock", the reveal, the plan |
| `point` | an open hand at shoulder height, and a look the same way | "see the fence line?" and the other looks up the hill |
| `sky` | the body leans back a little and the chin comes up; hands stay down | watching a kite fly; the forecaster's weather lines |
| `wait` | at ease, looking aside, never at you | breaks, the list, any screen where the player is choosing |
| `hand` | their paper object held out in both hands | the middle beat of a level's close |
| `fly` | a line hand out at chest height | the ridge |
| `down` | hands at rest (the kite-maker's, bell-keeper's and forecaster's tools on the ground beside them) | the ending; with `empty` when a scene draws the tool lying there itself |
| `ring` (bell-keeper) | one stroke of the bell | fire it when the plan's bell sounds, then go back. It has no clock of its own |
| `sheet` (forecaster) | the tracing sheet in both hands | before it covers a kite, and "i'll hold the sheet" |

## Two rules, both tested

1. **No pose is a verdict.** No hand above the eyes, no two hands up, no hand at the face, no folded arms, no hands together with nothing in them, no hand on a hip, no hung or thrown-back head, and only three plain mitten hands (rest, open, grip), so there is no thumb to put up. `cast.test.mjs` checks every teacher in every pose, with and without tools. A new pose has to pass it.
2. **Nothing moves at the pace of a breath.** A teacher who swayed or rang or wound at a few seconds a cycle would pace the player. Idle life is quick and uneven: a two-step blink, the breeze on a scarf tail or an apron, weight from foot to foot, work in bouts of different lengths. Nobody's chest moves. Do not add a slow regular loop.

## How it is built

- `rig.js`: the skeleton, pure. Arms are angles, or a wrist target through `reach()`. Feet stay planted and knees follow.
- `poses.js`: the shared poses and the idle life. `poseAt(person, pose, step)` is pure: same step, same picture.
- `kitemaker.js`, `bellkeeper.js`, `forecaster.js`, `operator.js`: measurements, 20 to 23 cut pieces each, tools, and their own versions of the poses. Scenes may draw a tool lying on the ground from `PEOPLE[who].props[id]`; the ids `spool`, `bell`, `page`, `slips`, `book` stay.
- `cut.js`: cutting a piece from paper (fill, grain, a cream cut edge, a fine dark line); the hour stocks. `stage.js`: each piece is baked once per size and hour (face and shadow), then a redraw is about thirty `drawImage` calls, and only on a step in which something moved. One timer serves every teacher on a page, and a figure off screen is skipped. No filters.

## Checks

```
node --test src/games/Windward/look/cast/cast.test.mjs
node src/games/Windward/look/cast/shots.mjs http://localhost:5408 <folder> "desk=moves" "phone=still&vp=360x640"
```
