# Storyboard (Opus): "One minute counts"

## 1. The one-line message

**"Play with what's here. One minute counts."**

It names the stance (play), the object (what's here: this moment, in any sense) and the reward model (one unit is a whole visit). It promises nothing about mood.

Rejected:
- *"Your mind, reflected"* (today's /platform heading): it describes a mirror, says nothing about play or brevity, and puts the dashboard ahead of the practice.
- *"Build a mindfulness habit, one game at a time"*: striving register, and it makes the habit the goal; the log becomes the thing to protect (Silverman & Barasch 2023).
- *"A minute of play for a better day"*: an outcome promise the evidence can't support (Schumer et al. 2018: g = 0.04 after bias correction).

## 2. The concept

**Play first, then the check-in, then the bridge back to play.** The unit is a *moment*: one check-in or one game of any length, counted once and never taken away. Each moment drops a ring into your Ripple's pond, coloured by its sense (sight, sound, breath, feeling, time, what matters). The pond only fills, the week is a fresh tide line, and nothing counts consecutive days. The practice × mood feedback compares **the check-in after a day you played** with **the check-in after a day you didn't**, within one person. It is raw dots until there are 10 on each side, then a sentence with a range. The Walsh, Saab & Farb 2019 pre/post pair lives in a consented micro-randomised study with a neutral-pause arm. It never becomes a chart.

## 3. Storyboard frames

### Moment A: the first 60 seconds (guest)

**Frame 1. The door: /platform, rewritten.**

```
┌──────────────────────────────────────────────────────┐
│ [RADlab logo]                         Sign in        │
│                                                      │
│ COME, SEE · RADLAB, UNIVERSITY OF TORONTO            │
│                                                      │
│ Play with what's here.                               │
│ One minute counts.                    (serif, 36)    │
│                                                      │
│ Short games for noticing: a sound, a breath, a face, │
│ the edge of your vision. Check in on your mood too,  │
│ and over the weeks you'll see how your days with     │
│ play compare with your days without.                 │
│                                                      │
│ ┌────────────────────┐  ┌────────────────────────┐   │
│ │ Try one minute  →  │  │  See all 12 games      │   │
│ └────────────────────┘  └────────────────────────┘   │
│   (pink, suggested)        (grey, bordered)          │
│                                                      │
│ No account needed for the first minute.              │
│ Nothing is saved until you sign up.                  │
└──────────────────────────────────────────────────────┘
```
- **Copy** as above. The three-game guest carousel moves below the fold.
- **User**: taps "Try one minute".
- **Recorded**: nothing.

**Frame 2. The first minute: Delve, guest cut.**

```
┌──────────────────────────────────────────────────────┐
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
│ ░░░░░░░░░░░░░░░░░░▒▒▓▓█▓▒░░░░░░░░░░░░░░░░░░░░░░░░░ │
│ ░░░░░░░░░░░░░░░░▒▓█ (clearing) █▓▒░░░░░░░░░░░░░░░░ │
│ ░░░░░░░░░░░░░░░░░░▒▒▓▓█▓▒░░░░░░░░░░░░░░░░░░░░░░░░░ │
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
│  Rest a finger or the cursor anywhere.  ┌──────────┐ │
│  Held still, that spot comes clear.     │  Done    │ │
│                                         └──────────┘ │
└──────────────────────────────────────────────────────┘
```
- One Delve image with no intro screen. The game opens straight onto the haze with a two-line caption that fades after 8 s. No timer shows. "Done" appears at 30 s.
- **Copy**: "Rest a finger or the cursor anywhere. Held still, that spot comes clear."
- **User**: rests attention and watches part of the picture surface, then taps Done (or 90 s passes).
- **Recorded**: `sessionStorage` only: `{game:'delve', image, started_at, ended_at}`. Nothing goes to the database before consent.

**Frame 3. The close: name the skill, then the offer.**
- **Copy** (serif): "That's the whole idea." Body: "You let your attention rest, and what was here came clear. Every game on this site is a minute or a few of that, through a different sense. Make an account to keep your minutes, check in on your mood, and see the two side by side over time."
- Formal pair: **[Keep going: make an account]** (pink) **[Back to the games]** (grey).
- **User**: signs up (`/signup?first=delve`).
- **Recorded**: nothing new; the sessionStorage entry rides along.

### Moment B: the first session (new account)

**Frame 4. Welcome and Ripple (existing WelcomeFlow, Welcome copy rewritten).**
- The Welcome step's body becomes: "You've already played one. Here's how the rest works: each game is a short way of noticing something, a check-in records how you're feeling, and your Ripple keeps you company in both. First, meet your Ripple."
- The Ripple step is unchanged.
- **Recorded**: unchanged (Ripple held in state until consent).

**Frame 5. Data and demographics (existing, one consent paragraph added).**
- Add to `CONSENT_DOC`: "If you played a game before signing up, we save that one session as your first, once you agree. After each game you may be asked how it felt (pleasant, unpleasant or neither); answering is optional."
- **Recorded**: `consents`, `demographics` as today. Then, alongside `persistRipple()`, a deferred write of the guest play: one `game_sessions` row (`game_name='delve'`, real `started_at`/`ended_at`) with the new column **`game_sessions.context = 'guest_first'`**.

**Frame 6. "When would a minute fit?" (the Habit step, rewritten).**

```
┌──────────────────────────────────────────────────────┐
│ ONE SMALL THING                                      │
│ When would a minute fit?                             │
│                                                      │
│ Habits grow from a cue you already have.             │
│ Pick the one that's closest.                         │
│                                                      │
│  ( With my first coffee or tea )  ( Between classes )│
│  ( On the commute )  ( Before bed )  ( Other: ____ ) │
│                                                      │
│ ☑ Email me a one-line nudge at that time             │
│    Morning · Midday · Evening    Daily · Weekly ...  │
│                                                      │
│                   ┌─────────┐                        │
│                   │ Next →  │                        │
│                   └─────────┘                        │
└──────────────────────────────────────────────────────┘
```
- **Copy**: eyebrow "ONE SMALL THING"; title "When would a minute fit?"; body "Habits grow from a cue you already have. Pick the one that's closest." Under the reminder controls: "The email holds one link that opens straight into your next minute. Change it or turn it off any time in your Account." With reminders off: "No emails. Your next minute will be waiting when you visit."
- **User**: picks an anchor (optional) and adjusts or keeps the reminder (opted in, daily, as today). The time defaults from the anchor: coffee = morning, between classes = midday, before bed = evening.
- **Recorded**: `ripples.reminder_enabled / reminder_time / prompt_cadence` (existing); new **`ripples.anchor text`**.

**Frame 7. First check-in (existing CheckinFlow, `context='onboarding'`).**
- The Still Water wheel, then the reveal. Finish-screen copy becomes: "One check-in with {name}: two questions about how you're feeling right now. Then one more minute of play, if you want it."
- The reveal drops its **streak** and **points** lines (CheckinFlow.jsx ~L396–400). In their place: "Moment 2. A game and a check-in so far." (count = check-ins + game sessions).
- **Recorded**: `ripple_checkins` as today.

**Frame 8. The bridge: "One more minute?"**

```
┌──────────────────────────────────────────────────────┐
│               [Ripple, neutral face]                 │
│                                                      │
│ ONE MORE MINUTE?                                     │
│ Kite · breath · about 2 minutes                      │
│ Hold to breathe in, hold to breathe out,             │
│ at your own pace. Eight breaths, eight kites.        │
│                                                      │
│ ┌──────────────────────┐  ┌──────────────────────┐   │
│ │   Play Kite  →       │  │   Not now            │   │
│ └──────────────────────┘  └──────────────────────┘   │
│     (pink, suggested)        (grey, bordered)        │
│                                                      │
│ Not now is fine. Today already counts.               │
└──────────────────────────────────────────────────────┘
```
- It replaces the `suggestion` phase, and is **no longer skipped in onboarding** (today `context==='onboarding'` skips it, which is exactly where the bridge breaks).
- **The offer is mood-blind**: a rotation over senses not yet visited this week, preferring "A minute or two" games. Today's "it can help settle things" is an outcome claim, and mood-matching builds the play-when-low confound into the comparison shown later.
- **Copy**: as in the sketch.
- **User**: plays, or taps Not now and lands on the dashboard.
- **Recorded**: if played, `game_sessions` with `context='bridge'`. Nothing is recorded for a decline (see decision 5).

**Frame 9. After any game: "How did that feel?"**

```
┌──────────────────────────────────────────────────────┐
│ [game's own summary screen, unchanged above]         │
│                                                      │
│ HOW DID THAT FEEL?                                   │
│                                                      │
│ ┌────────────┐ ┌──────────────┐ ┌─────────────────┐  │
│ │ Pleasant   │ │ Unpleasant   │ │ Neither         │  │
│ └────────────┘ └──────────────┘ └─────────────────┘  │
│                         ┌──────────┐                 │
│                         │  Skip    │  (grey)         │
│                         └──────────┘                 │
└──────────────────────────────────────────────────────┘
```
- This is a feeling-tone tap (the Sense Foraging week 3 language) about **the game**, not about your mood. Three equal bordered buttons, none suggested, and a grey Skip. After a tap: "Noted: pleasant." Nothing else: no comparison and no praise.
- It is deliberately **not on the check-in's scale**, so it can never be drawn as the "after" end of a before→after arrow, even by accident.
- **Recorded**: new append-only table **`feeling_tones`** (`id, user_id, game_session_id → game_sessions ON DELETE SET NULL, tone ('pleasant'|'unpleasant'|'neither'), created_at`).

**Frame 10. First dashboard: one dot, one mark (n = 1).**
- The Insights widget gains a second tab, **"Your days"** (the slot the never-built "By game" tab was meant to fill). It shows a fixed-axis timeline: one check-in dot and ticks under the axis for today's two games.
- **Copy**: "One check-in so far: Calm, Tuesday 9:12 am. Delve and Kite are marked below it. Check-ins and games land on this same line, and once there are enough on both sides it will compare your days."
- **Recorded**: reads only.

### Moment C: days 2–7

**Frame 11. The return trip: one tap from the existing reminder email.**
- `ripple_reminder` email, same class and cadence, new body: "With your first coffee or tea: Tune is ready, about a minute. [Check in, then Tune →]". The link goes to `/checkin?next=tune&src=email`. Check-in then lands straight on Frame 8 with Tune already chosen.
- Visiting without the email: the dashboard's top card is the same **"Your next minute"** with the pair **[Play Tune →]** (pink) / **[Something else]** (grey, opens /games). This is "pick up where you left off" as a single tap (Irrational Labs/Headspace: the return trip matters more than the front door).
- **Recorded**: `game_sessions.context = 'email' | 'next_card' | 'catalogue'`.

**Frame 12. "This week": the pond, no streak.**

```
┌──────────────────────────────────────────────────────┐
│ THIS WEEK                          ALL TIME          │
│      ○ ◎                           11 moments        │
│    ◎   (pond)  ○                   5 senses visited  │
│      ○   ◎                                           │
│                                                      │
│ 6 moments this week: 3 check-ins, a breath (Kite),   │
│ a sound (Tune), a face (Face Read).                  │
│ Senses not yet visited: time, what matters.          │
└──────────────────────────────────────────────────────┘
```
- One ring per moment, hue by sense. Rings land, but they never fade or vanish.
- **Copy**: "{n} moments this week: {list}." Then "Senses not yet visited: {list}." (An invitation by variety, not a target. It disappears once all six are visited.)
- It replaces the widget's "streak" stat. Totals stay: check-ins, moments, senses.
- **Recorded**: reads `ripple_checkins`, `game_sessions`; sense comes from a new `sense` field in `games.js`.

**Frame 13. A missed day, a missed week.**
- **Missed day**: nothing at all. No copy, no gap highlighted in the pond, nothing to repair.
- **Missed week or longer**: the first visit of a new week shows one line above "Your next minute": "New week. The pond keeps everything you've put in it. Here's a minute, if you want it." Under a small "About habits" link: "A missed day doesn't undo anything. In a study of people forming a new daily habit, missing one day did not materially change how automatic it became (Lally et al., 2010)."
- The reminder email never mentions absence. No email is ever "we haven't seen you".
- **Recorded**: nothing.

### Moment D: feedback appears and matures

**Frame 14. n = 5: dots on a line.** (Copy in §5.) Timeline only: five dots on a fixed axis and game ticks beneath them.

**Frame 15. n = 15: two strips, no line through them.** (Copy in §5.) The dots split into "after a day you played" and "after a day you didn't", with how low each day started. No means.

**Frame 16. n = 40: the comparison, with its range, beside "our studies".** (Chart and copy in §5.)

### Later

The "By game" view lists the feeling-tone tallies per game ("Tune: 9 pleasant, 2 neither, 1 unpleasant"). It describes what each game felt like and helps someone choose. It is never a mood claim. Ripple unlocks arrive unannounced when you first visit a sense (see §4).

## 4. The reward model

**What accumulates**:
- **Moments**: every check-in and every game session of any length, each counted once.
- **Senses visited**: sight, sound, breath, feeling, time, what matters.

Both only go up. The week is a frame for "this week" and never a target.

**What's visible**: the pond (Frame 12), "{n} moments this week", "{n} moments all time", "{n} senses visited". **Not visible**: the consecutive-day streak (the `ripples.streak_*` columns stay and are still written, for research) and points on the check-in close.

**What a game pays**: one ring and, the first time you visit a sense, an unannounced Ripple item ("Something new in {name}'s wardrobe."). The points economy keeps running underneath and unlocks the same items, but it is no longer announced per action.

**Missed day**: nothing changes and nothing is said. **Missed week**: a fresh-start line and the same one-tap next minute (Frame 13).

**Research lessons followed**:
- **Lally et al. 2010**: a miss doesn't undo a habit, so the copy can say so.
- **Duolingo's decoupling** (A2.3): one game of any length is a full moment, with no daily goal.
- **Silverman & Barasch 2023**: no consecutive-day count is shown, so nothing can break.
- **Deci, Koestner & Ryan 1999**: per-action points leave the screen and unlocks become unexpected. Acknowledgement is informational ("Noted: pleasant"), never controlling.
- **Cearns & Clark 2023** (B7): the visible measures are frequency and variety, never minutes.
- **Dai, Milkman & Riis 2014**: the week is the fresh-start frame.
- **Finch** (A2.6): the Ripple never says it missed you.
- **Baumel et al. 2019**: every visit is complete on its own ("Today already counts").

## 5. The feedback design

### The tension, resolved

**Collect the pre/post pair only where its comparison exists. On the site, compare days, not moments.**
- The Walsh, Saab & Farb (2019) pre→post design is worth replicating, but a lone pre→post difference shows a lift when nothing happened (expectancy, regression to the mean, mood decay).
- So the pair moves into an **opt-in, REB-approved micro-randomised study** in the same flow (Klasnja 2015): a game or a neutral one-minute pause, pre-rating shown or not. There it has its control, and results reach users only as lab findings.
- The public feedback uses **consecutive check-ins**: Research B's "after a game vs. after a pause, within-person, matched on gap".

### Pairing rules (`practiceMood()` in `metrics.js`)

- **A pair** is two consecutive check-ins one to three days apart. Longer gaps are excluded, which matches the two sides on gap.
- **"After play"**: at least one game session ended between the two. **"After no play"**: none did.
- **A game ending under 10 minutes before the second check-in voids the pair**, so no mood rating in the comparison sits straight after a game. The arrow can't form in the data, let alone on screen.
- **The outcome** is the second check-in's valence: `composite_x × 3`, so one unit is about one step on the 7-point wheel (−3 unpleasant to +3 pleasant).
- **Starting level** is reported on its own: the first check-in of each pair against the person's median.

### The chart

It is one chart throughout and only gains layers:
- a fixed y-axis (−3 to +3, labelled "more unpleasant" and "more pleasant") that never rescales;
- every raw check-in as a dot;
- each game as a tick under the axis.

From n = 15 the dots also appear as two strips. From ≥10 per side, each strip gets a mean line and its range.

```
 YOUR DAYS · 40 check-ins since Oct 2
 more pleasant  +3 ┤
                +2 ┤     ·   ·              ·  ·
                +1 ┤   · ·━━●━━· ·        · ·━●━· ·
                 0 ┼────────────────────────────────────
                -1 ┤    ·    ·    ·         ·    ·
                -2 ┤        ·                 ·
 more unpleasant-3 ┤
                    after a day you    after a day you
                    played (14)        didn't (19)
        ━━ = plausible range of the average   ● = average
```

### Stages and exact copy

**n = 1** (Frame 10):
> "One check-in so far: Calm, Tuesday 9:12 am. Delve and Kite are marked below it. Check-ins and games land on this same line, and once there are enough on both sides it will compare your days."

**n = 5** (Frame 14):
> "5 check-ins over 9 days, and games on 3 of those days. These are your dots as they are. A comparison needs at least 10 check-ins on each side (after a day you played, after a day you didn't), so this view doesn't draw one yet."

**n = 15** (Frame 15), e.g. 6 after play, 7 after no play, 2 unpaired:
> "15 check-ins. 6 followed a day you played and 7 followed a day you didn't. That's too few to compare, so no averages are drawn. One thing worth knowing: on 4 of the 6 days you played, the check-in before the game was below your usual. Moods that start low tend to drift back toward usual on their own, whatever happens in between, so a later higher dot isn't evidence by itself."

**n = 40** (Frame 16), ≥10 per side, interval includes zero:
> "From your 14 check-ins after a day you played and 19 after a day you didn't, mood averaged 0.4 steps more pleasant after playing. The plausible range runs from −0.3 to 1.1, so this is not yet a pattern. 9 of your 14 play days started below your usual."

The same stage, interval excludes zero:
> "From your 14 check-ins after a day you played and 19 after a day you didn't, mood averaged 0.7 steps more pleasant after playing. The plausible range runs from 0.2 to 1.2, so across your days this is a pattern. It doesn't show that the games caused it: you may play more on days that were already going well."

**Beside it, boxed separately, headed "In our studies, on average"**:
> "In the lab's Wildflowers study (Walsh, Saab & Farb, 2019), people rated their mood a little higher after each session than before it (r = .14). Part of a lift like that comes from expecting one: a sham meditation produces it too (Zeidan et al., 2010). That's why your own view compares days rather than before and after, and why your days may not match the average."

### How it avoids the traps

- **Expectancy and demand**: no rating sits next to a game (the 10-minute void), the post-game tap is about the game rather than mood, and no copy says a game helps.
- **Regression to the mean**: no change score from a low start. Starting levels are stated in numbers, and n = 15 explains RTM before any average appears.
- **Selection**: the bridge offer is mood-blind, and the pattern sentence names the confound.
- **Small n**: no average below 10 per side, "pattern" only when the 95% interval excludes zero, and n always stated.
- **Missing logs**: the copy says "your 14 check-ins", never "your days".
- **Crisis pathway (spec §5.5)**: if the §5.5 threshold is met, this view shows the support line (`src/lib/supportResources.js`).

## 6. What it reuses and what it changes

**Reused unchanged**: the WelcomeFlow Ripple, Data and Demographics steps and their deferred-write pattern; CheckinFlow's wheel, items, intentions and save; `ripple_reminder` (same class and cadence); `game_sessions` and every game; `GameIntro` / `GameCard`; the Insights circumplex tab and `takeHome()`; the points and unlock economy (now unannounced).

**Changes, in order of size**:
1. **`/platform`**: new hero (Frame 1) and the guest carousel moved down.
2. **Guest Delve cut**: a `guest` prop on Delve (no intro, one image, no DB writes, sessionStorage summary) and an unprotected route `/try`. It is the only game guests can play.
3. **WelcomeFlow**: Welcome copy; one `CONSENT_DOC` paragraph (bump `CONSENT_VERSION`); deferred write of the guest session after consent; the Habit step becomes Frame 6 (anchor chips); the Finish copy.
4. **CheckinFlow**:
   - drop the streak and points lines from the reveal and add the moment count;
   - replace `QUADRANT_OF` / `GAME_SUGGESTION` (mood-matched, outcome copy) with a rotation picker over `games.js`;
   - stop skipping the bridge in onboarding;
   - honour `?next=`;
   - make "Maybe later" a formal grey button ("Not now"), which it is not today.
5. **Every game's summary screen**: append the `FeelingToneTap` component (Frame 9), one shared component.
6. **Insights widget**:
   - a second tab "Your days" (timeline, strips, the `practiceMood()` sentence, the "our studies" box);
   - the "This week" pond replaces the streak stat;
   - a "Your next minute" card above the widget.
7. **`games.js`**: add a `sense` field to each of the 12 entries.
8. **`ripple_reminder`**: the email body names the anchor and links `/checkin?next=<slug>&src=email`.
9. **Schema (one migration, to `main` per the Supabase rule)**:
   - `game_sessions.context text`;
   - `ripples.anchor text`;
   - new `feeling_tones`: RLS "own rows" on `user_id`; `GRANT SELECT, INSERT … TO authenticated, service_role` (append-only, so no UPDATE or DELETE); the two response-table triggers; an entry in `responsesAppendOnly.test.mjs` `RESPONSE_TABLES`.

**Not changed**: one check-in per local day (`UNIQUE (user_id, local_date)`) stays. This design never needs a second mood rating on the same day, which is part of why it chose day pairs.

## 7. Risks and open decisions for Norm

1. **Pre/post only inside a study?** Approve keeping the Walsh-style pre/post pair out of the public feedback and running it as an opt-in micro-randomised study (game vs. neutral one-minute pause) under REB. The alternative is showing pre/post on the site, which this design argues against.
2. **Keep the guest's first play?** Write the pre-consent Delve session as the first `game_sessions` row once consent is given (the same pattern as the deferred Ripple write), or discard it and count the account's first game as the first moment.
3. **Hide the streak and per-action points.** This amends Ripple spec §5.2 ("current streak secondary") to "streak not shown", and turns unlocks into unannounced gifts. The columns keep being written either way.
4. **Mood-blind bridge offer.** Approve replacing the mood-matched suggestion map with a sense-rotation picker. Mood-matching invites outcome copy and builds the play-when-low confound into the comparison.
5. **Record declined offers?** A one-row-per-offer log (offered game, accepted or declined) costs a small table and would let the lab study the bridge itself, the problem the live numbers point at (137 of 264 never played). Without it, only acceptances are visible.
6. **The interval method and the thresholds.** Approve ≥10 per side, a 1–3-day gap window, the 10-minute void, valence as `composite_x × 3`, and a 95% interval from a week-block bootstrap (a plain Welch interval ignores autocorrelation and runs too narrow). Confirm that the §5.5 crisis trigger ships before "Your days" does.
