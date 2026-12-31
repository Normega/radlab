# Dawn Flight: a slow duck game steered by the breath

*Joint design by Opus and Fable, 2026-12-29. Written by Opus; Fable checked it and agreed, with five changes that are included. Nobody had played it when this was written: the results come from **invented players** run through the lab's real breath-tracking code. It replaces both drafts.*

**Status, 2026-12-29:** Norm chose a game first. Version 0.1 is built at `/dawn-flight` (lab only, nothing saved), in `src/games/DawnFlight/`. See "As built" at the end.

## The idea

A duck flies slowly over a pond at dawn, rising as you breathe in and sinking as you breathe out. Reeds stand up from the water to fly over and willow branches hang down to pass under, and you see each one about two breaths ahead, in time to stretch a breath or rest a little longer. Each one you clear, a duckling joins the line behind you and flies your path, drawing your last breath in the air.

- **Steering, not a pacer.** Nothing shows when to breathe. Gates come about every 10 s, placed from your own rhythm, with free breaths between.
- A gate is still a demand on timing, so whether it feels like steering is the main test.

## How the duck moves

- **Height = where your breathing movement is now, between your own usual bottom and top.**
- `h = (y + lead - lo) / S`
  - `y`: newest value of the smoothed camera trace
  - `lo`: median of the last 3 breath bottoms
  - `S`: 0.9 x the median size of the last 5 breaths, never under half of `live.depth`
  - `lead`: 0.15 s x slope over the last 0.4 s, at most 0.08 of the sky
- `lo` and `S` change only when a breath turns, eased over 1.5 s.
- **Holding still keeps the duck level** in simulation. A real chest may sag during a hold; not checked. The existing `level` value slides to the middle in a 12 s hold.
- **Bigger breaths earn nothing.** A usual breath already reaches the top.
- **Delay:** about 0.15 s in simulation, plus the camera's own.
- What you see is what counts.

## The course

P is the player's median breath length over the last 6 breaths. P0 is P at the end of the free opening flight.

- **Gates:** 20, in 4 stretches of 5, 12 s of open water between. About 10 s apart, never under 1.5 breaths.
- **Openings:** over needs h above 0.55, under needs h below 0.45. Checked for 0.12 of a breath.
- **Placement:** over or under at random, at the player's predicted top or bottom about 2 breaths ahead, then moved later and fixed:
  - over: 0 to 0.10 of a breath later
  - under: 0.10 to 0.30 later, met by a longer out-breath spread over the two breaths. No gate needs a rest over 2 s; one that reaches `still` stops the world like any hold
- **Scroll:** one breath is 0.375 of the screen width, about 32 px a second at 4.5 s a breath. It changes only over open water. The duck sits 25% from the left.
- **Length:** 4 to 6 minutes of gates, about 6 to 8 in all.
- **Later levels, one change at a time:** smaller openings; forks with two ways through; then mist that hides the duck, so you feel where it is.

**Final rule, simulated** (40 flights per cell; steer / ignore / luck, % of gates cleared)

| Usual breath | Careful player | Clumsy player | Breath length when steering (careful, clumsy) |
|---|---|---|---|
| 3.5 s | 95 / 54 / 36 | 66 / 46 / 37 | +8%, +12% |
| 4.5 s | 96 / 55 / 36 | 72 / 44 / 37 | +10%, +12% |
| 6 s | 97 / 50 / 37 | 77 / 44 / 36 | +10%, +12% |
| 8.5 s | 97 / 54 / 38 | 82 / 45 / 38 | +8%, +8% |
| **All** | **96 / 53 / 37** | **74 / 45 / 37** | **+9%, +11%** |

- "Ignore" is the same player breathing without looking. "Luck" is the steered flight slid against its gates.
- These players never tire or lean. Real people may do worse.

## Misses and ducklings

- **Miss:** the reeds bend. Nothing stops, no duckling joins, none leaves.
- No score in play. End: "14 ducklings came along", with a picture of the flight line.
- The number of gates is fixed, so faster breathing earns nothing.

## Safety limits

- No gate needs a breath under 3 s, a hold, or more than usual movement. Adjustment per breath: at most 15% longer or 10% shorter. Gates never come sooner while P is under 3.5 s.
- **Pace guard.** Gates and player follow each other, so pace can creep.
  - P used for placing stays within 0.90 to 1.15 x P0.
  - If breathing is over 10% slower than P0, gates come sooner: over by up to 0.10, under by 0.10 to 0.20.
  - Three breaths under 3 s, or pace over 25% from P0: no gates until it settles. (Not simulated.)
  - If P0 itself is under 3.3 s, this build flies open water only and says so. Those players are outside the first test.
  - If the body adapts to the game, the simulated flight ends 12% slower than it began; just breathing, 6%.
- **Pauses at the top:** simulated players paused over 0.5 s on about 1 breath in 5, whatever the rule. Watch for this.
- **Stillness:** at the code's own `still` (about 3.5 s) the world stops and gates are given back. At 10 s the duck settles on the water: "Breathe whenever you like."
- Before play: Kitewright's seated and dizziness lines, and "Small, easy breaths are enough." Stop is always on screen and offers "Dizzy or short of air" first.

## Start-up and "can't tell"

- **Start-up is about 21 s as the code stands:** 9 s to find the shoulders, 12 s to learn the breath. The duck sleeps, wakes at 9 s, and bobs.
- The next three in-breaths each lift it further, then it flies. Six free breaths set P0. No touch after Begin.
- **Can't tell:** height holds for 0.5 s, then the duck glides to the water and the world stops. All gates on screen are cancelled and given back.
- Words: "Finding your breath again. Sit as you are."
- It takes off on the next clear in-breath, with a new `lo`. After any Recalibrating, `lo` and `S` are measured again over two breaths. First gate at least 2 breaths later.
- After 30 s: a pause screen.

## Look

- Portrait. The site's soft pink as dawn sky, still water below, dark solid reeds and branches.
- White duck, dark outline, side view, about 15 mm wide, to read at 70 cm.
- One line of text at most, 24 px or larger. Over and under are told by shape, never colour. No sound needed.

## First prototype and go/no-go

- **Build:** one lab-only page with the first level and all the safety rules. `?sim=1` plays an invented breather. Nothing is saved.
- **Simulated checks:** holds, a sigh, drift, small breaths, a move mid-gate. No gate is judged while the world is stopped.
- **Then people:** Norm, then 5 others, two flights each.
- **Go if all hold:**
  - they clear on average 20 points more than their own "ignore" score (unseen gates run over their open-water breaths)
  - breath length stays within 15% of P0
  - most say "I steered", not "I followed"
  - nobody feels short of air or lightheaded
  - can't-tell stays under 20% of the flight

## What we disagreed on and how it was settled

- **Gate at every turn, or every 10 s?** Every 10 s. Every turn is a pacer.
- **Gates sooner?** Fable: never. Opus: yes. Settled: only to bring back a pace that has slowed 10%. With Fable's wider limits and no return, pace crept 31% slower, against 12% now.
- **Late "over" gates and top pauses.** Fable's 0.10 limit is kept as a precaution, though the simulation did not show fewer pauses.
- **Keeping off the player's rhythm.** Kept for under gates only. It lowered the ignoring score by 2 to 4 points.
- **Capping the lead.** Kept, but it did not reduce jitter on small breaths. A longer slope window did, by a quarter.
- **Name.** Each chose the other's. Dawn Flight, because "Skein" needs explaining.

## Questions for Norm

1. **Game or study task?** Recommend a game first, saving nothing. A study needs logging and consent.
2. **Should the course slow people down?** Recommend no. As simulated it does, a little: players who steer breathe 8 to 12% longer than at their start, and the pace guard holds it there.
3. **Is hiding the duck in mist the goal?** Recommend yes, as the second build. It is closest to interoception.
4. **Is a miss that costs nothing right?** Recommend yes for the first test.
5. **Is a session of 6 to 8 minutes fine?** Recommend yes; 16 gates would bring it to about 5 to 7.
6. **Who are the 5 other testers?** The camera is on, though nothing is saved. Recommend checking consent, and whether ethics approval is needed, before anyone but you plays.

## As built (version 0.1)

Norm's answer to question 1: a game first. The recommended answers to 2 to 5 were used. Question 6 is open, so only Norm plays for now.

- **Code:** `flight.js` (rules), `breather.js` (invented player), `scene.js` (picture), `DawnFlight.jsx` (page), `flight.test.mjs` (14 tests). `?sim=1` plays without a camera; `&steer=0` ignores the gates; `&fast=8` hurries it.
- **Simulated again on the built code**, 40 flights per cell, steer / ignore: careful 96 to 98 / 50 to 53, clumsy 66 to 82 / 40 to 43. Breaths among the gates 4 to 8% longer than at the start. Flights last 4.6 to 8 minutes.
- **On Norm's saved recordings** (movement numbers, played as someone who never sees the gates): 22 to 57% cleared in the eight sessions with over 40 judged. In the 15 s holds of the first test the duck stayed level. In other holds the camera often said it could not tell, and the duck landed.

Changes from the design, all small:

- **Eight free breaths, not six**, so the "without looking" score rests on more than two or three. P0 is still the median of the last six. The score is shown at the end as a rough guess. A very regular breather can clear 80% without looking, so compare each person with their own score.
- **Slow breathers get longer to rest** before the world stops: 0.3 s more for each second of breath over 5 s. Without it, an 8.5 s breather lost 27 gates to ordinary pauses.
- **A hold ends when the height has really changed (0.15 of the sky).** After about 10 s without a breath the live detector looks for smaller and smaller ones and finds drift.
- **After a hold of 12 s or more** the detector can take several seconds to trust breathing again. The duck waits on the water. The detector itself was not changed.
- **Pace over 25% from P0** gives open water. If it stays there for six breaths, that becomes the new P0, once. A second time ends the flight.
- **Limits:** 12 minutes of flight; 2 minutes for open water only (P0 under 3.3 s).
- Pauses at the top of the breath are not measured yet.

## Version 0.2 (2026-12-29), after Norm's first flight

**The flight (0.1):** 8 of 9 gates cleared against about 42% without looking. One breath went from 4.3 s at the start to 8.2 s in the last six. 7 gates given back, camera could not tell for 9% of 6.2 minutes. He stopped it. "Fun", but the game "pushes you to slow down because holding after an inhale or exhale is an easier way to keep stable than making faster small breaths". So the 15% pace goal was not met.

**What changed**

- **Softer duck** (his idea): the duck answers over 0.4 s ("Gentle", now the default) or 0.7 s ("Floaty"); "Quick" is as before. Quick small breaths bob it less, and a usual breath still fills the sky. Gates are placed later by the duck's own delay.
- **Balanced gates:** over 0.10 of a breath sooner to 0.10 later, under 0.10 sooner to 0.15 later. In 0.1 every gate came later than the player's own turn, so waiting was always the answer.
- **Open water only:** a flight of 5.5 minutes with no gates, to see whether breathing slows without them.
- **Better numbers:** breath length minute by minute, time paused in each breath, time with gates held back, and when and why the world stopped. In 0.1 the "among the gates" figure left out breaths taken while gates were held back, so it read +0% on a flight that had slowed a lot.

**Simulated** (20 flights per cell, all three ducks): careful players clear 94 to 99%, clumsy 68 to 84%; ignoring 56 to 64% and 39 to 46%. Breaths 1% shorter to 7% longer than at the start. Balanced gates are a little easier to clear without looking.

**Not known:** whether this removes the pull to hold. Invented players clear as many gates with any of these ducks, and do not find the holding trick by themselves, so only real flights can tell. Holding still keeps the duck level. If people go on holding, the next thing to try is a duck that drifts to the middle in a hold.

## Version 0.3 (2026-12-30): more to meet, and a first screen that shows sync

**Asked for by Norm:** obstacles that vary and come much more often ("it's a long time just flying with no obstacles"); the camera view and outline kept on the first screen with options below, already set; and a Go button that lights up when the camera is in sync.

**Obstacles**

- **About one a breath:** 48 gates instead of 20. The next one is half a breath, one breath or one and a half away, at random, with a gap of 2.5 breaths after every 12. Slow breathers get more half-breath gaps. This changes the settled "every 10 s, every turn is a pacer" rule. Uneven gaps are the guard against pacing, so "I steered" or "I followed" matters more than before.
- **Six kinds:** reeds, rocks and a heron to fly over; willow, wisteria and lanterns to fly under. Three heights each way: 0.45, 0.55, 0.67 over and 0.55, 0.45, 0.33 under. None needs the very top or bottom of a breath.
- **Three causes of empty sky removed:** eight gate-free breaths at the start (now the breaths seen on the first screen are used); two empty breaths after every stop (now gates fade in 1.25 breaths ahead); and gates held back whenever breathing slowed by 25% (now they follow a slower breath, a little sooner than its turns).
- **Safety rules kept:** same-side gates are at least 3 s apart and opposite ones 1.5 s. Breathing over 25% quicker, or three breaths under 3 s, still gets open water. Under 3.3 s still ends the flight early.

**First screen (`sync.js`)**

- The label on the picture says what is happening: finding your shoulders, learning your breath, following it (n of 3), in sync, or lost. The outline turns solid green in sync, and a dot rises and falls with the breath.
- **In sync** = three breaths followed in a row, each 1.5 to 14 s long and none over three times the size of another, the last within 14 s.
- Go stays lit for 10 s after sync goes, because reaching for the button is a movement the camera sees.

**Numbers:** "Without looking" needed a long open-water start, so a flight with obstacles now gives "By luck alone" (the same gates slid along the flight). That is a lower bar: simulated players who ignore the gates but breathe in time clear 42 to 67%, against 35 to 39% by luck. The open-water flight gives the better "without seeing them" figure, over the whole flight.

**Simulated** (8 flights per cell, Gentle duck, usual breath 3.5 to 8.5 s): careful players clear 93 to 96%, clumsy 65 to 79%; ignoring 59 to 67% and 42 to 47%. 6 to 12 gates a minute; nothing in sight for 3 to 5% of the course (15% for clumsy 3.5 s breathers, some of whom are too quick for gates); first gate 15 to 42 s after Go. Breaths 3% shorter to 8% longer than at the start.

**On Norm's saved recordings** (movement numbers from ten sessions, played as someone who never sees the gates): Go lit in all ten, 24 to 37 s from the start of the breathing trace. Sitting still it then stayed lit 80 to 100% of the time; in the two Moving sessions, about a third. In sessions without large movements the course had 5 to 7 gates a minute and nothing in sight for 6 to 44% of the time, mostly around holds.

**Not known:** how the new first screen does live, and whether gates this close feel like steering.

## Version 0.4 (2026-12-30): a softer duck, and a pond that answers sitting still

**Asked for by Norm:** a game as engaging as it can be with the camera's view of the breath coming first, and even less acceleration up and down. Opus and Fable each wrote a design without seeing the other's. Both said the same: the fun way to fly should be the way the camera reads best. This version is the first two of six steps. Norm said to build it before anyone had sent numbers from 0.3.

**Softer duck**

- Two smoothings instead of one, and a usual breath crosses less of the sky (about 0.7 instead of all of it). More smoothing alone cut the sharpest pushes by only a quarter, because the game then stretched the movement back out.
- On ten recordings, the sharpest pushes (95th percentile) of Gentle are 48% of those in 0.3. Floaty is 35%. Quick is now close to the old Gentle (88%). The old Quick is gone.
- The cost is delay: Gentle now answers in about 0.65 s, not 0.36 s. Gates are placed later to match.

**Holding pays less**

- After a pause 1 s longer than the player's own usual pause (from the first six breaths, then fixed), the duck drifts to the middle. Any breath takes it up or down again, and the drift never works against the breath.
- The heights needed no longer overlap: over 0.53, 0.57, 0.62; under 0.47, 0.43, 0.38. A duck parked in the middle clears nothing. In 0.3 it cleared a third.
- An invented player who moves quickly and then waits clears, in 0.3 and 0.4: 97 and 96% with short waits, 91 and 80%, 90 and 68%, 96 and 74% with the longest. So holding still works to a degree.

**The pond**

- Sitting still while breathing clears the water to a mirror in 20 s. Then an animal comes out now and then: otter, swan, fawn, turtle, frog, a leaping fish. The end screen names them.
- A movement breaks the mirror in about a second, the animal slips away, and the ducklings scatter. They swim back one at a time once the breath is found. None is lost and no count drops.
- A long held breath dulls the mirror and brings nothing out. It scatters nobody.
- Every duckling now shows: the newest fly behind, the rest swim below. Before, only about five fitted on the screen.

**Simulated** (8 flights per cell, Gentle, usual breath 3.5 to 8.5 s): careful players clear 89 to 91%, clumsy 62 to 72%; ignoring 54 to 57% and 39 to 44%; luck 31 to 35%. This is a little harder than 0.3 (93 to 96% and 65 to 79%). The mark in the steering test was lowered from 88 to 84% for this. Breaths 1 to 10% longer than at the start.

**On ten recordings** (played as someone who never sees the gates): the duck was drifting 0 to 7% of the time in most sessions and 11 to 23% in those with holds or moves. The pond was a mirror for 57 to 85% of the time in the steady, small and Changing pace sessions, and never in Moving or Changing position.

**Watch for:** the drift teaching people never to pause (take it out if pauses or breath length change by more than 15% over the first three flights); people going stiff to please the pond; whether the longer delay is noticed.

**Next, in order:** four ponds with a landing between; islands passed on either side; take off with the flock (three cued wingbeats, a check of the camera in every flight); mist. **Left out on purpose:** trails to follow (a pacer drawn as a curve), rising speed, leaderboards, points for slow or deep breaths.

## Version 0.5 (2026-12-31): more room between obstacles, and a smaller area that counts

**Asked for by Norm:** the obstacles were a bit too close together, and what counts as a hit should sit tighter around them.

- **Spacing:** the next obstacle is now one breath or one and a half away (sometimes two for quick breathers), never half a breath. The closest pairs stand about twice as far apart, and the average gap is about a third longer. 36 obstacles instead of 48, so a flight lasts about as long as before. A usual breather meets about 8 a minute, not 10; a slow one about 5, not 6 to 7.
- **What counts:** the drawings are unchanged. Height is checked over half the width it was, and the tip may be brushed (2% of the sky). In simulated flights compared with the drawn pixels, 5 to 18% of the misses in 0.4 came while the duck touched nothing at the obstacle. Now none do. In return, 4 to 12% of the cleared ones show a light brush.
- **The middle still clears nothing.** The two sides stay apart even with the brush let off.
- **The sides are still not judged.** The duck is wide, so its beak or tail often passes over the side of an obstacle it has cleared, on a phone most of all. Counting that would make the game far harder.
- **A fault from 0.4, put right:** a flicker of the signal restarted the pause clock, so in many held breaths the duck never drifted to the middle. Only a movement longer than 0.3 s now ends a pause. In eight simulated holds it reached the middle in all eight.

**Simulated** (6 flights per cell, Gentle, usual breath 3.5 to 8.5 s): careful players clear 95 to 98%, clumsy 67 to 81%; ignoring 63 to 72% and 43 to 53%; luck 39 to 43%. Easier than 0.4 for everyone, and breathing in time without looking clears more, because obstacles a whole breath apart fit an even rhythm. Breaths 1% shorter to 8% longer than at the start. The breath-holding player also gains, by 2 to 16 points; the wider spacing itself gave no advantage to holding.

**Compare numbers only within a version.** Scores from 0.5 will be higher than from 0.4 for the same flying.
