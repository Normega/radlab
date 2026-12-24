// When a voice speaks inside a kite, and what follows from that. Times are whole ms from
// begin. The voice is placed by the plan and the seed, never by the player's breath (L13).

import { PARTS, wholeOf } from '../core/index.js'
import { LISTEN } from './rules.js'
import { dice } from './choose.js'
import { textOf, phrasesOf } from './clips.js'
import { TIMINGS } from './timings.js'

export const cutFor = (plan) => (wholeOf(plan) >= LISTEN.LONG_FROM ? 'long' : 'short')
export const clipFor = (passage, cut) => (passage.kind === 'frame' ? `${passage.id}.${passage.tone}.${cut}` : passage.id)

// Everything about one passage in one kite:
//   startsAt, endsAt   first word and last
//   playAt             when to start the recording, which has a moment of quiet first
//   spare              from the last word to the end of the plan's out-breath
//   phrases            [{ at, text }], the words as they are printed
export function cueFor(plan, passage, { voice = 'a', seed = 0, slot = 0 } = {}) {
  const cut = cutFor(plan)
  const clip = clipFor(passage, cut)
  const [, lead, ms, starts] = TIMINGS[clip][voice]
  const whole = wholeOf(plan)
  const latest = Math.min(LISTEN.LAST_START, whole - ms - LISTEN.SPARE)
  if (latest < LISTEN.FIRST_START) throw new Error(`windward: ${clip} is too long for a breath of ${whole} ms`)
  // A size change gives the same slot the same place in its window.
  const share = dice(seed + slot * 7919)()
  const startsAt = LISTEN.FIRST_START + Math.round(share * (latest - LISTEN.FIRST_START))
  const text = textOf(clip)
  return {
    clip, cut, voice, text, startsAt, endsAt: startsAt + ms, playAt: startsAt - lead, spare: whole - startsAt - ms,
    phrases: phrasesOf(text).map((phrase, i) => ({ at: startsAt + starts[i], text: phrase.toLowerCase() })),
  }
}

// The phrase on the strip now, or null. In level 5 the last one stays until the kite closes.
export function captionAt(cue, sinceBegin, { level = 4, kiteOpen = false } = {}) {
  if (sinceBegin === null || sinceBegin < cue.startsAt) return null
  if (sinceBegin >= cue.endsAt && !(level === 5 && kiteOpen)) return null
  return cue.phrases.findLast((p) => sinceBegin >= p.at).text
}

// When the 1 to 6 call may appear, and whether the voice fades to let it (L15).
export function callAt({ level, cue, closedAt }) {
  if (level === 4 && cue.endsAt - closedAt > LISTEN.FADE_IF_LEFT) {
    return { fades: true, at: closedAt + LISTEN.FADE_LATE + LISTEN.CALL_AFTER }
  }
  return { fades: false, at: Math.max(closedAt, cue.endsAt) + LISTEN.CALL_AFTER }
}

// How a passage is given. ready: its sound has loaded and can play.
export function howGiven({ captions = 'off', soundOn, ready }) {
  if (!soundOn || captions === 'instead') return 'words'
  if (!ready) return 'wordsNoSound'
  return captions === 'with' ? 'both' : 'voice'
}

// Where the voice fell in the breath the player really took. 'after': once it was over.
export function whereItFell(cue, kite) {
  let at = 0
  const parts = PARTS.map((part) => { const from = at; at += kite[part] ?? 0; return { part, from, to: at } })
  const partAt = (t) => parts.find((p) => t < p.to)?.part ?? 'after'
  return {
    startedIn: partAt(cue.startsAt),
    endedIn: partAt(cue.endsAt),
    turns: parts.filter((p) => p.from > cue.startsAt && p.from < cue.endsAt).map((p) => p.part),
  }
}
