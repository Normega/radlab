# Storyboard (Fable): "Two looks and a minute of play"

## 1. The one-line message

**"Come, see what's here. One minute of play with whatever you are sensing right now."**

Rejected:
- *"Your mind, reflected"* (the current /platform line): a mirror invites self-assessment, and it says nothing about play or the senses.
- *"Train your attention in a minute a day"*: "train" and "a day" set a target, and the Duolingo evidence says a goal is a barrier to starting.
- *"Play your way to a calmer mind"*: an outcome promise, which the house rules and the g = 0.04 corrected effect both rule out.

## 2. The concept

A **visit** is the unit, and a visit has three beats: **look, play, look**. You say where your mood is (Still Water, 20 s), you play one short sensory game (1–2 min), you say where your mood is again (10 s). That is a whole visit, and one visit is complete on its own. Every finished practice drops one **pebble** into your Ripple's pond. Pebbles only accumulate, are coloured by the kind of practice, and are never counted per day. About one visit in four, the suggested middle beat is **a plain minute** (the pond, nothing to do) instead of a game. The plain minute is what makes the feedback honest: it is the "after a pause" that a game's two looks get compared against. So the pre/post rating is *collected* from the first visit, and no pre→post arrow is ever *drawn*. The two looks stay raw dots until there are enough plain minutes to compare them with.

## 3. Storyboard frames

### A. The first 60 seconds

**Frame 1. /platform hero (guest).** Replaces the "Your mind, reflected" headline and the three-game carousel.

```
┌──────────────────────────────────────────────┐
│ COME, SEE                        [RADlab logo]│
│                                              │
│  Come, see what's here.                      │
│  One minute of play with whatever            │
│  you are sensing right now.                  │
│                                              │
│  ┌────────────────────┐ ┌─────────────────┐  │
│  │ Try it · 40 seconds │ │ Sign in         │  │
│  └────────────────────┘ └─────────────────┘  │
│  No account needed. Nothing is saved.        │
└──────────────────────────────────────────────┘
```
- Copy: as drawn. Primary button pink, "Sign in" the greyer bordered button.
- User does: taps "Try it · 40 seconds".
- Recorded: nothing.

**Frame 2. The guest taste (Delve, 40 s).** A hazy image fills the screen. One line above it: **"Rest your eyes anywhere. See what comes clear."** No score, no timer shown. At 40 s the image holds and fades to Frame 3.
- User does: looks, moves the pointer or a finger.
- Recorded: nothing (guest mode writes no `game_sessions` row).

**Frame 3. Naming what just happened.**
- Copy: **"That was it."** / "You rested your attention on something and it came clearer. Every game here is a small version of that: looking, listening, breathing or feeling, for a minute, with nothing to get right." / "With an account you get a Ripple, a companion that keeps your place, and a record of where your mood was before and after you play."
- Buttons: **"Make my Ripple →"** (primary), **"See all the games"** (greyer, to /games).
- Recorded: nothing.

**Frame 4. /welcome, step WELCOME (recopy only), then RIPPLE, DATA, DEMOGRAPHICS unchanged.**
- Copy replacing the current info box: "A visit here has three parts. You look at how you feel. You play for a minute. You look again. First, meet your **Ripple**, who keeps you company for all three." / "After that, two quick things: how your data is used here, and a few questions about you."
- DATA step gains one consent sentence: "On some visits we will suggest a plain minute instead of a game, so that your games have something to be compared with."
- Recorded: `ripples`, `consents`, demographics, as today.

**Frame 5. /welcome, step HABIT (recopy; same controls).**
- Eyebrow: "WHEN WOULD THIS FIT". Title: **"Pick a moment you already have"**
- Body: "A visit takes three minutes. It sits most easily beside something you already do: the first coffee, the bus, the gap before a lecture. Choose the part of the day and we will send one short email then. A day without a visit changes nothing here."
- The existing checkbox, frequency pills and Morning / Midday / Evening pills stay. Off-state line stays: "No emails. {name} will simply be here when you visit."
- Recorded: existing reminder preference columns.

### B. The first session

**Frame 6. FINISH, then the first look.** FINISH copy: "Your first visit with {name}: a look, a minute of play, a look. About three minutes." Button: **"Start with a look →"**. Then the existing Still Water wheel with one new eyebrow, "FIRST LOOK", and the existing two ratings.
- Recorded: `ripple_checkins` row as today, plus a `mood_looks` row (new table, `kind = 'before'`).

**Frame 7. The bridge (replaces the reveal's single Continue).** This is the frame built for the 127 people who checked in and never played.

```
┌──────────────────────────────────────────────┐
│ FIRST LOOK                                   │
│   [wheel with your dot]     [Ripple's face]  │
│   energy   calm · a little                   │
│   tension  settled · some                    │
│                                              │
│ That is where you are. Now a minute of play. │
│                                              │
│ ┌──────────────────────┐ ┌────────────────┐  │
│ │ Kite · 8 breaths →    │ │ Done for now   │  │
│ └──────────────────────┘ └────────────────┘  │
│ pebbles 1                                    │
└──────────────────────────────────────────────┘
```
- Copy: as drawn. "pebbles 1" replaces the "streak 1d / points +5" rows.
- The suggested game comes from a fixed rotation of the short games (Kite, Contact, Sidelong, Tune, Alongside, Delve), **never from the mood just reported**. Matching the game to mood would tie game choice to the starting point and build regression to the mean into the data.
- User does: one tap into the game. "Done for now" goes to the dashboard with no comment.
- Recorded: nothing new until the game starts.

**Frame 8. The game (Kite).** The shared `GameIntro`, cut to one line when reached from a visit: **"Hold to breathe in. Let go to breathe out. Eight breaths, at your own pace."** Then the game as it exists. No score screen.
- Recorded: `game_sessions` and the game's result table, as today; `game_sessions.visit_id` (new nullable column) links it to the look.

**Frame 9. The second look, and feedback at n = 1.**

```
┌──────────────────────────────────────────────┐
│ SECOND LOOK                                  │
│ Where are you now?                           │
│            [condensed wheel, 2 taps]         │
│ ── after you answer ──────────────────────── │
│   [wheel: ○ first look   ● second look]      │
│   (two dots, no line between them)           │
│                                              │
│ First look: calm, a little low.              │
│ Second look: calm, a little brighter.        │
│ Feelings move over a few minutes with or     │
│ without a game, so one pair is two looks     │
│ and nothing more.                            │
│                     ┌────────────┐           │
│                     │ Continue → │           │
│                     └────────────┘           │
└──────────────────────────────────────────────┘
```
- The first dot is hidden while the second rating is made (guardrail 7: feedback after capture).
- Recorded: `mood_looks` row, `kind = 'after'`, `activity = 'game'`, `game_session_id`, server `created_at`. Inserted, never updated.

**Frame 10. The close.** The pond, seen from above, with two pebbles settling (one rose for the looks, one denim for breath).
- Copy: **"That is a whole visit."** / "Two pebbles in {name}'s pond: one for looking, one for breathing. They stay there." / "Next time: Sidelong, a minute of seeing from the corner of your eye."
- Buttons: **"Go to my dashboard →"** (primary), **"Play Sidelong now"** (greyer).
- Recorded: nothing new; the pebble count is derived (completed check-ins + completed game sessions + plain minutes). `profiles.onboarding_complete = true` as today.

### C. Days 2–7

**Frame 11. The return, one tap.** The existing `ripple_reminder` email, recopied; no new email class.
- Subject: **"A look and a minute, when it fits"**
- Body: "{name} has today's minute ready: Sidelong, seeing from the corner of your eye. Three minutes start to finish." Button: **"Start today's visit →"**. Footer: "Change or stop these emails in your Account."
- The link lands on `/checkin`, which now runs look → bridge → game → look without passing through the dashboard. The dashboard carries the same thing as its top card: **"Today's visit: Sidelong · 1 min"** with **"Start with a look →"**.
- Greeting line by gap (templated, about the user): same day, "Back again. The pond is open."; after 1–6 days, "Good to see you."; after 7 or more, "Good to see you. Your 7 pebbles are where you left them."
- Recorded: as Frames 6–9.

**Frame 12. The first plain minute (about the fourth visit).**

```
┌──────────────────────────────────────────────┐
│ TODAY'S MINUTE                               │
│ A plain minute                               │
│                                              │
│ The pond, for 60 seconds. Nothing to do      │
│ and nothing to notice on purpose. It gives   │
│ your games something to be compared with.    │
│                                              │
│ ┌──────────────────────┐ ┌────────────────┐  │
│ │ Take the plain minute │ │ Play Tune      │  │
│ └──────────────────────┘ └────────────────┘  │
└──────────────────────────────────────────────┘
```
- User does: either. Choosing the game is recorded and never remarked on.
- Then a still pond for 60 s, then the second look. After-copy: "First look: tense, some. Second look: tense, a little. That was a minute with no game in it."
- Recorded: `game_sessions` row with `game_id = 'plain_minute'`; `mood_looks.activity = 'pause'`; `mood_looks.suggested = 'pause' | 'game'` so the randomised suggestion and the actual choice are both kept.

**Frame 13. The week on the dashboard.** The pond sits above the Insights widget. One Space Mono line under it: **"THIS WEEK  3 visits · breath, sight, sound"**. On Monday the line resets and reads: **"NEW WEEK  The pond holds 9 pebbles."** The pond itself never resets.
- User does: taps a pebble to see what it was ("Kite, Tuesday").
- Recorded: nothing; derived.

### D. The feedback appears

**Frame 14. n = 5 pairs: the "Play & mood" tab** (the planned, unbuilt "By game" tab in `InsightsWidget`).

```
PLAY & MOOD                          5 pairs
pleasant +3 ┤
            ┤        ●           ●
          0 ┤  ○──   ○     ●     ○      ◆
            ┤  ●           ○            ◇
unpleasant−3┤
             game   game  game  game  plain
             Mon    Tue   Thu   Sat   Sun
○ first look  ● second look (game)  ◇◆ plain minute
```
- Each visit is a vertical pair on a **fixed** −3 to +3 pleasant axis, in date order, with a faint dashed line at the person's usual mood (mean of all first looks).
- Sentence: **"5 pairs so far: 4 after a game, 1 after a plain minute. 3 of your 4 games began below your usual mood. There is nothing to compare yet; these dots are the whole record."**

**Frame 15. n = 15 pairs: the drift-back sentence.** Same chart, more columns, plus a second sentence computed from the person's own pairs.
- Sentence: **"15 pairs: 11 after a game, 4 after a plain minute. 9 of the 15 began below your usual mood, and 7 of those 9 rose. 6 began above it, and 4 of those 6 fell. Looks drift back toward your usual, with a game or without one."**
- Below, in Space Mono: "A comparison of games with plain minutes starts at 10 of each. You have 11 and 4."

### E. Later

**Frame 16. n = 40 pairs: the comparison.**

```
PLAY & MOOD                 30 game · 10 plain
second look, for pairs that began at a similar mood

after a game        ·  · ·:·:|:·:· ·  ·       
after a plain min      ·  ·:|:· ·              
                 −3 ─────── 0 ─────── +3
difference  +0.4   plausible range −0.3 to +1.1
```
- Sentence when the range includes zero: **"From your 30 pairs after a game and 10 after a plain minute, your second look was 0.4 points more pleasant after a game. The plausible range is −0.3 to 1.1, so this is not yet a pattern."**
- Sentence when it excludes zero: **"From your 30 pairs after a game and 10 after a plain minute, your second look was 0.7 points more pleasant after a game. The plausible range is 0.1 to 1.3. This is a pattern in your own visits. It does not show that the game caused it: you knew which minute was which."**
- A separate, bordered panel headed "IN OUR STUDIES, ON AVERAGE" holds the population claim and its citation (Walsh, Saab & Farb, 2019), with the line "An average across people says little about any one person."

## 4. The reward model

- **What accumulates:** pebbles, one per completed practice. A look, a game and a plain minute each count as one. Nothing counts minutes, scores or consecutive days.
- **What is visible:** the pond (total, coloured by kind) and one weekly line naming visits and kinds of sense. The consecutive-day streak leaves the screen; `streak_current` keeps being written so nothing breaks.
- **A missed day:** nothing is shown or said. The weekly line simply has fewer visits.
- **A missed week:** "Good to see you. Your 7 pebbles are where you left them." Monday's "NEW WEEK" line gives a fresh start without a loss. The reminder email steps down on its own: after 7 unanswered sends it goes weekly, after 4 more it stops, and the Account page says so.
- **Points:** the +5 and the avatar unlocks keep working but leave the reveal card. An unlock is announced when it happens, not advertised in advance.

Lessons followed: one unit counts and no daily target (Duolingo streak decoupling); no headline streak (Silverman & Barasch 2023); a miss costs nothing (Lally 2010); informational not contingent feedback, unexpected not promised rewards (Deci, Koestner & Ryan 1999); every visit complete on its own (Baumel 2019); frequency and variety over duration (Cearns & Clark 2023); the week as a fresh start (Dai, Milkman & Riis 2014); the user's own cue instead of a push (Wood & Neal 2007); copy about the user, never the Ripple's feelings (spec guardrail 3).

## 5. The feedback design

**Resolving the tension.** Collect the pre/post pair every visit, as in Walsh, Saab & Farb (2019). Never draw it as a change. The pair becomes evidence only beside pairs around a plain minute.

| Stage | Shown | Sentence |
|---|---|---|
| n = 1 | Two dots on the wheel, no line, no number | "First look: calm, a little low. Second look: calm, a little brighter. Feelings move over a few minutes with or without a game, so one pair is two looks and nothing more." |
| n = 5 | Every pair as raw dots on a fixed axis, plain minutes marked | "5 pairs so far: 4 after a game, 1 after a plain minute. 3 of your 4 games began below your usual mood. There is nothing to compare yet; these dots are the whole record." |
| n = 15 | Same chart plus the drift-back counts | "15 pairs: 11 after a game, 4 after a plain minute. 9 of the 15 began below your usual mood, and 7 of those 9 rose. 6 began above it, and 4 of those 6 fell. Looks drift back toward your usual, with a game or without one." |
| n = 40 | Two dot rows, a difference and its range | "From your 30 pairs after a game and 10 after a plain minute, your second look was 0.4 points more pleasant after a game. The plausible range is −0.3 to 1.1, so this is not yet a pattern." |

The stages are gated on counts per condition, not on total n: the comparison needs 10 game pairs and 10 plain pairs, which a one-in-four suggestion reaches at about 40.

**Regression to the mean** is handled three ways. The suggested game never depends on the reported mood. The n = 15 sentence shows the drift-back in the person's own data before any comparison exists, so the comparison arrives already understood. The n = 40 number compares second looks between conditions adjusted for the first look (second look regressed on first look and condition, within person, bootstrap interval over pairs), and only pairs with the second look within 10 minutes of the first count, which matches the time gap.

**Expectancy** cannot be removed, because the person knows which minute was the game. So the copy says it ("you knew which minute was which"), the word "helps" never appears, and the population claim lives in its own cited panel. The plain minute is suggested at random, not chosen by mood, and both the suggestion and the choice are stored, so the lab can later analyse by what was suggested.

## 6. What it reuses and what it changes

Reused as is: Ripple creation and naming, consent, demographics, the Still Water wheel and reveal, `GameIntro`, every game, `game_sessions`, `ripple_checkins`, the reminder cron, the Insights widget's Emotion tab and `takeHome`.

Changes:
1. `/platform`: new hero copy and a guest 40-second Delve that writes nothing (Frames 1–3).
2. `WelcomeFlow.jsx`: copy only on WELCOME, HABIT and FINISH; one consent sentence on DATA. No step added or reordered.
3. `CheckinFlow.jsx`: the reveal's Continue becomes the bridge pair (Frame 7); the card shows "pebbles" in place of "streak" and "points"; a condensed second look follows a game launched from a visit.
4. New table `mood_looks` (append-only response table: the two response triggers, an entry in `RESPONSE_TABLES`, explicit grants, own-rows RLS, nullable `schedule_id`). Columns: `user_id`, `visit_id`, `kind`, `activity`, `suggested`, `game_session_id`, `pa`, `na`, `composite_x`, `composite_y`, `created_at`.
5. `game_sessions.visit_id` (nullable) and one hidden catalogue entry, `plain_minute`, in `src/data/games.js`, plus a `visitRotation` list of the short games.
6. `InsightsWidget.jsx` and `metrics.js`: build the planned tab as "Play & mood", with a `playMood(looks)` function beside `takeHome` that returns the counts, the drift-back tallies and, at 10 and 10, the adjusted difference and range.
7. Dashboard: a "Today's visit" card and the pond with its weekly line.
8. `ripple_reminder`: new subject and body, a deep link into the visit, and the step-down rule.

## 7. Risks and open decisions for Norm

1. **The plain minute as a randomised suggestion.** It is a micro-randomisation inside a consented platform. Decide: randomise one visit in four (needs the consent sentence and probably an REB amendment), or offer the plain minute as a standing choice only (no amendment, but self-selected and far slower to reach 10).
2. **A guest game that saves nothing.** Delve becomes playable without an account. Decide: allow it, or keep the account wall and move the taste to straight after sign-up.
3. **Taking the streak and points off the reveal card.** Guardrail 2 already puts totals first. Decide: hide the streak everywhere, or keep it as a secondary line on `/ripple`.
4. **Rotation instead of mood-matched suggestions.** Spec §4.3 has the Ripple suggest a game matched to state. That confounds the feedback. Decide: rotation always, or mood-matching only for games launched outside a visit.
5. **Two looks per visit against rating fatigue.** Eisele (2023) reports flattening with repetition. Decide: second look on every visit, or on visits until the person reaches 40 pairs and one in two after that.
6. **The reminder step-down.** It changes when existing subscribers get email (fewer, never more). Decide: apply to everyone, or only to accounts created after launch.
