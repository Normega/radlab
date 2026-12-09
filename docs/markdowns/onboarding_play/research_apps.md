# Research A: lessons from consumer apps

Summary of a research agent's report, 2026-12-09. Source labels: [E] peer-reviewed; [Co] the company's own claim; [T] third-party teardown or blog. Unverified: screen-by-screen onboarding for How We Feel, Balance, Stoic, Breathwrk, Oak, Insight Timer and Pokémon Sleep; no RCT of Tiny Habits.

## 1. Clear message / first run
1. **The first screen is a practice, not a pitch.** Calm opens on "take a deep breath" before any questions, then asks a multi-select "what brings you here" [T]. https://goodux.appcues.com/blog/calm-app-new-user-experience
2. **Ask 2–3 questions that change what you get, then recap.** Headspace asks goal, experience level ("so we can tailor the length of your first sessions") and preferred time, then recaps and suggests a first session [T].
3. **Feeling that something fits you lifts starts, not practice.** In Irrational Labs' test with Headspace, a personalization quiz about doubled course starts (31% to 63%), and precommitment (choosing days and triggers) raised opens by 7.5%. **No variant changed active practice days**, and the precommitment effect faded in 2–3 days, partly because returning users couldn't find their course. **The return trip matters more than the front door: make "pick up where you left off" a single tap** [Co/T]. https://irrationallabs.com/case-studies/headspace-doubled-course-starts/
4. Headspace *removed* its in-onboarding first meditation and reports +10% week-2 engagement [T]. This conflicts with Calm. For a games site, the practice can *be* the door.
5. **Lead with an identity object, not a goal.** Finch: hatch, name and pick a trait for a pet; only then does it suggest goals [T]. Its 40 onboarding steps are criticised.
6. **Name the skill and borrow a framework.** How We Feel builds emotion vocabulary from Yale's Mood Meter: four quadrants, then a word with its definition [T/Co].
7. **Separate emotion from mood.** Apple State of Mind asks for "right now" (an emotion, lasting seconds to minutes) or "today overall" (a mood, lasting hours to days) [Co].
8. Button wording moves behaviour: Duolingo's "commit to my goal" beat "continue" [Co]. That is the evidence; the striving register is not something to copy.
**Anti-patterns:** a paywall or account wall before any experience (Waking Up); personalization theatre (a quiz that routes everyone to the same content); a long setup with every option at once.

## 2. Rewarding brief practice without punishing misses
1. **[E] Lally et al. 2010:** habit automaticity took a median of about 66 days (range 18–254). "Missing one opportunity… did not materially affect the habit formation process." So "a missed day doesn't undo anything" is backed by evidence, not just kindness.
2. **[E] Wood & Neal 2007; Wood & Rünger 2016:** habits come from repetition in a stable context. Without push notifications, the lever is helping people choose their own cue ("after I make tea…").
3. **Lower the bar to one unit.** Duolingo decoupled the streak from the daily goal so that one lesson counts: day-14 retention +3.3%, learners on a streak +10.5% (+19% among new learners). "Establishing a goal appeared to be a barrier to forming a daily habit" [Co]. https://blog.duolingo.com/improving-the-streak
4. **[E] Silverman & Barasch 2023 (*J Consumer Research*, 7 studies):** a logged streak becomes the goal in itself. A broken streak reduces engagement, more so when people blame themselves and less when it can be repaired. Duolingo admits fear of losing a streak deters people from starting one.
5. **Escape valves added after the fact:** Apple lets you pause your rings (watchOS 11); Headspace lets you turn the streak off; Calm lets you restore a broken streak. **The streak itself was the problem.**
6. **Finch's bird never dies** and a miss costs nothing, but its "missed me" notifications felt pushy, and one reviewer said it pulled her toward "performing wellness" (Slate 2026). **Guilt can return through the companion's voice.**
7. **[E] Deci, Koestner & Ryan 1999:** rewards contingent on engagement or completion undermine intrinsic motivation (d = −0.40, −0.36). Informational positive feedback enhances it (+0.33). Unexpected rewards don't undermine it. Controlling praise ("you *should* keep it up") is worse than informational feedback ("you did considerably above average").
8. **[E] Six et al. 2021:** gamified depression apps were no better on symptoms or adherence. **[E] Baumel et al. 2019 (93 apps):** median 30-day retention 3.3%; **breathing apps: median day-30 retention 0.0%**, daily opens 1.6%. **Design every visit to stand alone.**
9. **[E] Dai, Milkman & Riis 2014, fresh starts:** temporal landmarks (a new week or term) spur new starts. "New week" framing is a gentler re-entry.
Fogg's Tiny Habits has no controlled trials; the idea fits, but don't cite it as evidence.
**Anti-patterns:** a consecutive-day streak as the headline metric; points or unlocks paid out for showing up; a companion that is sad or "misses you" (shame with a cute face).

## 3. Feedback linking practice to mood
1. **[E] Walsh, Saab & Farb 2019 (*JMIR Mental Health*, the Wildflowers app; Norm is an author):** mood rose (r = .14) and stress fell (r = −.13) from before to after each session. This is the lab's own precedent for pre/post micro-ratings. Caveats: demand effects, and regression to the mean when someone starts low. https://mental.jmir.org/2019/1/e10844/
2. **Minimum data before showing a pattern:** Bearable shows a correlation after 3 days with and 3 without (recommends 7 each); WHOOP needs at least 5 "yes" and 5 "no" logs; Oura needs 14 of 30 days for a baseline [Co].
3. **Confidence tiers:** Daylio labels each "Influence on Mood" insight Low, Medium or High confidence, says not to take Low "at face value", and splits same-day, previous-day and next-day comparisons [Co].
4. **Hedged but clear wording names a specific mechanism:** Bearable says "Correlations are not causation" and gives a reverse-causation example ("pain medications might be taken on days when you have more pain"). Oura says "Tags won't necessarily have the same impact on you as they do on other members" [Co].
5. **Keep personal and population claims apart:** Oura shows Community Discoveries separately from your own. A lab can do this best of all: "in our studies, on average…" beside the user's own n.
6. Comparing days with and without an activity is the industry standard; none of these apps adjusts for confounders. Present it as a comparison of your own days, not an effect.
7. **[E] Missing logs aren't random** (JMIR mHealth 2025), and the direction varies. A person's average shows only the moments they chose to log.
**Anti-patterns:** unhedged causal headlines ("Breathing improves your mood by 23%"); cross-session comparisons when people play *because* they feel low (regression to the mean); charts by condition with no minimum n or confidence label.

## The 8 lessons that matter most for RADlab
1. Open with the practice itself (one breath or one noticing); a one-sentence explanation names the skill.
2. Every visit is complete on its own (30-day retention about 3%, about 0% for breathing apps).
3. Count kindly and cumulatively, with no consecutive-day streak. Show totals ("moments noticed"), treat the week as a fresh-start frame, never show loss. Cite Lally for "a missed day doesn't undo anything".
4. One unit counts; no daily target.
5. Feedback describes; it doesn't pay or press ("you noticed 4 sounds", not "keep it up").
6. Without push notifications, the return cue is the user's own context ("when would this fit?"), and "pick up where you left off" is one tap.
7. Pre/post micro-check-ins around a game, framed as noticing, not proof (the lab's own Walsh/Saab/Farb design).
8. Show patterns with a minimum n, confidence labels, confounders named plainly, and "your days" kept apart from "our studies, on average".

## A tension between the two research reports (the storyboards must resolve it)
- Research A (apps) favours a **pre/post micro-check-in around one game** as the most defensible link: the lab's own Wildflowers precedent.
- Research B (evidence) says **never show a lone pre→post arrow**. Expectancy and regression to the mean make it look like the practice worked when nothing happened. The honest comparison is after-a-game against after-a-pause, within-person, at n ≥ 10 per condition.
