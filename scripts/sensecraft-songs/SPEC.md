# Sound garden songs: format

A song is a short loop played by 4 to 7 voices in a walking game. The listener stands among
the voices (standing stones). When they rest near one voice it comes clear and the others drop
to about a fifth of their level, so EVERY voice must be worth hearing on its own, and the whole
must still hold together when any one voice leads. The synth is simple (oscillators), so the
writing, not the timbre, carries the feeling: melody, harmony, rhythm, register and space.

Write one JSON file per song: `<id>.json`.

```json
{
  "id": "low-reflective",
  "title": "Two or three plain words",
  "mood": "sad",
  "energy": "low",            // low | mid | high
  "tone": "reflective",       // reflective | excited
  "key": "D minor",
  "bpm": [52, 60, 68],        // beats per minute when the walker feels sleepy, in between, awake
  "spb": 2,                   // steps per beat: 2 (eighths), 3 (triplets, 6/8 or 12/8) or 4 (sixteenths)
  "bar": 8,                   // steps per bar (8 = 4/4 in eighths, 6 = 3/4 in eighths or 6/8 with spb 3, 16 = 4/4 in sixteenths)
  "form": ["A", "A", "B", "A"],
  "notes": "One or two sentences: what the piece does and why it fits the mood.",
  "voices": [
    { "name": "cello", "kind": "bow", "gain": 0.5,
      "parts": { "A": "D2:8 . . . . . . . | A2:8 . . . . . . .", "B": "..." } }
  ]
}
```

## Part strings
- Bars are separated by `|`. Every bar has exactly `bar` tokens, separated by spaces.
- Every voice has the same number of bars in a given section. A voice may leave a section out
  (it is then silent there), but at least 3 voices must play in every section.
- Tokens:
  - `.` nothing starts on this step (a rest, or an earlier held note still sounding)
  - `D4`, `F#3`, `Bb2` a note (scientific pitch, C4 = middle C). Sharps or flats.
  - `D4:6` the same, held 6 steps. Without `:n` a note lasts 1 step, though plucked and struck
    kinds ring on by themselves. A held note may cross a bar line.
  - `D3+F3+A3:8` a chord (2 to 4 notes), only for kinds `pad`, `pluck`, `piano`.
  - `x` a hit, `X` an accented hit: only for kinds `drum` and `shaker`.

## Kinds (the instruments the synth can play)
| kind | sounds like | range | notes |
|---|---|---|---|
| `drum` | a soft low hand drum | hits | |
| `shaker` | a quiet tick of noise | hits | |
| `bass` | a round low string | C1 to C3 | |
| `pad` | a soft held chord, slow to rise | C2 to C5 | use long `:n` |
| `bow` | a bowed string, slow to rise, slight vibrato | C2 to C5 | use `:n`, good for long lines |
| `flute` | a breathy flute | C4 to C6 | use `:n` |
| `pluck` | a kalimba or harp | C3 to C6 | rings about half a second |
| `marimba` | a wooden bar | C3 to C6 | short |
| `piano` | a felt piano | C2 to C6 | rings about a second and a half |
| `bell` | a small bell | C5 to C7 | rings long, use sparingly |

Give each voice its own name (for example "cello", "harp", "hand drum"); two voices may share a kind.

## Rules
- 4 to 7 voices. At least one low voice (bass or bow below C3), and at least one that carries a tune.
- Sections are 2 to 8 bars. The form has 2 to 6 entries. One pass of the form at the middle
  tempo should last 20 to 70 seconds, and it must loop cleanly from the end back to the start.
- `gain` 0.25 to 0.6: balance the voices so nothing buries the tune.
- Keep the registers apart so voices do not mask each other.
- Leave air. Not every voice plays all the time. No more than 6 notes should start on one step.
- The piece must be your own. Do not quote or closely paraphrase any existing tune.
- It should still feel right at all three tempos.

## Checking
Run `node scripts/sensecraft-songs/validate.mjs <file.json>`. It must print
`OK`. It also lists warnings (clashing notes that start together, thin sections, a voice that never
plays): read them and fix what is not intended. A deliberate clash is fine if you say so in `notes`.
