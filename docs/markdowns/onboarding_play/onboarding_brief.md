# Brief: a play-first onboarding for the RADlab games site ("Come, See")

## The ask (Norm, 2026-12-09)
Storyboard an onboarding to the radlab.zone games site around one idea: **meeting the present
moment with a sense of play.** Three things it must make clear:
1. A clear message: what this is for, in one breath.
2. Building sensory-engagement habits through games, **rewarding many brief practices over time**.
3. Giving people **feedback on how their practice and their mood check-ins intersect**.

## What exists today (from website.md, repo F:\gits\radlab_project\radlab, branch main)
- **Hub** at radlab.zone has three cards: Come, See (games), UTMaps, Our Lab. The games' About page is `/platform`
  ("Your mind, reflected"), with a guest-only carousel of three games.
- **`/games`** is a public read-only catalogue (`src/data/games.js` is the single source of truth). Guests see every
  card, and "Sign up to play →" routes to /signup. Cards are sorted by category (emotion, breath, attention, values) or duration
  (A minute or two / Three to five minutes / At your own pace). One shared `GameCard`, one shared intro screen
  (`src/games/shared/GameIntro.jsx`: eyebrow, serif title, lead, visual, numbered steps, CTA).
- **The catalogue** (game, roughly how long, what it practices):
  - Still Water (~1 min): the mood check-in. Two diagonal ratings on a feeling wheel: "How good or energised"
    (Sad 1–7 Excited = positive activation) and "How settled or on-edge" (Calm 1–7 Tense = negative activation).
    An expressive face reveals the composite mood.
  - Face Read (~2 min, 10 trials): name an animated face's feeling and intensity. Unlocks after Still Water.
  - Contact (~1 min): breathe in sync with your Ripple. Gates Ebb & Flow.
  - Ebb & Flow (~4 min): breathe with the Ripple and notice when something changes (interoception).
  - Kite: hold to breathe in or out at your own pace; eight breaths, eight kites.
  - Drift (~3 min): recreate a time interval by feel alone.
  - Pond Watch (~4 min, 60 trials): duck = press, anything else let it pass (go/no-go).
  - Delve / Tune / Alongside / Sidelong (open-ended): the **sense-foraging** family. Rest attention and a hazy image
    or soundscape clarifies; keep company with a drifting light; faint stars visible only in peripheral vision.
    These are the clearest "meet the present moment" games and have no score to chase.
  - Farm Joy (~5 min): values clarification.
- **Ripple**: a companion avatar (FACS-expressive face; species, hair and colours). It is named in onboarding and greets
  the user. Relationship model locked as **"growth partner, not caretaking"**. Points (+5 per check-in, plus games)
  unlock avatar items. Spec: `docs/markdowns/ripple_spec.md`. **Read §4 (UX) and §5 (the eight guardrails)**:
  mood-valence-neutral rewards, non-punitive continuity, no neediness or guilt levers, notification ethics, a crisis
  pathway as a launch gate, data dignity, and feedback only after capture.
- **Current onboarding `/welcome`** (`src/ripple/WelcomeFlow.jsx`): Welcome → Meet your Ripple (customise and name it,
  about 30 s) → Data (consent and ToS) → Demographics → Habit (reminder emails: opted in to daily morning by default; can switch
  cadence or turn them off) → Finish ("Check in with [Name] →" or "Go to Dashboard"). The Dashboard stays gated until the
  first check-in. The onboarding never says what the games are *for* and never has you play one.
- **Daily check-in** (`/checkin`, `CheckinFlow.jsx`): the Still Water wheel, a rotating VAS item, an intention for
  the day, and a follow-up on yesterday's intention (`prev_intention_outcome`). One per local day. Streak fields on `ripples`.
  Reminder emails come from `ripple_reminder` (hourly cron).
- **Dashboard Insights widget** (`src/dashboard/InsightsWidget.jsx`, `metrics.js`): a serif "take-home" sentence
  (check-in consistency over the last 14 days; 7-day mood vs the 21 days before) plus a circumplex history (recency-weighted
  wedges, fading trail of the last 6). A **"By game" tab was planned and never built**. Per-game stats (d′, drift
  ratio, dwell) live only on dashboard game cards. **Nothing today links practice to mood.**
- Data available for practice × mood: `ripple_checkins` (timestamped PA/NA, composite valence/arousal, intention)
  and `game_sessions` (game, start/end, per-game result tables). Both are per user, so they can be joined on time.

## The real numbers (live DB, 2026-12-09)
- 350 public accounts; 309 named Ripples; 1,014 check-ins from 264 people.
- Check-ins per person: **122 once**, 97 two to four times, 36 five to 14, **9 fifteen or more**. Median 2.
- 45 people checked in during the last 30 days. 90 public users played a game in the last 90 days (328 sessions).
- 137 of the 264 who have checked in ever played a game. Half never did.
So the problem is first-week return, and the bridge from check-in to playing a game.

## House rules (non-negotiable)
- **Copy register is non-striving**: name the skill (noticing, returning, resting attention); never promise an
  outcome ("reduce stress", "be happier"). Outcome claims only in an evidence panel, with citations.
- **Definitive copy**: real numbers and committed readings; no "fairly", "mostly", "now and then".
- **No guilt, no punishment for misses.** No pets that get sad, no "you broke your streak". No new email classes
  (ride existing touchpoints: the Ripple reminder email already exists).
- Formal buttons policy: a choice pair is two real bordered buttons, with the non-suggested one greyer; never bare text links.
- Brand: soft pink ground (settled, don't re-propose), one logo (`/RADlab_Logo.svg`), DM Serif Display headings,
  DM Sans body, Space Mono labels; tokens from `/brand`.
- It's a university affective-science lab: research ethics, consent, public non-commercial audience (largely
  undergraduates), no push notifications (web only), and a small team.
- Related framing from the lab's Sense Foraging course (senseforaging.com): two modes, **sensing** and **doing**. Week 3
  uses feeling tone (pleasant / unpleasant / neither) as the primary language. "Sense foraging" is curious, non-goal
  sensing of outer and inner states.
