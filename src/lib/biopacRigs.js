// The lab's two Biopac seats in DH4059, in one place so Breath Belt
// (src/games/BreathBelt/constants.js) and Breath Attention (src/lib/physioMarkers.js) cannot drift apart.
//
// Each seat's PC drives four lines into the one MP160 through its parallel-port card, via the local
// helper scripts/parallel_server.py (POST /send {address, value}, GET /status {ok, dll}). Both seats
// record into AcqKnowledge on the RIGHT rig's PC (Norm, Dec 20, 2026), so the left seat's codes are
// moved onto the upper four lines (x16) to keep the two seats apart in one recording.
export const BIOPAC_RIGS = Object.freeze({
  left:  Object.freeze({ address: 0xDFF8, shift: 16, lines: '4–7' }),
  right: Object.freeze({ address: 0xD030, shift: 1,  lines: '0–3' }),
})

export const BIOPAC_HELPER_URL = 'http://localhost:8765'
