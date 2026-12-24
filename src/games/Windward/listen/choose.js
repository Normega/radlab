// Which passages a round plays (RULES_LISTEN.md, section 7). Pure: the same seed and
// the same history always give the same six.
//
// A PASSAGE is plain data, safe to store with a round:
//   { kind: 'frame', id: 'T5', tone: 'p', repeat }
//   { kind: 'piece', id: 'ferry.2.4', serial: 'ferry', episode: 2, piece: 4, repeat }
// `seen` is the player's history, oldest first, one entry for each round with a voice:
//   { passages, used, asked }    slots used, and the ids of the questions asked

import { LISTEN } from './rules.js'
import { FRAMES } from './passages.js'
import { SERIALS } from './serial.js'
import { pieceId } from './clips.js'

const SLOTS = 6

// A round id, or any text, as a seed.
export function seedFrom(text) {
  let h = 0x811c9dc5
  for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 0x01000193)
  return h >>> 0
}

// mulberry32, as in RULES_OPEN_PLAY.md.
export function dice(seed) {
  let a = seed | 0
  const next = () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  next.pick = (list) => list[Math.floor(next() * list.length)]
  next.shuffle = (list) => {
    const out = [...list]
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
    return out
  }
  return next
}

const played = (round) => round.passages.slice(0, round.used)
const isStory = (round) => round.passages[0]?.kind === 'piece'
const threeAlike = (list) => list.some((t, i) => i > 1 && t === list[i - 1] && t === list[i - 2])

function tonesFor(dial, roll) {
  const all = Object.entries(LISTEN.TONES[dial]).flatMap(([tone, n]) => Array(n).fill(tone))
  let order = roll.shuffle(all)
  while (threeAlike(order)) order = roll.shuffle(all)
  return order
}

function framesFor({ seed, seen, dial }) {
  const roll = dice(seed)
  const rounds = seen.filter((r) => !isStory(r))
  const barred = new Set(rounds.slice(-LISTEN.REST_ROUNDS).flatMap(played).map((p) => p.id))
  const lastTone = new Map(rounds.flatMap(played).map((p) => [p.id, p.tone]))
  const used = new Set()
  return tonesFor(LISTEN.ALL_WEATHER ? dial : 'fair', roll).map((tone) => {
    const free = FRAMES.map((f) => f.id).filter((id) => !used.has(id) && !barred.has(id))
    const rank = (id) => (!lastTone.has(id) ? 0 : lastTone.get(id) === tone ? 1 : 2)
    const best = Math.min(...free.map(rank))
    const id = roll.pick(free.filter((f) => rank(f) === best))
    used.add(id)
    return { kind: 'frame', id, tone, repeat: lastTone.has(id) }
  })
}

const EPISODES = SERIALS.flatMap((s) => s.episodes.map((_, i) => ({ serial: s.id, episode: i + 1 })))
const sameEpisode = (a, b) => a.serial === b.serial && a.episode === b.episode
// When each episode was last heard to its end: its place in `seen`, or -1.
const heardAt = (seen, e) => seen.findLastIndex((r) => isStory(r) && r.used >= SLOTS && sameEpisode(r.passages[0], e))

// The episodes heard to the end, in story order: what the log book holds.
export const logBook = (seen) => EPISODES.filter((e) => heardAt(seen, e) >= 0)

// The episode a story round plays: the first not yet heard to its end, or else the one
// heard longest ago.
export function nextEpisode(seen) {
  const ages = EPISODES.map((e) => ({ e, at: heardAt(seen, e) }))
  return (ages.find((a) => a.at < 0) ?? ages.reduce((a, b) => (b.at < a.at ? b : a))).e
}

// What level 5's card offers. Until the stories are all heard there is no choice to make.
export function programmesFor(seen) {
  if (!LISTEN.SERIAL_FIRST) return { offered: ['frames'], suggested: 'frames' }
  if (logBook(seen).length < EPISODES.length) return { offered: ['serial'], suggested: 'serial' }
  return { offered: ['frames', 'serial'], suggested: 'frames' }
}

export function passagesFor({ level, seed, seen = [], dial = 'fair', programme }) {
  const plays = level === 5 ? programme ?? programmesFor(seen).suggested : 'frames'
  if (plays === 'frames') return framesFor({ seed, seen, dial })
  const { serial, episode } = nextEpisode(seen)
  const before = new Set(seen.flatMap(played).map((p) => p.id))
  return Array.from({ length: SLOTS }, (_, i) => {
    const id = pieceId(serial, episode, i + 1)
    return { kind: 'piece', id, serial, episode, piece: i + 1, repeat: before.has(id) }
  })
}

// All weather turned off during a round: from this slot on, the neutral telling of the
// same scenes (L9).
export const fairFrom = (passages, slot) =>
  passages.map((p, i) => (i >= slot && p.tone === 'u' ? { ...p, tone: 'n' } : p))

export const episodeOf = ({ serial, episode }) => {
  const s = SERIALS.find((x) => x.id === serial)
  return { ...s.episodes[episode - 1], serial, episode, of: s.episodes.length, story: s.title }
}
