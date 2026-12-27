// Sounds for the guided test: short tones, spoken prompts, and the call back
// after the empty-chair step.

export function tone(ctx, freq, gainTo = 0.25, seconds = 0.25, type = 'sine') {
  if (!ctx) return
  try {
    if (ctx.state !== 'running') ctx.resume?.()              // a call or a notification can suspend it
    const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime
    osc.type = type; osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(gainTo, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
    osc.connect(gain); gain.connect(ctx.destination)
    osc.start(); osc.stop(t + seconds + 0.01)
  } catch { /* no sound is fine */ }
}

let speakId = 0
export function speak(on, text) {
  if (!on || typeof window === 'undefined' || !window.speechSynthesis) return
  try {
    const synth = window.speechSynthesis, u = new SpeechSynthesisUtterance(text)
    u.lang = navigator.language?.startsWith('en') ? navigator.language : 'en-US'      // Android can stay silent without one
    clearTimeout(speakId)
    // Chrome can drop a prompt that is queued in the same moment as a cancel.
    if (synth.speaking || synth.pending) { synth.cancel(); speakId = setTimeout(() => synth.speak(u), 120) } else synth.speak(u)
  } catch { /* the words are on screen too */ }
}

export const CALL_EVERY_MS = 2500
export const CALL_FOR_MS = 180000

// A two-note chime that repeats until the returned function is called, for
// someone who has left the chair and may be out of the room. The words come with
// every fourth chime. Gives up after three minutes.
export function callBack(ctx, voice) {
  let n = 0, second = 0
  const ring = () => {
    if (n * CALL_EVERY_MS >= CALL_FOR_MS) { clearInterval(id); return }
    tone(ctx, 880, 0.9, 0.7, 'triangle')
    second = setTimeout(() => tone(ctx, 659, 0.9, 0.9, 'triangle'), 450)
    try { navigator.vibrate?.([400, 150, 400]) } catch { /* no vibration here */ }
    if (n % 4 === 0) speak(voice, 'Finished. You can come back.')
    n++
  }
  const id = setInterval(ring, CALL_EVERY_MS)
  ring()
  return () => {
    clearInterval(id); clearTimeout(second)
    try { navigator.vibrate?.(0); window.speechSynthesis?.cancel() } catch { /* already quiet */ }
  }
}
