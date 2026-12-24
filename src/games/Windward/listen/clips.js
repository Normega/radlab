// Every recording, by id. A clip is one passage in one tone and one cut:
//   'T5.p.short'   'T5.n.long'   'ferry.2.4'   'sample'

import { FRAMES, REMADE, TONES, say } from './passages.js'
import { SERIALS } from './serial.js'
import { LISTEN, SAMPLE } from './rules.js'

export const pieceId = (serial, episode, piece) => `${serial}.${episode}.${piece}`

const clips = new Map([[SAMPLE.id, SAMPLE.text]])
for (const f of FRAMES) for (const tone of TONES) for (const cut of ['long', 'short']) clips.set(`${f.id}.${tone}.${cut}`, say(f[cut], tone))
for (const s of SERIALS) s.episodes.forEach((e, i) => e.pieces.forEach((text, j) => clips.set(pieceId(s.id, i + 1, j + 1), text)))

export const clipIds = () => [...clips.keys()]
export function textOf(clip) {
  const text = clips.get(clip)
  if (!text) throw new Error(`windward: no passage ${clip}`)
  return text
}

// The long cuts are the listening page's own recordings; the rest were made for the game.
export const isOnPage = (clip) => clip.endsWith('.long') && !REMADE.includes(clip)

// A passage as it is printed: phrases of a few words, broken where a reader would.
const BEFORE = new Set(['and', 'but', 'the', 'a', 'to', 'in', 'on', 'at', 'with', 'from', 'of', 'that', 'until', 'near', 'for', 'behind', 'after', 'between', 'when', 'where', 'outside', 'beside', 'across', 'toward', 'my', 'was', 'had', 'were'])
const AFTER_NOT = new Set(['the', 'a', 'my', 'to', 'of', 'in', 'on', 'at', 'and', 'was', 'had', 'her', 'his', 'our', 'very', 'for', 'with', 'from'])

function halve(text) {
  if (text.length <= LISTEN.CAPTION_MAX) return [text]
  const words = text.split(' ')
  let best = null
  for (let i = 1; i < words.length; i++) {
    const left = words.slice(0, i).join(' ').length
    let cost = Math.abs(left - text.length / 2)
    if (BEFORE.has(words[i])) cost -= 5
    if (AFTER_NOT.has(words[i - 1])) cost += 12
    if (!best || cost < best.cost) best = { cost, i }
  }
  return [...halve(words.slice(0, best.i).join(' ')), ...halve(words.slice(best.i).join(' '))]
}

export function phrasesOf(text) {
  const out = []
  for (const part of text.match(/[^.,:?!]+[.,:?!]*/g).map((s) => s.trim())) {
    const last = out.at(-1)
    if (last && !/[.?!]$/.test(last) && last.length + part.length + 1 <= LISTEN.CAPTION_MAX) out[out.length - 1] = `${last} ${part}`
    else out.push(...halve(part))
  }
  return out
}
