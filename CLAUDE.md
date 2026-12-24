# RADlab — Claude Code guidance

## Hard gates — no code may open a gate the database has closed

**This is the platform's strongest rule. It outranks convenience, deadlines and "just this once".**

A *gate* is any condition a participant must meet before a session may reach them. The gates are:

| Reason | Closed when |
|---|---|
| `study_inactive` | `studies.active = false` |
| `withdrawn` | the enrollment is withdrawn |
| `screened_out` | their latest screener attempt failed and no newer retake was granted |
| `no_consent` | consent is required, not given, and this is not the entry session (where consent is taken) |
| `enrollment_full` | `studies.baseline_cap` completed entry sessions reached, and they have not completed theirs |
| `gate_incomplete` | an earlier *gate session* is not completed: a session marked `hold` (Liliana's baseline) or one leading straight into a randomize fork (Liliana's midpoint) |

**One decision, in one place.** `schedule_row_block_reason(schedule_id)` (in `supabase/migrations/20261007_hard_gates.sql`) is the only thing that decides whether a session may be sent or opened. It returns NULL (open) or the reason it is closed. Everything that delivers a session asks it, and none of them has its own copy of a gate:

- `send_message` asks before it mints a link or sends anything, so the scheduler, reminders, hold re-sends and the admin "Send reminder" button all get the same answer.
- `SessionEntry` asks `session_entry_block(token)`, the participant-facing form, before the screener, consent form or any step renders.
- Any other code that emails a session link (today, `open-join`'s sign-up email) asks before building the link.

**Rules.**
1. **Never send, link or open a session around the gate.** Don't add a "force" flag, a test bypass in production code, or a caller that skips the check because it "already knows". A new path that delivers a session asks `schedule_row_block_reason` first.
2. **Fail closed.** If the check errors or can't run, nothing is sent and nothing opens. A failed read never counts as "allowed".
3. **A new gate goes into the function, not into a caller.** Add the condition to `schedule_row_block_reason` (a new migration), its reason to `gateClosedMessage` in `SessionEntry.jsx`, and its reason to `supabase/functions/hardGates.test.mjs`.
4. **Exceptions are data, never code.** If Norm decides specific participants pass a gate, record it on their rows in a migration that names his decision. Today the only one is `participant_schedule.resend_note = 'baseline_catchup'` (27 Liliana participants let into Phase 1 before the baseline hold existed). Never add an `if` in a caller.
5. **The materializer schedules; the gate decides.** Not scheduling rows past a gate (`hold`, fork gates, adherence checks) is a courtesy that keeps schedules tidy. It is not the enforcement, and a scheduled row is never permission to send.

`supabase/functions/hardGates.test.mjs` fails CI if a session-link sender stops asking, asks after building the link, or if a gate disappears from the function.

**Why (2026-10-07, Liliana Study 3).** Each gate lived in whichever code happened to be sending, and every path that forgot one leaked: screened-out students had been emailed three study links a day since 2026-09-26; 96 people who never consented had Phase 1 scheduled; and 27 were doing the intervention with no baseline because nothing held Phase 1 back. Nothing errored. It surfaced in a recruitment report.

---

## Every new table gets explicit grants — Supabase stops adding them on 2026-10-30

Until 2026-10-30 a new table in `public` was opened to `anon`, `authenticated` and `service_role` automatically (default privileges), and RLS did the protecting. From that date Supabase stops granting new tables at all, in every existing project (RADlab Main, radlab-academic, senseforaging). **A table created without grants is unreachable through the Data API**: supabase-js, PostgREST and Edge Functions (`service_role` too) get `permission denied` (42501). The migration applies cleanly, so nothing fails until the app silently stops saving.

**So the migration that creates a table also grants it**, right after `ENABLE ROW LEVEL SECURITY` and the policies:

```sql
-- browser access (signed-in participants and staff), still filtered by RLS
GRANT SELECT, INSERT, UPDATE, DELETE ON public.your_table TO authenticated;
-- Edge Functions and scripts
GRANT SELECT, INSERT, UPDATE, DELETE ON public.your_table TO service_role;
-- only if a logged-out page genuinely reads or writes it:
-- GRANT SELECT ON public.your_table TO anon;
```

- **Grant only what the table needs.** An append-only response table gets `SELECT, INSERT` (rule 5 below), not `UPDATE, DELETE`. `anon` is opt-in, never a default: existing tables are all open to `anon` with RLS as the only barrier, and new ones should not repeat that.
- **A table reached only through `SECURITY DEFINER` functions** (no direct client or Edge Function access) needs no grant, and one used only by Edge Functions needs only `service_role`. Say so in the migration with a marker line, which the CI check reads instead of requiring both roles: `-- no-api-grants: public.your_table -- reached only via your_rpc()`.
- **Views and materialized views need the same grants.** Functions are unaffected; their execute privileges are unchanged.
- Existing tables keep their grants. Do not touch them for this.

`src/lib/tableGrants.test.mjs` fails CI if a migration dated 2026-10-30 or later creates a table or view in `public` without granting it to `authenticated` and `service_role` in the same file, or marking it `no-api-grants`.

---

## RLS policy pattern for game tables

Every table that game code writes to must have explicit RLS policies for the `authenticated` role, **and explicit grants (see the section above)**. RLS is enabled on all tables by default — **a table with RLS enabled but no matching policy silently blocks all operations**, with no error surfaced to the client.

### When adding a new game table, always add at minimum:

**If the table has a `user_id` column:**
```sql
CREATE POLICY "own rows"
  ON your_table
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
```

**If the table only has a `session_id` referencing `game_sessions`:**
```sql
CREATE POLICY "own rows"
  ON your_table
  FOR ALL
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM game_sessions WHERE id = your_table.session_id AND user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM game_sessions WHERE id = your_table.session_id AND user_id = auth.uid()
  ));
```

**If the table has a `participant_id` (text) column:**
```sql
CREATE POLICY "own rows"
  ON your_table
  FOR ALL
  TO authenticated
  USING (participant_id = auth.uid()::text)
  WITH CHECK (participant_id = auth.uid()::text);
```

### Auditing

To check for tables with RLS enabled but no policies (the broken state):
```sql
SELECT c.relname
FROM pg_class c
LEFT JOIN pg_policy p ON p.polrelid = c.oid
WHERE c.relkind = 'r'
  AND c.relnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
  AND c.relrowsecurity = true
GROUP BY c.relname
HAVING COUNT(p.oid) = 0;
```

### Background

Discovered May 2026: `stillwater_responses` had an anon-only INSERT policy; `drift_performance` and `drift_trials` had no policies at all. Authenticated users were silently blocked from writing game data with no client-side error.

---

## Disabling a study — `active` is the switch, and it now works

Setting `studies.active = false` stops the study: `auto-enroll` refuses new joins, and
`check_schedule` skips it for sends, reminders and the fork-advance pass.

**This was not true until 2026-08-18.** `active` was read by nothing but a counter on the admin
dashboard, so "archiving" a study changed a label while the 06:00 cron kept emailing its
participants. Found when a superseded dry-run study was still running daily sessions for three
people — one of whom had joined it that morning, months after Norm believed he had archived it.

Turning the flag off stops *future* work but does not retract what is already in flight. To
disable a study properly:

```sql
UPDATE studies SET active = false, allow_external_enrollment = false, reminders_enabled = false
 WHERE id = '…';
-- rows already scheduled will otherwise sit waiting; 'missed' is the status the
-- scheduler itself uses for rows that can no longer be completed
UPDATE participant_schedule SET status = 'missed'
 WHERE study_id = '…' AND completed_at IS NULL AND status NOT IN ('missed','blocked');
-- and a link already sitting in someone's inbox still opens
UPDATE participant_links SET status='expired', ended_reason='admin_revoked', ended_at=now()
 WHERE study_id = '…' AND status='active';
```

Do **not** withdraw the enrollments as a way of stopping a study unless you mean it: withdrawal is
participant-facing and `processAdherenceWithdrawal` emails them.

---

## Participant data logging — five rules for every study

These began as fixes to Liliana Study 3, but none of them is study-specific. Each was a
*category* of defect that any study on the platform could reproduce, so they are policy.

**1. A response records WHERE it came from, not just when.** Every participant-data table
carries a `schedule_id` referencing `participant_schedule` (use `ON DELETE SET NULL` — deleting
a schedule row must never delete collected answers). `vas_responses` has had this since WP-L1;
`questionnaire_responses` gained it 2026-08-18. Without it the export can only guess a
timepoint from the order responses arrived, which breaks the moment anyone repeats, skips, or
re-enters a session.

**2. Terminal submits are guarded twice.** A synchronous ref lock in the client
(`src/lib/useSubmitLock.js` — a `saving` *state* flag is a race, not a lock, because
`setSaving(true)` lands only on re-render) **and** a database guard. The client layer is per
component instance and cannot survive a remount, so it alone is not enough: the duplicate that
prompted this was 643 ms apart, too slow for a double-click and too fast for a human. Release
the lock on failure, never on success — a completed submit must not repeat, but a failed one
must stay retryable.

**3. Export column names must come from recorded facts.** Never from occurrence order. `_t3`
meaning "the third time this person answered" silently drifts apart from `_t3` on any other
scale, and reads as a timepoint to everyone who opens the file. Name columns from the study day
or the session (`vas_stress_pre_d7`, `gad7_midpoint_3`).

**4. Never assert a label you cannot demonstrate.** Where a fact genuinely isn't recorded, fall
back to something visibly non-committal (`_x2`, `_unscheduled_1`) rather than inventing a
plausible one. A confidently wrong label is worse than an obviously vague one: the export once
emitted `gad7_final_*` for a participant whose final assessment was never sat.

**5. A collected response is never overwritten or discarded — flag, don't drop.** Every
submission is inserted as its own row. Nothing may `UPDATE` a response, upsert onto one, or
return `NULL` from an insert trigger to swallow one. A double submission is only a byte-identical
copy of the participant's *immediately preceding* submission, for the same variable, received
within 5 s by the **server** clock (never the participant's — theirs were off by up to an hour).
`note_response_trg` marks such a row `resubmission_of` and keeps it; the export omits only those
rows from the master. Anything else — a different answer, a later re-entry, a repeat after any
other variable was collected — is data: it gets its own row and, on export, its own `_r2` columns,
listed in `_export_integrity.csv`. The response tables (`questionnaire_responses`,
`vas_responses`, `instrument_responses`, `zerin_daily_checkins`, `pond_watch_results`,
`intervention_responses`, `screener_results`) refuse `UPDATE` and (since 2026-12-23) `DELETE` from the browser, and
`src/lib/responsesAppendOnly.test.mjs` fails CI if code updates or upserts one or a migration
reinstates a discarding trigger. **A new response table gets the same three triggers
(`note_response_trg`, `forbid_response_overwrite_trg`, `forbid_response_delete_trg`) and an entry
in that test's `RESPONSE_TABLES`.** Audit — must return no rows:

```sql
SELECT c.relname, t.tgname
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_proc  p ON p.oid = t.tgfoid
WHERE NOT t.tgisinternal
  AND c.relnamespace = 'public'::regnamespace
  AND (p.prosrc ~* 'return\s+null' OR p.prosrc ~* 'update\s+\S+\s+set')
  AND c.relname IN ('questionnaire_responses','vas_responses','instrument_responses',
                    'zerin_daily_checkins','pond_watch_results','intervention_responses',
                    'screener_results');
```

Why it is a rule: on 2026-08-26/27 a duplicate-submit guard that overwrote the earlier row
destroyed 1,895 of Sandy Study 3's slider ratings, silently, for a fortnight (website.md §28a).
Rule 2 asked for a database guard; a guard that *drops* is how rule 2 caused the loss. The
database half of rule 2 is now this flag.

**The through-line:** every one of these was invisible in the app and only showed up in the
exported data, months later, to the person trying to analyse it. Data-logging defects do not
announce themselves — so prefer the recorded fact over the clever inference, and check new
instruments against these five before a study recruits, not after.

---

## Questionnaire layout — one per study, v2 for new studies

Questionnaires render either one item per screen (v1, legacy) or as labelled cards several per page (v2,
the standard since 2026-10-10). It is a **study** setting, `studies.questionnaire_layout`, not an
instrument setting: legacy definitions are converted at render time (`src/lib/legacyToStacked.js`) with the
same item ids. Two rules:

- **Never change a study's layout once real participants have answered.** It mixes two administrations in one
  dataset; the study page asks before allowing it. Running v1 studies stay v1 until they close.
- **Never mix layouts within a study.** New instruments go in as composable definitions or legacy ones that
  convert; don't hand-build a one-per-screen exception.

Every questionnaire response records `presentation_format`. Evidence and rationale: website.md §23
("Questionnaire layout v2") and `reports/Items per screen in web surveys.md`.

---

## Migration convention

All Supabase migrations live in `.\supabase\migrations\` and are named `YYYYMMDD_description.sql` (e.g. `20260606_compensation_form.sql`). **Never write migration SQL to the project root.** Run migrations manually in the Supabase SQL editor, or via the Supabase MCP `apply_migration` tool.

**Applied-status manifest**: `supabase/migrations/README.md` records that every migration file up to 2026-07-08 is confirmed applied to the live project (with evidence per file). Do not re-audit those; only migrations dated after 2026-07-08 need checking. When you apply a new migration, add a row to that manifest.

---

## Route code-splitting convention

Every route-level page component registered in `src/App.jsx` must be lazy-loaded — `const Foo = lazy(() => import('./pages/Foo'))` — never a static top-level `import Foo from './pages/Foo'`. A static import pulls that page (and everything it imports) into the single entry bundle that every visitor downloads on every route, regardless of whether they ever see that page.

### When adding a new route

1. Import the component with `lazy()`, not a plain `import`. `<Suspense fallback={<RouteFallback />}>` already wraps the whole `<Routes>` tree in `App.jsx` — no per-route Suspense needed.
2. After adding it, run `npm run build` and confirm the new page appears as its own `dist/assets/<ComponentName>-<hash>.js` file rather than inflating the size of `dist/assets/index-*.js`.
3. Small components used as route *wrappers* (guards, layouts consumed by many routes) can stay static imports — the value is in splitting page *content*, not every file that touches routing.

**Exception:** `Landing` (`/`) stays a static import — it's the first paint for nearly every visitor, so a Suspense flash on it buys nothing.

### Partitioning a distinct product area (e.g. Lecture Lounge)

When a feature area should be resilient to the rest of the site — a bug in it shouldn't blank other pages, and it shouldn't share a bundle with an unrelated section — go one step further than plain code-splitting:

- Every page in that area lazy-loaded (above) — this alone puts it in its own chunk group, verifiable by grep-ing `dist/assets/` for that area's component names after a build.
- Its own route guard component, not a shared one, even when the authorization *rule* is identical (e.g. `LectureLoungeAdminRoute` is a separate file from `AdminRoute`, not a shared import — see `src/academic/lecture-lounge/`).
- Its own layout/chrome, not another section's (Lecture Lounge admin uses a plain `Nav` + wrapper, not `AdminLayout`'s sidebar).
- Wrap its route group in `<ErrorBoundary label="...">` (`src/components/ErrorBoundary.jsx`) so a render crash there shows a scoped error screen instead of unmounting the whole app.

Reference implementation: `/academic/lecture-lounge/admin` vs `/admin/*` in `App.jsx`.

### Background

Discovered 2026-07-11: zero code-splitting existed anywhere in the app — every route (16+ games, 20+ admin pages, all of Lecture Lounge) shipped in one entry bundle, ~782 KB gzipped, downloaded by every visitor on every page regardless of route. Converting all non-Landing routes to `React.lazy()` cut the entry bundle to ~70 KB gzip. Caught because Lecture Lounge's few new files happened to push an unrelated pre-1.0 bundler (Rolldown, via `vite@8.0.3`) minification regression over some threshold — see `git log --grep=perf(app)` on `main` for the full investigation; that bundler issue itself is still open, tracked upstream as `vitejs/vite#22007`, not something to re-diagnose from scratch if bundle size creeps up again.

---

## website.md convention — required on every merge to main

`website.md` is the platform's living architecture record. **Every commit/merge to `main` must include a check of website.md, and an update when the change touches anything it documents.** Do this as part of the same commit, not as a follow-up.

The check, concretely:

1. Does the change add/alter behavior, schema, routes, files, or status that website.md describes? If yes, amend the relevant section(s) — status lines, file lists, verified behavior, key decisions.
2. For substantive work (a feature, a migration, a fix verified live), prepend a short clause to the `> Last updated:` header line (newest first, "Prior update:" chaining — see existing entries for the pattern).
3. Tick or add roadmap items in the Roadmap section (currently §31 — section numbers shift as content is inserted, so confirm the current number with `grep -n "^## " website.md` rather than trusting this note) if the work closes or opens one.
4. Docs-only, comment-only, or trivial changes that website.md doesn't describe need no update — but the check itself is not optional.

Rationale: website.md is the context handed to every new working session; a stale entry silently misleads the next session (and has — e.g. an implementation brief that predated a shipped primitive nearly caused a parallel reimplementation).

---

## Workbench — sharing this session with lab members

Norm can publish a Claude Code session to `/workbench`, where lab members he names can read it.
**Capture is per-session and off by default.** Creating the config file arms nothing; a session
publishes only when it is explicitly opted in.

**When Norm says any of these — "share this session", "push this to the workbench", "start
backing this up", "let the lab see this" — run:**

```bash
node scripts/workbench-share.mjs on <session-id>     # start (also: off, status)
```

`/workbench` is a slash command that does the same thing; `.claude/commands/workbench.md` carries
the full procedure and the caveats worth repeating back to him.

**The session id is the UUID in your own scratchpad directory path** — the same UUID as your
transcript filename. Do **not** take the newest `.jsonl` in the project directory: Norm runs
several sessions on this repo at once, so that is regularly a *different* session, and opting the
wrong one in publishes work he did not choose to share.

Three things to tell him when turning it on: the whole session publishes **from its start**, not
from that moment; it is visible to nobody until he shares it at `/workbench/admin`; and `off`
stops future pushes but does **not** unpublish what already went.

**What travels**: his prompts, your prose, and a one-line headline per tool call. Never tool
output — no file contents, no query results, no diffs, no thinking. That is the property the
whole feature rests on, so do not add tool output to the payload without a redaction review; it
is also ~98% of a raw transcript, so it would cost ~50x the storage.

Prose, however, is sent **verbatim**. The endpoint redacts its own credentials and common key
shapes as a backstop, not a guarantee. If a session contains a password, a participant name, or
anything else typed as ordinary text, say so *before* opting it in.

Full design: website.md §29c.

---

## Never `git add -A` — other sessions share this working tree

Norm runs several Claude Code sessions against this checkout at once. `git add -A` therefore stages
**their** uncommitted work along with yours.

**Stage explicit paths.** `git add website.md src/foo.jsx`, never `-A`, never `.`, never `-u`.

It is not a hypothetical tidiness rule. On 2026-08-11 an `add -A` swept up another session's
*in-progress merge* of `claude/sandy-study-3-prereg-5a335c`, whose `website.md` header conflict was
still unresolved. The commit therefore (a) silently became a **merge commit**, (b) published
`<<<<<<<` / `>>>>>>>` markers in website.md to `main`, which auto-deploys, and (c) attributed ~1,000
lines of someone else's study documentation to a commit message about slash commands. Nothing was
lost, but `main` carried a corrupted architecture record until it was noticed.

Two habits that would each have caught it:

- **`git status` before staging**, and if files you did not touch appear, stage only yours.
- **`git show --stat HEAD` after committing.** The file list is the cheapest possible check that you
  committed what you thought you committed — the merge-commit parents and the foreign files were
  both visible there immediately.

Also note `git pull --ff-only` printing *"fatal: Exiting because of an unresolved conflict"*: that is
not about the pull, it means the index **already** holds unmerged paths from another session. Stop
and look; do not stage past it.

---

## Run `npm run lint` before every push — errors are build-fatal and they stack

CI (`.github/workflows/ci.yml`) runs on every push to `main` and `dev`, and lint **errors** fail it
(warnings do not). Lint locally before pushing; an unused import you left behind fails every other
session's pushes too, not just yours.

The stacking is the real hazard: once CI is red, nobody's push can go green, so each session stops
reading the failure — and new errors hide behind old ones. Sep 3–6 2026, five errors from three
different sessions accumulated this way and **every CI run failed for three days** (~30 straight red
runs) before anyone investigated. Because lint is the first CI step, tests and the production build
also never ran in that window. If CI is red and the errors aren't yours, fix them anyway — it is
minutes of work and unblocks everyone.

---

## The /brand drift ratchet runs in CI — new drift fails the build

`npm run audit:design:check` (`scripts/design-audit.mjs`) counts off-system type sizes, radii, hex
colours and spacing against `design-audit/baseline.json`. Counts may go down, never up, **file by
file** (since 2026-12-23): a file may not exceed its own recorded counts, and a new or renamed file
starts at zero. CI runs it after lint (since 2026-10-03), so run it locally before pushing UI work.

**Build new screens from `src/components/ui/`** (`Button`, `Field`, `Card`, `Chip`, `Modal`,
`PageShell` and the onboarding pieces; all shown at `/dev/ui-kit`). If a piece is missing, add it
there once instead of styling it by hand in the page. Token values live in `src/index.css` only;
`src/lib/designTokens.test.mjs` fails if `/brand` or the audit script falls behind it.

When it fails: use the tokens and steps on `/brand` (`src/pages/BrandAssets.jsx`) instead of a
literal — `var(--pk)` not `#F068A4`, 12/14/16 not 13/15, radius 24 for anything clickable and 12 for
containers, spacing 4/8/12/16/24/32/40/48/64, success/warning/info/error from the `--ok-*`, `--warn-*`,
`--info-*` and `--err-*` tokens. Only for a genuinely sanctioned exception, run
`npm run audit:design:update` and say why in the commit. When you remove drift, run `:update` too,
so the lower count locks in.

Talk decks (`src/pages/<event>-<year>/`) and game artwork are content and are not counted.

Why it is enforced: the ratchet was set on 2026-09-03 but ran nowhere, so it failed unseen for a
month — off-scale type sizes went from 253 to 490, mostly in new Lecture Lounge and Field Guide files.

---

## api/ and the Vercel function cap — breaching it fails the deployment, silently

Every `api/*.js` file is a Vercel serverless function, and exceeding the plan's per-deployment cap
does not degrade anything — it fails the **entire** deployment, Production and Preview alike,
**while CI stays green** (the cap is Vercel's, not the build's). A failed deployment surfaces only
in GitHub's commit status (the ✗ beside the commit), never in Actions, which is how it goes unseen.

**The hard limit of 12 was the Hobby plan's and no longer applies.** The account moved to Pro on
2026-09-19, when senseforaging.com moved onto it (Hobby covers personal, non-commercial use only),
which lifts the cap well clear of the 12 files `api/` currently holds. Two things
still matter:

- **Pro's limits attach to the team.** A project left in a personal scope keeps the Hobby cap even
  while the team is paid. If a deployment ever fails on function count, check the project's scope
  before you start counting files.
- **Don't treat the ceiling as gone.** Count what's there (`ls api/`) before adding several at
  once, and prefer folding a small endpoint into an existing function over adding a file.

### Background

Discovered 2026-09-06, while still on Hobby: `api/summarize-checkin.js` landed as the 13th function
and Vercel silently deployed nothing for the rest of the day — `main` kept advancing while
radlab.zone served the morning's build. The retiree that day was `api/health.js`, an unreferenced
routing probe. The cap has moved; the silence has not.

---

## The SPA rewrite in `vercel.json` skips assets — keep it that way

The catch-all rewrite sends app paths to `index.html` but **excludes any path ending in a known
asset extension, and `/api/`**. Do not "simplify" it back to `/(.*)`.

Vercel applies rewrites *after* the filesystem check, so an unqualified catch-all also swallows a
**missing** file and serves `index.html` with a **200**. The browser gets HTML where it expected a
JS module; the route renders blank with a console MIME error; **CI is green and the deployment
reports success**. With 40+ lazy-loaded route chunks, one bad upload blanks a route and nothing
tells you. That is the failure that hid two broken deploys on senseforaging.com.

**When you add a static file type** the site serves (a new font format, a video, a `.json` data
file), add its extension to the list in `vercel.json`. Forgetting restores the old silent-200
behaviour for that one type — it breaks nothing, so this is a papercut, not a trap.

**When you add a top-level static tree** under `public/`, nothing is needed: the rule keys on
extension, not directory, precisely so new trees need no maintenance.

Full rationale, including why it is an extension allowlist rather than "anything with a dot":
website.md §11a. Changing this file warrants re-running that section's verification — compile the
`source` with `path-to-regexp` and match it against `dist/` and the route list in `App.jsx`.

---

## Live dev site — push to `dev`, promote to `main` on approval

The platform has a web-facing staging site. `main` is production (`radlab.zone`, auto-deploys on every push); **`dev`** is a long-lived staging branch that Vercel builds as a preview deployment on every push — reachable anywhere at **`dev.radlab.zone`** once the domain is assigned (until then, via the deployment's `*-git-dev-*.vercel.app` URL in the Vercel dashboard). Vercel serves every preview deployment with `X-Robots-Tag: noindex`, so the dev site is world-reachable but never search-indexed — no robots.txt to maintain, nothing to drift.

**The loop:**

1. Frontend work lands on `dev` — commit there directly, or merge a feature branch into `dev`. Do not push it to `main`.
2. Norm reviews it live on the dev URL.
3. Promotion is a git merge, nothing else: merge `dev` into `main` and push (doing the website.md check as part of that merge). **Never** use Vercel's "Promote to Production" on a dev build — production must always be exactly what `main` holds, or the silently-reverted-deploy hazard (Branch policy, below) returns.
4. After promoting — and after anything that goes to `main` directly — sync back: merge `main` into `dev` and push. `dev` should never trail `main` for long.

**The exception that matters — anything touching Supabase does not wait on `dev`.** The dev site talks to the *production* Supabase project: same database, same auth, same Edge Functions. There is no staging backend. A migration applied via MCP or an Edge Function deployed with the CLI is live for real participants the moment it happens, whichever branch the file sits on. So schema/Edge Function work and the frontend code coupled to it go to `main` together, at the time they are applied — exactly as Branch policy below says. Only pure-frontend work — UI, copy, layout, routes against the existing schema — waits on `dev` for approval.

Rule of thumb: touches `supabase/` → `main`. Touches only `src/`, `public/`, `api/`, docs → `dev` first. (`api/` serverless functions are safe on `dev`: they deploy per-branch with the Vercel build, so the preview runs its own copy.)

Two cautions. Don't casually exercise data-writing or destructive flows on the dev site — it writes to production tables. And treat `dev` as a promotion queue: if Norm rejects something sitting on it, revert it *on `dev`* promptly so it doesn't block promoting everyone else's approved work.

**Setup status: complete and confirmed working (2026-08-16).** Norm did the four dashboard steps (domain + DNS, Preview env vars, Supabase auth redirect, deployment protection), and the loop has now been used end to end for real: a CSS fix was pushed to `dev`, reviewed on `dev.radlab.zone` through a live participant link, and promoted to `main` on approval. Note that participant session links work on the dev host — same token, same Supabase — so a participant-facing screen can be reviewed there without touching production. Sessions still cannot reach the domain through the sandbox egress proxy, so Claude cannot see the dev site itself; a human has to look.

---

## Branch policy — finish the branch, and merge before you deploy

**Frontend work goes to `dev` first** (see *Live dev site* above); direct-to-`main` is for Supabase-coupled changes and the merges that promote `dev`. Feature branches beyond `dev` earn their keep when work is risky or genuinely parallel; for "fix it, verify it live, move on" they add a merge step and a chance to forget.

**If you do create a branch, end the task by merging it to `main` and deleting it** — or delete it unmerged if the work was abandoned. Do not leave it for later; later is how 52 branches accumulate.

**Never leave a change that is already live on an unmerged branch.** This is the rule that actually matters. A migration applied via the Supabase MCP, or an Edge Function deployed with the CLI, is *live* — but if the code or the migration file exists only on a branch, the next person who deploys that function from `main` silently reverts it. "Applied and verified live" is not durable until it is in `main`.

So: **merge first, deploy second.** A deploy takes whatever is in the working tree.

### Periodic cleanup

Safe because `-d` refuses anything unmerged — the worst case is that it declines:

```bash
git branch --merged main | grep -vE '^\*|main|backup/' | xargs -r git branch -d
```

Before deleting an *unmerged* branch, check what it actually holds — `git merge-tree --write-tree main <branch>` then diff that tree against `main`. "N commits ahead" and `git cherry` both overstate things: they count patch-ids, so a branch whose work reached `main` by another route still looks unmerged. Never judge a branch by its name or its age.

### Background

Discovered 2026-07-30 while triaging 52 local branches: 44 were fully merged (harmless noise), and of the 7 genuinely ahead, 4 were superseded, 1 held a preregistration document that existed nowhere else — and **1 held a consent-gate fix that had been applied live on 2026-07-17 and never merged**. Redeploying that Edge Function from `main` earlier the same day silently reverted it, so admin-generated participant links stopped showing the consent form. Proven by three `study_enrollments` rows: `consent_date` null (fixed) → stamped (reverted) → null again (re-merged and redeployed). The clutter was cosmetic; it was the clutter that kept that one branch invisible.
