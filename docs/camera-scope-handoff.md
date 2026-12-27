# Camera Scope: desktop handoff (2026-12-27)

For a Claude Code session on Norm's desktop. Read this, then `CLAUDE.md`, then the Camera Scope part of `website.md` section 20.

**Goal**: measure individual breaths from an ordinary camera. Optimize on the desktop webcam first, then return to the Pixel 6 (Android Chrome).

**How Norm works**: brief point-form answers, a plan before code, a question when unsure, no em-dashes in documents.

## State

- Branch `camera-scope-desktop`, from `dev`. It holds the new finish chime, the replay script and this note. None of it is on `dev` yet. Norm has not yet approved the merge.
- Page: `/camera-scope` (lab login). `?sim=1` runs a simulated person.
- Nothing is uploaded. Each test is a `camera_scope_*.json` that Norm saves.

## First run on a person

File: `I:\Shared drives\Behavioral Interoception\Dec2026\camera_scope_20261227-111052.json`. Keep recordings out of the repository.

Desktop webcam, 70 cm, about 12 frames/s with Norm in view, tag between shirt and sweatshirt.

| Step | Camera | Live view on the page |
|---|---|---|
| Normal, 90 s | 16 breaths | 13 (still learning at the start) |
| Paced, 5/min | 8 of 8 | 8 |
| Two 15 s holds | none during holds | none during holds |
| Shallow, about 32/min, 1.5 px | 24 | 7 |
| Reading aloud | 6, truth unknown | 8 |
| Posture changes | 9, truth unknown | 4 |
| Empty chair | 0 | 0 |

- The tag was heard 1.5 times/s; it sends about 10. Half the test was in gaps over 1 s, so the page's "9 of 12" is not a fair score.
- The pacing circle, the holds and the empty chair are the only truth in this run. Normal, shallow, talking and posture counts are unverified.
- One person, one run, one setup.

## Files

- `src/games/shared/breath/cameraBreath.js`: tile tracker, shake and sway removal, choice of tiles
- `src/games/shared/breath/breathEvents.js`: breaths after the fact, scoring
- `src/games/shared/breath/liveBreath.js`: breaths as they happen
- `src/games/shared/breath/cameraScopeSession.js`: steps, saved file
- `src/games/shared/breath/cameraReplay.mjs`: re-score saved recordings
- `src/games/shared/breath/cameraStress.mjs`: simulated stress test, about 3 minutes
- `src/pages/camerascope/`: the page

## Working loop

```
node src/games/shared/breath/cameraReplay.mjs "<recording.json>"
node src/games/shared/breath/cameraBreath.test.mjs
node src/games/shared/breath/breathEvents.test.mjs
node src/games/shared/breath/cameraStress.mjs
```

- Replay needs no tag. It covers everything after the tile tracker, because the file holds tile movement and not pictures.
- Replay runs the live detector on the final choice of tiles, so its live counts differ from the page (shallow: 1 instead of 7). The fault is the same.
- The page works at `http://localhost:5173/camera-scope` after `npm run dev`; browsers allow the camera on localhost. Lab login uses the production Supabase project, but this page writes nothing to it.

## Proposed order (confirm with Norm)

1. **Live view misses shallow breaths.** In `liveBreath.js` the threshold follows recent breath size, and only a detected breath can lower it. After large breaths it stays too high. Let it come down when regular smaller movement continues, without counting noise in holds. Pass mark: at least 22 of 24 shallow, still 8 of 8 paced, none in holds or the empty chair, stress test unchanged.
2. **A better reference on the desktop.** Add the Polar H10 (about 200 samples/s, a real connection) beside the tag. `useH10Stream.js` and `/belt-scope` already read it. The H10 also measures chest movement, so it is a comparison and not airflow. Its packets are stamped on arrival with `Date.now()`; put them on the camera's `performance.now()` clock and measure the delay.
3. **Warn before the test when the reference is weak**, and do not show a pass or fail against it when it is.
4. **Record raw video, opt in and saved only on this computer**, so the tile tracker itself can be tuned on real pictures. Needs Norm's decision: the page currently promises that no picture is saved.
5. **More recordings**: other clothes, light, distance, and people other than Norm. Set some aside before tuning, and report results only on those.
6. **Back to Android.** Budget: under 20 ms a frame on the Pixel 6 (desktop was about 9 ms). Recheck orientation, wake lock, back gesture, and tag reception.

## Rules that are easy to miss

- Several sessions share Norm's checkout: use a separate worktree, and stage files by name, never `git add -A`.
- Frontend work goes to `dev`; `main` only when Norm approves.
- Before a push: `npm run lint`, `npm run audit:design:check`, `npm test`, and update `website.md`.
