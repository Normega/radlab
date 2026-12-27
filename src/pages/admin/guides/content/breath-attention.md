Breath Attention and Emotional Recovery is one in-person visit of about an hour in DH4059. The participant does everything on the lab computer. You make their link, fit the sensors, start the recording, and stay nearby in case they need you. This guide covers the platform side. The **Distress Protocol** (printed copy in the room, from the REB package) covers what to do if a participant is upset. Read it and practise it with Maya before your first session.

The RA PIN is not written here (this repository is public). Maya or Norm will give it to you.

## Before the participant arrives

- Check sign-ups on SONA in the 24 hours before each slot.
- Turn on the Biopac and the lab computer. Open Chrome.
- **Both rigs record into AcqKnowledge on the right rig's computer.** The left rig's computer has no AcqKnowledge; its markers travel to the same recording on lines 4–7 (the right rig's use lines 0–3).
- On the participant's computer, start the parallel helper (`parallel_server.py`, with `inpoutx64.dll` beside it). Open `http://localhost:8765/status` and check it shows `ok: true` **and** `dll: true`. If Chrome asks whether radlab.zone may access devices on your local network, click **Allow**. (If it was ever blocked, Connect will fail even though the status page opens: click the icon left of the address bar → Site settings → Local network access → Allow.) **Don't click inside the helper's black window** during a session: Windows freezes it while text is selected, and markers stop. If that happens, click in it and press Esc.
- Headphones on the computer, **system volume at the study setting**, the same for everyone. Don't change it during a session.
- Have the printed resource sheet, the Distress Protocol and the condition FAQs in the room.
- Put a box of tissues within the participant's reach. Some of the clips are sad.

## Enroll the participant and start their session

1. radlab.zone → Admin → Studies → **Breath Attention and Emotional Recovery** → *Enrolled Participants* → **Enroll New Participant**.
2. Type their **SONA ID** and press **Enroll**.
   - For a pilot or practice run with a lab member, tick **Test participant** instead (no SONA ID needed). Its data are marked as test data, it does not count towards the 300, and it is kept out of the real randomization: its condition is picked at random without using up the study's sequence.
3. The panel shows a **study code** (`MB-…`). Write it on the log sheet. **The SONA ID is not shown again**, and nothing else connects the two after a week.
4. Press **Start session on this computer**. The participant's session opens in this tab, starting with the consent form. Each participant gets their own session at enrollment. Never reuse one.

If **Enroll** says the session is closed, the study is inactive or full. Don't work around it: message Norm.

**To reopen a participant's session** (the browser was closed, say): *Enrolled Participants* → their study code → **Sessions** → **Run →**. It opens the same session again.

## Consent, then the sensors

They read the consent form on screen and agree. The screen then says **"Please let the research assistant know you are ready."** and holds until you unlock it. The sensors go on first, so they settle while the participant answers the questionnaires, before the resting baseline.

## Fit the sensors

Before you start, ask whether they are allergic or sensitive to medical adhesive. If they are, don't use the ECG stickers: fit the breathing belt only, carry on with everything else, and note it on the log sheet by study code.

Fit the sensors as Maya trained you, then check the traces in AcqKnowledge before going further.

## Start the recording, then unlock

1. In AcqKnowledge, **File → Save As** first, and name the file with the **study code** (`MB-…`). Never use the SONA ID or a name.
2. Start recording.
3. On the lab computer, press **Ctrl + Alt + R** and enter the RA PIN. (Ctrl + Shift + R is Chrome's hard reload. Don't press it.)
4. Choose **Left rig** or **Right rig** for the computer the participant is sitting at. Nothing is chosen for you, and it is never remembered: choose it every session.
5. Press **Connect**. The first time on a computer, Chrome asks whether radlab.zone may access devices on your local network: click **Allow**. If it says the helper did not answer, check that Chrome allows local network access (icon left of the address bar → Site settings), that the helper is running, then press Connect again.
6. **Count test.** Press **Send test pulses**. In AcqKnowledge (on the right rig's computer), count the pulses on that rig's lines. The panel says which lines and which value to look for (right rig: lines 0–3, value 15; left rig: lines 4–7, value 240). Type the number and press **Check**.
   - The number is random, 3 to 6, so it only matches if the right rig was chosen and AcqKnowledge is recording.
   - If it doesn't match, check the rig you chose, the lines on screen, and that AcqKnowledge is recording, then **Send a new set**. Message Norm if you can't get a match. Don't start without one.
7. Press **Start (sends marker 1)**. The screen goes full screen and the participant carries on alone, starting with the questionnaires.

On a Biopac seat each marker is sent as a 4-bit event type (1 to 15), so AcqKnowledge shows what kind of event it was and when. Which clip or minute it was is kept in the platform's log.

**If both rigs run at the same time**, both participants are in one AcqKnowledge recording. Name the file with both study codes, and note on the log sheet which code was on which rig.

**Out of lab (no physiology).** For testing the online version with no rig software, tick **Out of lab** instead of choosing a rig. No markers are sent. Never use it for a participant in the lab.

## After you unlock: questionnaires, then the tasks

The participant answers two short questionnaires and some background questions (about 10 minutes), with the sensors on and AcqKnowledge recording. You can leave them to it. The platform then assigns them by itself. You don't choose or enter anything:

- **Version.** High scores on the two short questionnaires give the version with neutral films only. Everyone else gets the main version.
- **Breathing instruction** (sense foraging or breath monitoring) and **film order** are drawn at random, balanced across participants.

You can see the assignment: the RA panel shows the version and the condition, and you will see the instructions on screen when the participant does. Use it to answer questions from the FAQ for that breathing approach. Don't tell the participant that there is another approach, what we expect to find, or why they got their version. The debriefing form covers all of that at the end.

The baseline and the film task follow straight on from the questionnaires.

## During the session

The participant runs the task alone: a baseline, the breathing training, then film clips with short rating screens. Stay within reach. The task runs about 25 minutes.

What the participant hears and sees during the training and breaks:

- **Training recording:** each sentence appears on screen as it is spoken.
- **2-minute practice:** a short spoken prompt, also shown on screen, at 30, 60 and 90 seconds. It reminds them to bring their attention back to the approach.
- **The mouse pointer** is hidden while there is nothing to click (the cross, breaks, recovery minutes, the recording and the clips). It comes back for every rating and whenever you open the RA panel.
- **Breaks and recovery minutes:** a one-sentence spoken reminder at the start. Its text stays on screen for 10 seconds, then only the cross is left. This is deliberate: the rest of the break is theirs to manage, so don't add reminders of your own.

**Ctrl + Alt + R** and the PIN open the RA panel at any time:

- **Pause** freezes the films, audio and timers (marker 250). **Resume** carries on (251).
- **Skip to final questions** ends the film task early and goes to the last questionnaire, for the Distress Protocol's "skip the rest of the clips" (252).
- **Stop session** ends the task (255). The data so far are kept.

After the first film block, look over and check the participant is comfortable continuing. Don't interrupt the recovery minutes to do it.

If the participant gets the check question about their breathing instruction wrong, the instruction plays again by itself. You don't need to do anything.

**If the page reloads** (F5, or Chrome reloads it), it comes back to the same step. The marker connection doesn't survive a reload, so during the baseline or the clip task the screen holds: open the RA panel, choose the rig, connect and pass the count test again, then press **Continue**. (A session started as out of lab skips this.) The task then finds the earlier run and the RA panel offers **Restart from the beginning** or **Skip this task**. Both are logged.

**If the browser was closed or the computer restarted**, the link starts again from the first questionnaire (consent is not asked again). Reopen it with **Run →** (see *Enroll the participant*) and ask the participant to go through the questionnaires again; both sets are kept, and the export shows the second as a repeat. Then the sensor step and the count test, then the task offers **Restart from the beginning** or **Skip this task**. Write the time and what happened on the log sheet by study code. Keep the browser open for the whole session so this doesn't happen.

**If markers stop reaching the rig** (the helper closed, say), a small red dot appears in the bottom-right corner and the RA panel says how many were missed. The task carries on and every marker is still in the log. Restart the helper (or click in its window and press Esc); the dot goes as soon as a marker gets through again.

## At the end

The last screen thanks them and shows the **study code** in large type. They press **Finish**, which leaves full screen.

1. Stop the AcqKnowledge recording and save it. Check the file name is the study code.
2. Remove the sensors. Offer the private room for the ECG stickers.
3. Debrief on paper and give them the resource sheet. Always ask **"How are you feeling right now?"** before they leave.
4. Grant the credit in SONA by hand. The in-person link does not grant it.

## If a participant wants to stop

A participant can stop at any time, for any reason, and still gets **full credit**. Don't ask them why.

1. Open the RA panel (**Ctrl + Alt + R**) and press **Stop session**. If they are still on the questionnaires, just leave the page.
2. On the log sheet, next to their study code, write **withdrew** and the **time**. You don't need to write down their SONA ID: the platform already links it to the study code, for one week.
3. Finish as usual: save the AcqKnowledge recording, remove the sensors, debrief, give them the resource sheet, and ask how they are feeling.
4. Grant the full credit in SONA.

Stopping early does not delete anything. The data so far are kept unless the participant asks for them to be removed.

## If a participant wants their data removed

They can ask you before they leave, or email the study within one week with their **SONA ID** or the **date and time of their session**. They don't need to know their study code.

1. Send Norm the request the same day, with the study code from the log sheet if you have it. Norm finds the code from the SONA ID or the session time and removes the data from the platform.
2. Delete the AcqKnowledge file with that study code, and any copy of it.
3. Write **data removed** on the log sheet, next to the study code.

Removing their data does not affect their credit. After a week the SONA link is deleted and the data can't be traced to anyone, so a later request can't be acted on.

## If something goes wrong

| What you see | What to do |
|---|---|
| "This link is not valid" or "has expired" | *Enrolled Participants* → their study code → **Sessions** → **Run →**. |
| The screen is stuck on "Loading…" for more than a minute | Check the internet connection, then reload the page (F5). During the baseline or clip task a reload holds for the rig and count test, then offers **Restart from the beginning** or **Skip this task** (see "If the page reloads" above). |
| A film or recording doesn't start and a **Play** button appears | Press it. Chrome sometimes blocks sound until someone clicks. |
| A film freezes for more than a few seconds | RA panel → **Pause**, then **Resume**. If it still doesn't play, **Skip to final questions**. Note the study code and the time on the log sheet. |
| A participant is upset | Follow the Distress Protocol. Pause first. |
