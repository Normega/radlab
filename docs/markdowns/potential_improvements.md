# Potential improvements: Come, See games site

A holding list of ideas that are not yet decided or scheduled. Each entry says where the detail lives and what
decision it is waiting on. When something is approved, move it into website.md's roadmap; when it is rejected,
strike it here with the date and the reason, rather than deleting it, so the idea isn't re-proposed.

---

## 1. A play-first onboarding: "meeting the present moment with a sense of play" (2026-12-09)

**Status:** ideas only; nothing built. Five decisions for Norm (below).

**Why:** the live numbers (2026-12-09): of 264 people who ever checked in, **122 checked in once**, the median
is 2 check-ins and 9 have 15 or more; **half (127) never played a game**. The `/welcome` flow never says what the
games are for and never has anyone play one. The problem is the second visit and the bridge from check-in to play.

**Detail:** `docs/markdowns/onboarding_play/`:
- `onboarding_brief.md`: the brief both storyboards worked from;
- `research_apps.md`: lessons from consumer apps (Calm, Headspace, Duolingo, Finch, How We Feel, Daylio, Bearable, Oura);
- `research_evidence.md`: the evidence on brief practice, play and honest practice × mood feedback, with citations;
- `storyboard_fable.md` and `storyboard_opus.md`: two independent 16-frame storyboards with exact copy.

**What both storyboards proposed independently (the strongest signal):**
1. **Play before signing up.** A guest plays one Delve minute (40–45 s), with no account and nothing saved. Then one
   sentence names the skill ("That was it." / "That's the whole idea."). New `/platform` hero:
   "Play with what's here. One minute counts." (Opus) or "Come, see what's here. One minute of play with whatever
   you are sensing right now." (Fable).
2. **"When would a minute fit?"** The Habit step asks people to attach a visit to a cue they already have (first
   coffee, between classes), following Wood & Neal on habits forming from a stable context.
3. **A one-tap, mood-blind bridge from check-in to a game.** Today `CheckinFlow.jsx` has a suggestion step, but:
   - it is **skipped in onboarding** (`context === 'onboarding'`);
   - it is mood-matched with outcome copy ("A few breaths in Ebb & Flow can help settle things");
   - it sends tense users to Ebb & Flow, which a new account can't open (it is gated on Contact).
   Replace it with a rotation of short games, and stop skipping it. *This is worth doing even if nothing else ships.*
4. **A pond that only fills.** Each practice adds a pebble or ring, coloured by sense. The streak and the per-action
   points leave the screen (the columns keep being written). A missed day shows nothing; a new week is a fresh start.
5. **The planned "By game" Insights tab becomes the practice × mood view:**
   - fixed axis, raw dots;
   - no comparison until 10 data points on each side;
   - results as numbers with a range, and "not yet a pattern" when the range includes zero;
   - the Walsh, Saab & Farb (2019) finding in a separate "In our studies, on average" box.
6. **The existing `ripple_reminder` email becomes a one-tap deep link** into the next minute. No new email class.

**Where they split:** what "after" means.
- **Fable: look, play, look on every visit**, and about one visit in four randomly suggests a "plain minute" (no game)
  as the comparison. It is informative and randomised, but adds a second rating to every visit and makes the public site an
  ongoing micro-randomised trial (REB amendment).
- **Opus: compare days.** It compares the check-in after a day you played with the check-in after a day you didn't, and adds a
  one-tap "How did that feel? Pleasant / Unpleasant / Neither" after each game (Sense Foraging week 3 language),
  which can't be read as a before→after. Pre/post ratings move into an opt-in REB study with a neutral-pause arm.
- **Claude's recommendation:** Opus's version on the public site, and Fable's look-play-look with plain minutes as the opt-in
  study. At current volumes almost nobody reaches 10 per side, so the early-stage copy matters most, and Fable's
  15-check-in "drift-back" sentence is the best of either.

**Decisions for Norm:**
1. Public feedback: compare days (Opus), or look-play-look with plain minutes for everyone (Fable)?
2. Let guests play one Delve minute before signing up?
3. Hide the streak and per-action points? This amends Ripple spec §5.2.
4. Replace the mood-matched suggestion with a rotation, and stop skipping it during onboarding?
5. Log declined "one more minute?" offers, so the bridge itself can be studied?

---

**Update 2026-12-24.** The suggestion step now covers every mood on the wheel and never points at a locked game.
It was never actually skipped in onboarding: `/checkin` is always opened with `context="manual"`.

---

## 1b. Making a check-in worth doing (2026-12-24)

**Built and live (2026-12-25):** last time beside today; a guess at next time; "Where do you notice this
feeling most?".

**Built, on `dev` for Norm's review (2026-12-25):** an offer of support after three very low check-ins in a row.

**Not built, waiting on Norm:**
- **A better small thing:** attach the intention to a moment ("after lunch, go outside").
- **Check in first:** the first check-in before the paperwork, saving nothing until consent; demographics on a later visit.
- **Reminder emails that carry something:** the "last time" line instead of the same text every day.
- **A class view:** "how the room is arriving", only above a minimum group size.

---

## 2. Visual exploration beyond Delve's single image (2026-12-09)

**Status:** brainstorm. Norm: "delve is kind of boring, the one big image in the background."

**What Delve gets right, and keeps:** stillness is the input (a pointer speed below 55 px/s), the stillness ring
teaches it, there is no score, and revealed regions fade when neglected.

**Why it goes flat:**
- One picture means there is **no choice of where to go**, and choosing where to go is the foraging.
- Once a patch has cleared, **nothing more happens there**, so staying isn't rewarded and leaving has no pull.
- A static image has **no life to discover**. It is a puzzle with nothing hidden.

**Design principles for a slow-exploration game** (drawn from the Sense Foraging construct and the Leapfrog / Nectar work):
- **Several places, not one surface.** The act is choosing where to rest attention, then choosing when to move on.
- **Depth pays off, with diminishing returns.** Staying reveals more layers, then less, so leaving feels natural:
  patch-leaving, as in Nectar, but felt rather than scored.
- **Living, not static.** Things move, breathe, react to stillness, and are different when you come back.
- **Surprise from a large pool.** No two visits are the same, so curiosity has something to work on.
- **No targets, no list, no completion count.** Anything can be noticed, and nothing is "found".
- **Inner senses count too.** Now and then the game turns the attention inward (the construct must include body states).

### Ideas

1. **Doors** (Norm's idea): a small grid of 6–9 doors (a wall, a hallway or an apartment block at dusk).
   - Rest on a door and it eases open: a slow creak, light spilling out.
   - Behind each door is a **living vignette**: a cat asleep in a sunbeam, rain on a window, a kettle about to boil,
     a moth at a lamp, an aquarium.
   - The vignette **only continues while you watch it**: the cat stretches, the kettle steams. Leave and the door drifts shut.
   - Revisit a door and it has moved on: the rain has stopped, the cat is gone and left a dent in the cushion.
     That rewards returning, not just opening everything.
   - One door each visit **wasn't there last time**.
   - Risk: an Advent-calendar urge to open them all. Mitigations: doors close again, there is no count, and the set
     is bigger than any one visit can cover.
   - Measures: breadth vs depth (doors opened vs time per door), revisits, and which kinds of scene draw people back.
2. **Rock pool.** You look into a tide pool from above.
   - Movement ripples the surface and sends everything into hiding. Stillness lets the water settle and the creatures come out:
     a crab edging from under a rock, an anemone opening, a shrimp, sun-glints on the sand.
   - This is how real rock-pooling works, so the mechanic needs no teaching. It also fits the pond and Ripple imagery.
   - Several pools along a shoreline give the choice of where to go. The tide slowly changes what's in each.
3. **Endless zoom.** Rest on any spot and the view slowly zooms into it (Powers of Ten, or Istvan Banyai's *Zoom*).
   - Every scene holds smaller worlds: a meadow, a single flower, a beetle on its petal, the pattern on the beetle's shell.
   - Exploration has depth, and you choose where to go deeper. Moving the pointer away drifts the view back out.
   - Measures: path depth vs breadth.
   - Cost: art. Each layer needs a matched nested image (commissioned, or generated under the Night Safari art-pipeline rules).
4. **Darkroom.** A table holds six photographs, each developing slowly and only while you rest on it.
   - Each develops at its own pace. You choose which to tend, and an untended print fades back.
   - At the end, a feeling-tone tap: keep it or let it fade. That records like and dislike, and can test **like/dislike
     updating** (does a photo you let fade look different next visit?).
5. **Slow change.** A single scene changes very slowly: a shadow creeps, a flower opens, the tide comes in, a
   cloud crosses.
   - Scanning sees nothing; resting sees things move. There is no "spot the difference" quiz and no right answer.
   - It is the visual twin of Ebb & Flow's "notice when something changes", and pairs well with Doors (vignettes that
     change while you're away).
6. **Field notebook.** Any scene; after resting on something, a tap sketches it into a field journal in a pencil style.
   - Nothing is a target: whatever you rest on can be sketched, and the notebook grows across visits.
   - It ties into the onboarding pond as the visible record.
   - Research value: **what people choose to notice** (natural vs built, moving vs still, faces vs textures).
   - Risk: collecting can turn into a checklist. Keep pages unnumbered, with no "N of M".
7. **Night window.** A building across the street at dusk; lights come on in windows one by one.
   - Rest on a window and you drift closer: a plant on a sill, a cat silhouette, someone's lamp.
   - It is cosy and city-scale. It needs care so it doesn't read as voyeurism (animals and objects, never people in rooms).
8. **Sound behind doors.** A cross-sense variant of Doors: some doors open onto a sound rather than a picture
   (Tune's clips), and some onto an inward prompt ("what is your breath doing while you wait?").
   - It puts sight, sound and body in one game, which the construct asks for.

### Overlaps to avoid
- **Sidelong** already does peripheral vision.
- The **SenseCraft** prototype already does a walk with forks chosen by the senses (§29b).
- On senseforaging.com, **LanternLook and Nectar** already do explore/exploit with stakes.
A Delve successor should stay **stakeless**: depth, life and choice, with no harvest.

### Suggested next step
Prototype **Doors** (with slow-change vignettes) and **Rock pool** as two `public/prototypes/` sketches on Delve's dwell
engine (pointer-speed threshold, stillness ring, decay). Use placeholder art, and play both before commissioning any art.
Decide then which one replaces or extends Delve.

**Built 2026-12-09 (Norm chose Doors and Endless zoom):** `/prototypes/doors.html` (Doors, ideas 1 and 5) and
`/prototypes/zoom.html` (Inward, idea 3), placeholder canvas art, on `dev`. Details are in website.md §29b. Open:
- play both and decide which (if either) replaces or extends Delve;
- whether Doors' memory should move from localStorage to the account, so scenes move on across devices;
- what to record (doors opened vs minutes per door, revisits; Inward's path depth vs breadth);
- art direction before any commission;
- Rock pool is still unbuilt.

**Doors as portals (Norm, 2026-12-18):** each door opens on its own world, in its own art style, with a slow
change inside it that plays while watched (alongside the existing between-visit chapters). Pipeline: Blender
scenes rendered as aligned frames (same camera, only light/weather/season moves) and cross-faded by watch time,
moving things as separate layers, motes/ripples drawn live, light spill in the world's colour. Candidate worlds:
kelp forest (sunbeams swing; a turtle crosses), desert observatory in flat travel-poster colour (star trails),
paper-cut forest (autumn to snow), glacier cave (blue to turquoise; a drip), lantern market in rain (lanterns
light one by one), tide pool at dawn (tide rises, anemones open), low-poly floating islands (clouds part, a
waterfall starts), glowing forest at night (fungi light where you rest), **stained-glass hall (built
2026-12-20, `scripts/doors-art/hall.py`; website.md §29b)**, ink-and-watercolour greenhouse (a flower opens),
and the chair room unchanged. Possible measure: some changes too gradual to see moment to moment (gradual-change
blindness, Simons, Franconeri & Reimer 2000), with "did anything change in there?" on leaving. Open: Norm's
verdict on the hall; which world next; a night stage for the hall (candles, moonlit glass); whether Gerold or an
artist should set the style before more are built.
