# Camera Scope: desktop handoff (2026-12-27)

For a Claude Code session on Norm's desktop. Read this, then `CLAUDE.md`, then the Camera Scope part of `website.md` section 20.

**Goal**: measure individual breaths from an ordinary camera. Optimize on the desktop webcam first, then return to the Pixel 6 (Android Chrome).

**How Norm works**: brief point-form answers, a plan before code, a question when unsure, no em-dashes in documents.

## State

- Branch `camera-scope-desktop`, from `dev`. It holds the new finish chime, the replay script and this note. None of it is on `dev` yet. Norm has not yet approved the merge.
- Page: `/camera-scope` (lab login). `?sim=1` runs a simulated person.
- Since 2026-12-28 each test is also saved to `public.camera_scope_sessions` (box ticked by default). See "Web version" below.

## Update, 2026-12-28 (desktop session)

Norm chose the pacer as the main ground truth, short sessions, and saved video. Reviewed by Claude and, separately, Fable.

- **Fixed: small breaths after large ones**, in `liveBreath.js` and in `breathEvents.js`. The scorer had the same fault and hid it by starting afresh at each step, so "24 shallow" below was partly the restart. In one continuous pass both now find 23 or 24 (the tag's own rhythm in that step is 32/min, so about 24 is right).
- **Fixed: a lean in the first 12 s stopped the live view for good.** It now looks again at how big a breath is.
- **Tiles are learned from the normal step only**, so a paced step cannot choose its own tiles. The camera's trace is never flipped to suit the pacer.
- **New sessions** of 3 to 4 minutes (`SETS` in `cameraScopeSession.js`): steady pace, changing pace, small and quick, checks that should fail. The first 9-minute test is still there as "Full test".
- **New scoring** (`pacerScore.js`): each breath within 1 s or a quarter of its length, whichever is smaller, after one constant delay per step. Each score comes with its chance level. Steady fast pacing is matched by luck 90% of the time or more and only tests the count; the changing pace is about 40% by luck and is the main test.
- **Notes before the result**: Norm marks what happened in each step before seeing the score. Flagged steps stay in the file and in the score, and the replay prints the notes beside it.
- **Video**: built as below, as uncompressed grey frames (`.gray` beside the `.json`). `cameraReplay.mjs <file.json> --video` runs the tracker again on them.
- **Next**: Norm records a few sessions for tuning. Then freeze the code and record sessions that are scored once. 59 of 59, or 177 of 181, gives 95% confidence of at least 95% found.
- **Open**: a second reference (Polar H10 or belt), to tell Norm's slips from the camera's. Not built.

## Session log (pacer, tuning)

**2026-12-28, Steady pace, desktop** (`camera_scope_20261228-180726`, with video). About 24 frames/s, breath 5.5 px.

- Found 30 of 31 with 1 extra, the same live. By step: 5 of 6, 10 of 10, 15 of 15. Chance: 31%, 64%, 93%.
- The miss and the extra are one event. Norm coughed at about 30 s of the 6 a minute step and needed a few seconds before breathing normally, so his next breath was late (found 2.6 s after its cue). Not shown to be a camera error. The camera marked 28 to 32 s as not sure.
- "In-breath reads as up" fails for that step only because the cough moved him by several breath sizes. Either side of it the trace follows the line (r 0.83 and 0.93).
- The page showed 29 of 31. Two scoring faults, fixed after this session: a breath begun just before a step was dropped, and the live count left out a last breath still going when the recording stopped. Detection is unchanged.
- Tracking again from the video gives the same scores.

**2026-12-28, Steady pace again, desktop** (`camera_scope_20261228-183749`, no video, no notes). Found 31 of 31, no extras, the same live. Breath lengths within 2 to 3%, the trace follows the line at r 0.92 to 0.94. The page now opens on Changing pace.

**2026-12-28, Changing pace, desktop** (`camera_scope_20261228-184742`, recorded with video). The main test.

- Found 23 of 23, no extras, the same live. Chance 36%. Breath lengths within 2.4% (median), 0.25 s behind the line. No breath found in either 10 s hold. Tracking again from the video gives the same scores.
- People passed behind him in the normal step, from which the tiles are learned. No effect seen on the count.
- Breath size does not follow the line's height (rank r 0.09). It follows breath length (0.84). Not known whether he breathed that way or the camera cannot tell. Do not claim breath size.

**2026-12-28, Small and quick, desktop** (`camera_scope_20261228-185341`, with video). Found 39 of 39, no extras, the same live: large 4 of 4 (about 7 px), small at 20 a minute 15 of 15 (about 2 px), very small at 30 a minute 20 of 20 (about 1.3 px). The two fast steps are matched by luck 96 to 97% of the time, so they test the count.

**2026-12-28, Checks that should fail, desktop** (`camera_scope_20261228-185733`, with video).

- Ignoring the line: 12 breaths found at his own pace, 4 of 10 cues matched, chance 58%. As it should be.
- Empty chair, 40 s: none. Hold while turning the head: none.
- **One false breath**, 0.7 s after "Move your hands" in the second hold (2.6 px, about the size of a real breath).
- Lead, not built: compare how the tiles move in each breath with the pattern learned in the normal step (cosine over the tiles in use). The false breath scored 0.70. Every breath in a paced step, in all sessions so far, scored 0.90 or more. Shallow breaths went down to 0.85, and talking and changing position lower (0.44 to 0.54). One false breath is too few to set a cut-off.

**2026-12-28, Changing pace, Pixel 6 held in the left hand** (`camera_scope_20261228-191214`, no video).

- Found 27 of 28 with 1 extra, the same live. Chance 39%. Breath lengths within 3.2% (median). None in either 10 s hold, though the hand drifted.
- The miss and the extra look like one breath: a small step in the trace at 69 s, then the breath at 71.8 s, dated from the step. Probably the hand; not confirmed.
- "In-breath reads as up" fails (r 0.59), probably from the drift of the hand.
- **Slow**: about 75 ms of work a frame, so 5 frames/s, even on the smaller 360 x 480 picture. The budget is 20 ms. The cause is not measured yet.
- How to run it: USB debugging on, `adb reverse tcp:5173 tcp:5173`, then `http://localhost:5173/camera-scope` in Chrome on the phone. Vite listens on IPv6 loopback only, so a small forwarder from 127.0.0.1:5173 to [::1]:5173 was needed.

**2026-12-28, Changing pace, Pixel 6 held in the hand, web version** (database id `3b2a55fe-1090-4735-85ba-033bdf7e516f`). About 29 frames/s. Found 22 of 22, no extras, the same live. Chance 35%. None in either 10 s hold. Screens were changing the light behind him.

**2026-12-29, Moving, Pixel 6, web version** (`camera_scope_20261229-124852`). Someone walked behind partway through. With the code of 2026-12-28: 8 of 12 paced breaths (4 live; chance 44%) and 2 false breaths in the five holds, after "Reach forward" and "Nod twice". A movement check chosen beforehand (misfit over 2.5 times the calm level) missed both. It led to the rule below.

## Leaving out bad signal, and learning again (2026-12-29)

`signalQuality.js`, used the same way by the live view and by scoring.

- **Moving**: flagged when 20% of the tiles that breathe lose their patch, or when the tiles in front of the person that do not breathe (the head) move 1.2 breath sizes in half a second. 0.7 s either side is left out.
- **Not sure**: over 3 s, the shared breath explains less than 35% of the movement of the typical breathing tile.
- **Recalibrating**: the same after a movement. The tiles are learned again from the first 10 s of clean signal, only if one shared pattern explains 65% of the movement. The pacer is never used.
- **Scoring**: a paced breath is judged only if the signal is clear from 0.5 s before its cue to 2 s after (live: until the next breath has begun). The rest are "not judged", never found or missed. Every score comes with the share of time that was usable (target 80%).
- **On all nine recordings**: 184 of 185 judged paced breaths found, 1 extra; 9 not judged, 8 of them in Moving and 1 at a cough. No breath in any hold or empty chair. Moving: 4 of 4 judged, 48% usable. Reading aloud: a third left out.
- **These are the recordings the rule was chosen on.** It is not yet tested. The cut-offs are now fixed (`quality-1.0`); the next Moving and Changing position sessions are the test. If they are changed after that, those two become tuning data too.
- **Pass marks, set before recording**: no breath in the holds; at least 95% of judged breaths found; in Changing position, usable again within 15 s of each move.
- Known limit: small hand movements may pass unflagged. In the simulation of someone walking behind without a break, 7 of 16 breaths are left out, none false.

### Tested on two new recordings (2026-12-29, `quality-1.0` unchanged)

- **Changing position** (`camera_scope_20261229-142956`): passed. 22 of 22 judged breaths (3 not judged), no extras, chance 46%, live 18 of 18; usable again 5.4, 6.7, 9.7 and 4.8 s after the moves; 85% usable.
- **Moving** (`camera_scope_20261229-143543`): failed. One false breath in a hold (after "Reach forward"), 5 of 6 judged breaths and 1 extra (after "Shift in your chair"), 65% usable. Live: none in the holds, 3 of 3. Both errors came while Norm was settling back, just after the flag had ended.

### Changed after that: `quality-1.1`, page 2.3

- **2 s left out after a movement** instead of 0.7 s (`SETTLE_MS`). On all eleven recordings: both errors gone, no new ones; Changing position goes to 20 of 20 and 81% usable. Chosen on these recordings, so the next Moving session is its test, with the same pass marks.
- **Moving**: the paced movements are 20 s apart (were 12), because half the breaths could not be judged. Replays of old files use the prompt times saved in them.
- **"In-breath reads as up"** takes slow drift (14 s) off first. It had failed the Changing position session because of drift in one 21 s stretch, though the trace rose in all 22 judged in-breaths.
- **Camera speed**: that session ran at 13 frames/s because one frame that could not be copied switched the page to the canvas for good. Copying is now tried again (after 0.5 s, doubling to 30 s). `camera.missed` and `camera.misses` in the file say how often and why. The cause on the Pixel 6 is not yet known.

**Next session**: Moving again. Before the first test the plan was: Moving again, and **Changing position** (new, about 3 minutes: the changing line while leaning back, turning, moving closer and sitting up, staying that way each time).

**Phone speed** (2026-12-28, measured on the Pixel 6). Of about 75 ms a frame, the tracker took 3. Chrome shrinking 960 x 1280 to 360 x 480 through a canvas and reading it back took 70. Now a phone is asked for 480 x 640 and the brightness plane is copied with `VideoFrame.copyTo`: 13.5 ms in all (90th percentile 20), 30 frames/s, same grey values on that camera. The desktop still uses the canvas. Any format we cannot read directly falls back to it. Not checked: a full session at this speed, and whether the smaller picture shows the same width of view.

## Web version (2026-12-28)

At Norm's request, so that a phone needs no cable: `https://dev.radlab.zone/camera-scope`, lab login.

- When the notes are done, the page saves the file's contents to `camera_scope_sessions`. Movement numbers only.
- To review one, write it to a file and replay it. Keep it out of the repository:

```
select id, recorded_at, session_type, file_name from camera_scope_sessions order by recorded_at desc;
select data from camera_scope_sessions where id = '...';
```

- Checked in Chrome with its fake camera and the save intercepted: saved, failed then tried again, and box unticked. The database rules were checked in a rolled-back transaction. Not yet used by a person on a phone.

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
- `src/games/shared/breath/signalQuality.js`: movement, what to leave out, learning the tiles again
- `src/games/shared/breath/cameraProcessor.js`: frames in, one live trace out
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
- The page works at `http://localhost:5173/camera-scope` after `npm run dev`; browsers allow the camera on localhost. Lab login uses the production Supabase project, and a finished test is saved there unless the box is unticked.

## Proposed order (confirm with Norm)

1. **Live view misses shallow breaths.** In `liveBreath.js` the threshold follows recent breath size, and only a detected breath can lower it. After large breaths it stays too high. Let it come down when regular smaller movement continues, without counting noise in holds. Pass mark: at least 22 of 24 shallow, still 8 of 8 paced, none in holds or the empty chair, stress test unchanged.
2. **A better reference on the desktop.** Add the Polar H10 (about 200 samples/s, a real connection) beside the tag. `useH10Stream.js` and `/belt-scope` already read it. The H10 also measures chest movement, so it is a comparison and not airflow. Its packets are stamped on arrival with `Date.now()`; put them on the camera's `performance.now()` clock and measure the delay.
3. **Warn before the test when the reference is weak**, and do not show a pass or fail against it when it is.
4. **Record raw video for tuning.** Done 2026-12-28. Norm approved this on 2026-12-27, for tuning on his desktop only. See "Raw video" below.
5. **More recordings**: other clothes, light, distance, and people other than Norm. Set some aside before tuning, and report results only on those.
6. **Back to Android.** Budget: under 20 ms a frame on the Pixel 6 (desktop was about 9 ms). Recheck orientation, wake lock, back gesture, and tag reception.

## Raw video

Why: saved files hold tile movement, so the tile tracker cannot be tuned from them. Video lets it be re-run on the same breaths after every change.

Limits: Norm's own video only, kept in one folder he chose, never handled by the website.

- **Local build only.** Put the option behind `import.meta.env.DEV`, so it is not in the build that goes to dev.radlab.zone or radlab.zone. Check that it is missing from `dist/`.
- **Off by default**, with a visible "Recording video" sign while it runs. No sound.
- **Save to `I:\Shared drives\Behavioral Interoception\Dec2026\`**, with the movement files. Norm chose this on 2026-12-27. It is a Google shared drive, so files there upload to Google Drive and members of that drive can open them. Save videos nowhere else.
- **No other upload.** Video goes nowhere but that folder: no Supabase, no Vercel, no fetch of any kind. (Norm approved saving the movement numbers to Supabase on 2026-12-28. That is not video.)
- **Never commit a video**, and never add one to a report or a shared page. Do not send frames to an outside service.
- **Norm only for now.** Recording anyone else needs their consent and may need ethics approval. Ask Norm first.

How:

- Write to disk as it records, not into memory. `I:` is a synced drive, so check that a long write there keeps up; if not, record to a local temporary file, move it to `I:` when the test ends, and delete the temporary file.
- Save each frame's capture time beside the video. Video files do not keep the camera's own times reliably, and breath timing depends on them.
- Compression smears the small movements being measured (shallow breaths were about 1.5 px). Use a high bitrate, then check it: the tracker's result from the video should match its result from the live camera. If it does not, save the 640 x 480 grey frames instead.
- Expected size for a 9 minute test: about 0.3 GB at 5 Mbit/s, 1.4 GB at 20 Mbit/s, 2 GB for uncompressed grey frames at 12 frames/s. A 2 minute clip is enough for most tuning.
- Delete videos when tuning is done. Keep the movement files.

## Rules that are easy to miss

- Several sessions share Norm's checkout: use a separate worktree, and stage files by name, never `git add -A`.
- Frontend work goes to `dev`; `main` only when Norm approves.
- Before a push: `npm run lint`, `npm run audit:design:check`, `npm test`, and update `website.md`.
