// The set that speaks. It fetches and decodes a round's recordings ahead of time and
// starts each one against the player's begin. It never makes an audio context: sound/
// hands over one that a press has already unlocked.

import { readAnchor, cardTime } from '../sound/clock.js'
import { LISTEN, VOICES, SAMPLE } from './rules.js'
import { isOnPage } from './clips.js'

export function urlOf(clip, voice) {
  if (isOnPage(clip)) return `/prototypes/windward-passages/audio/${VOICES[voice].kokoro}/${clip.split('.').slice(0, 2).join('_')}.mp3`
  return new URL(`./audio/${voice}/${clip}.mp3`, import.meta.url).href
}

const fetchSound = async (url) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.arrayBuffer()
}

//   context   an AudioContext, or a function that returns one or null
//   out       the node to speak into, or a function; the context's own output if absent
//   now       the clock of the event timestamps, in ms
export function createRadio({ context, out, now = () => performance.now(), fetchBytes = fetchSound }) {
  const get = (v) => (typeof v === 'function' ? v() : v) ?? null
  const key = (clip, voice) => `${voice}/${clip}`
  let sounds = new Map()        // key -> { buffer, done }
  let playing = null

  const running = () => get(context)?.state === 'running'

  function load(clip, voice) {
    const slot = { buffer: null }
    slot.done = (async () => {
      try {
        const ctx = get(context)
        if (!ctx) return false
        slot.buffer = await ctx.decodeAudioData(await fetchBytes(urlOf(clip, voice)))
        return true
      } catch {
        return false            // a missing or broken file: the words are shown instead (L30)
      }
    })()
    return slot
  }

  function silence(ms) {
    if (!playing) return
    const { source, gain, ctx } = playing
    playing = null
    const at = ctx.currentTime
    gain.gain.cancelScheduledValues(at)
    gain.gain.setValueAtTime(1, at)
    gain.gain.linearRampToValueAtTime(0, at + ms / 1000)
    try { source.stop(at + ms / 1000 + 0.02) } catch { /* it had already ended */ }
  }

  const radio = {
    // Fetches these and forgets the rest. Resolves to { [clip]: loaded } once all are settled.
    async preload(clips, voice) {
      const kept = new Map()
      for (const clip of clips) {
        const k = key(clip, voice)
        const had = sounds.get(k)
        kept.set(k, had && (had.buffer || !had.failed) ? had : load(clip, voice))
      }
      sounds = kept
      const done = await Promise.all(clips.map(async (clip) => {
        const slot = kept.get(key(clip, voice))
        const ok = await slot.done
        slot.failed = !ok
        return [clip, ok]
      }))
      return Object.fromEntries(done)
    },

    // True as soon as this one can play; false when it has failed or the wait is over.
    async waitFor(clip, voice, ms = LISTEN.LOAD_WAIT) {
      const slot = sounds.get(key(clip, voice))
      if (!slot) return false
      let timer
      const late = new Promise((resolve) => { timer = setTimeout(() => resolve(false), ms) })
      const ok = await Promise.race([slot.done, late])
      clearTimeout(timer)
      return ok
    },

    ready: (clip, voice) => running() && !!sounds.get(key(clip, voice))?.buffer,

    // Speak a cue against a begin at `beginAt`. Returns false, and stays silent, when it
    // cannot: show the words. A second call replaces the first (begin started over).
    speak(cue, beginAt) {
      silence(LISTEN.FADE_OVER)
      const ctx = get(context)
      const buffer = sounds.get(key(cue.clip, cue.voice))?.buffer
      if (!buffer || !running()) return false
      const source = ctx.createBufferSource()
      const gain = ctx.createGain()
      source.buffer = buffer
      source.connect(gain).connect(get(out) ?? ctx.destination)
      const at = Math.max(ctx.currentTime, cardTime(readAnchor(ctx, now()), beginAt + cue.playAt))
      const mine = { source, gain, ctx, at, ends: at + buffer.duration }
      source.onended = () => { if (playing === mine) playing = null }
      playing = mine
      source.start(at)
      return true
    },

    // FADE_LATE when a level 4 kite closed early; FADE_EXIT for stop, dizzy, a cap, a hidden page.
    fade: (ms = LISTEN.FADE_EXIT) => silence(ms),

    // Between the first and last moment of a recording: for the lamp and the bells.
    get speaking() { return !!playing && playing.ctx.currentTime >= playing.at && playing.ctx.currentTime < playing.ends },

    async sample(voice) {
      const k = key(SAMPLE.id, voice)
      if (!sounds.get(k)?.buffer) sounds.set(k, load(SAMPLE.id, voice))
      if (!(await sounds.get(k).done)) return false
      return radio.speak({ clip: SAMPLE.id, voice, playAt: 0 }, now())
    },

    close() { silence(LISTEN.FADE_EXIT); sounds = new Map() },
  }
  return radio
}
