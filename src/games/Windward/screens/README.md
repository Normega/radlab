# screens: the game itself, at `/windward`

`Game.jsx` puts up the provider and one screen at a time. Everything a screen needs comes from `useGame()`.

| Folder | What | Owner |
|---|---|---|
| `shell/` | the provider, the registry, the backdrop, the developer drawer, browser checks | lead |
| `round/` | the card, the kite, stop, dizzy, recap, questions, "nothing left today" | lead |
| `places/` | `Home Levels List Chart Board Line Profile Settings Log Keep` | places |
| `scenes/` | `Welcome Meeting Closing LevelOpen LevelClose Offer NineOffer Picks Ending Relayed Cap` | scenes |

## Adding a screen

**Add the file; edit no list.** `shell/registry.js` finds it by name, loads it only when needed, and shows a stub until it exists. A step's file is in the table below. A view's file is its name with a capital: view `log` is `places/Log.jsx`; a view of your own, `foo`, is `places/Foo.jsx`. One default export, no props.

```jsx
import Backdrop, { Teacher } from '../shell/Backdrop'
import { useGame, useArrive } from '../shell/useGame'
import { Speech, InkButton } from '../../look'

export default function Offer() {
  const { step, say, answer } = useGame()
  const title = useArrive()                          // focus lands here when the screen arrives
  return (
    <Backdrop place="shed">                          {/* the page, the hour, the scenery, the breeze */}
      <Teacher who="kitemaker" pose="…" />           {/* nothing until look/cast exists */}
      <Speech who={say('name.who.kitemaker')}>
        <h1 className="ww-say" ref={title} tabIndex={-1}>{say('offer.open', { level: step.level })}</h1>
      </Speech>
      <InkButton wide data-main onClick={() => answer('open')}>{say('offer.go', { level: step.level })}</InkButton>
      <InkButton wide quiet onClick={() => answer('stay')}>{say('offer.stay', { level: step.from })}</InkButton>
    </Backdrop>
  )
}
```

`data-main` marks the suggested button. The breather presses it when the drawer is told to.

## useGame()

| | |
|---|---|
| `state` | the career's state. Give it to `homeView(state)` and the rest |
| `step` | the step on screen. It stays the same until you move on, whatever facts are added meanwhile |
| `view`, `args` | `'play'` or a place; `args` comes from the address, so every value is text: `{ level: '2' }` |
| `answer(choice, more)` | writes what the choice means (`answersTo`) and moves on. The usual way out of a scene |
| `next()` | moves on without writing anything |
| `add(name, data)` | writes one fact: `add('size', { size: 'small', from: 'list' })`. A ready fact without a stamp works too |
| `set(name, value)` | a setting. `settings` holds them all, with defaults (`shell/flow.js`) |
| `fly()` | "fly today's kites" |
| `start(step)` | one round of the player's choosing: `start(roundFor(state, '2.even'))`, `start(flightFor(state, 'calm'))`. Afterwards the player is back where they pressed it |
| `start(step, { carded: true })` | the same, from a screen that has shown the round's card already: the card is skipped |
| `finish()` | "finish for today": the first closing if it is owed, or home |
| `rest()` | after a dizzy press: home, or in the first session the page to rest on |
| `restart()` | after `store.clear()`: back to the landing |
| `back()` | out of a card, to where it was opened |
| `go(view, args)` | to a place: `go('list', { level: 2 })` |
| `look()` | the state this instant. Use it after `add` in the same handler; `state` changes on the next render |
| `now()` | the game's clock in ms. Never `Date.now()` |
| `say`, `sound` | words/ and sound/. The bed is set by `<Backdrop place>`; do not call `sound.bed` |
| `controlId`, `still` | the way of pressing in use; true when little should move |
| `saveProblem` | null, or the store's status. The shell already shows a note |

**Ways of pressing** offered in settings: `flow` (the default), `begin`, `thumb`, `touches`. Not `belly`, which stays in the lab. `null` means the default.

**Dizzy, everywhere.** `shell/Unwell.jsx` is the "dizzy or short of air" button for every screen that is not a round. Put `<Unwell />` first in a scene's `<main>` (it takes the top right corner), or `<Unwell inline />` in a row. It draws nothing unless a breath was flown in the last ten minutes, and does the rest itself.

**Less motion.** The shell puts `data-still` on `<html>` for the player's setting or the phone's own; `shell.css` stops every CSS animation under `.ww` from there. Give `still` from `useGame()` to anything drawn by script.

**A press that writes an answer** is held for 320 ms after its screen appears, so that a double tap answers one thing: `shell/useHold.js`.

## Steps

`nextStep` in `career/README.md` lists them. The shell adds two, before the step they belong to, each once:

| step | file | choices |
|---|---|---|
| `welcome` | `scenes/Welcome`: the landing, then the notice. It **must** `set('sound', true or false)`; until then the game is silent | `go` |
| `meeting` | `scenes/Meeting` | `begin`, `{ size }` |
| `levelOpen` `{ level }` | `scenes/LevelOpen`: a teacher and a new place. `level` is `2`, `3`, `'heart'`, `4`, `5`, `'nine'`, `'lastFlight'`, `'guided'` (before the first round with a plan) or `'after'` (the first press of "fly" on a day past the ending). For 4 it also asks which voice (`set('voice')`, `set('captions')`, L8) | any |
| `levelClose` `{ level }` | `scenes/LevelClose`: `level` is `1`, `2`, `3` or `4`. It comes before the offer | any |
| `offer`, `nineOffer`, `picks`, `closing`, `ending`, `relayed`, `cap` | `scenes/…` | as in the career's table |
| `round`, `resume`, `lastKite`, `question`, `free` | `round/…` | |

After `closing`, `ending` and `relayed` the player is home.

**There is one card,** `places/parts/RoundCard.jsx`: `<RoundCard step onStep foot />`. It draws the round's name, kite, lines and choices. What can be pressed comes in as `foot`: the list gives its own, and `round/` gives the break, the skip and the rest. A row that is locked says why on the list.

## The developer drawer: `?dev`

`/windward?dev` has a tab at the left edge: jump to any state in `shell/dev/states.js`, move the clock on, shorten breaks, let the breather fly (up to 16 times as fast) and press the main buttons. It keeps its own store and its own clock, so a real player's kites are never touched. Scripts use `window.__ww`: `jump(id)`, `wait(ms)`, `auto({ on, speed, skill, buttons })`, `quick(true)`, `game`.

## A round

`round/Round.jsx` goes card, before, load, fly, after, recap, then the shell's `next()`. `round/Fly.jsx` is the live screen. What happens in the air is `round/session.js`, which has no React and no clock: the engine's round, the facts as they happen, the voice, the bells, and what the screen may show. The kite is drawn from `session.draw(t)` on every frame; React draws again only when `session.look(t)` says something new.

- **What to do now always stays.** `cueNow` in `round/model.js` picks the one instruction: the breath cues that stop a round's clock first, then what just went wrong (`tip`, from the controls), then what to press. `noteNow` is the smaller line under it: "slow down", a smaller kite, small breaths, and what the first three kites teach. After two rounds with one way of pressing, the hints shorten to the name of the part.
- **A recap gives no verdict in words.** Level 1 has the typical kite beside the rule (`recap.shape`), and the six marks. The first round of all has only its breath, and no mark to meet.
- **The dizzy panel** is `Dizzy` in `round/parts.jsx`: what to do, when to call for help, when flying opens, one button. Everything else is under one fold.
- **What stopping costs is on the card only.** The dizzy panel and the ten minutes after it are in `round/parts.jsx` and `round/Free.jsx`.
- **One tab flies at a time**, by a browser lock (`windward/flying`). The tab that holds it settles a kite a dead page left in the air.
- **The pads never change size or place** during a round, whatever they say.

## Checks

```
node --test src/games/Windward/screens/round/session.test.mjs src/games/Windward/screens/shell/dev/states.test.mjs
node src/games/Windward/screens/shell/walk.play.mjs http://localhost:5409 <folder> [small|phone|desk] [state,state]
node src/games/Windward/screens/round/round.play.mjs http://localhost:5409 <folder> [scene,scene] [small|phone|desk] [touch|keys]
```
`round.play.mjs` plays with real touches or keys in real time and compares what was saved with what was pressed. Its scenes are the names in `SCENES`: every kind of round, stop, dizzy, a hidden page, a reload, two tabs, the caps, the safety lines, every fault two reviews found, the first session from the first tap to home, the other ways of pressing, frame times on a slow processor, and a whole career at 16 times the speed. **Run it against a server with `hmr: false` and `watch: null`**: a file saved by anyone else restarts the page in the middle of a kite.

`shell/browser.mjs` has the muted browser both use: `open(browser, base, '/windward?dev', 'small')` gives `press(words)`, `jump(id)`, `shot(file)`, `faults()` (small targets, small text, missing words, sideways scroll).

No sentence is written here. A missing line is `say('todo.<where>.<what>')`.
