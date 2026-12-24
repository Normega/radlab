import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { RULES, SIZES, wholeOf, judgeRound } from '../core/index.js'
import { FRAMES, TONES, say } from './passages.js'
import { SERIALS } from './serial.js'
import { TIMINGS } from './timings.js'
import { clipIds, isOnPage } from './clips.js'
import {
  LISTEN, VOICES, passagesFor, programmesFor, nextEpisode, logBook, fairFrom, seedFrom,
  cueFor, cutFor, captionAt, callAt, howGiven, whereItFell, questionsFor, isRight, textOf, phrasesOf,
} from './index.js'

const PLANS = Object.keys(RULES.plans).flatMap((row) => SIZES.map((size) => ({ row, size, plan: RULES.plans[row][size] })))
const everyFrame = FRAMES.flatMap((f) => TONES.map((tone) => ({ kind: 'frame', id: f.id, tone })))
const everyPiece = SERIALS.flatMap((s) => s.episodes.flatMap((e, i) => e.pieces.map((_, j) => (
  { kind: 'piece', id: `${s.id}.${i + 1}.${j + 1}`, serial: s.id, episode: i + 1, piece: j + 1 }))))
const voices = Object.keys(VOICES)
const story = (episode) => everyPiece.filter((p) => p.episode === episode)
const heardIt = (passages, used = 6, asked = []) => ({ passages, used, asked })

test('every passage, in every voice, fits every plan at every size with half a second to spare', () => {
  let least = Infinity
  for (const { row, size, plan } of PLANS) for (const p of [...everyFrame, ...everyPiece]) for (const voice of voices) {
    for (let seed = 0; seed < 5; seed++) {
      const cue = cueFor(plan, p, { voice, seed, slot: seed })
      const at = `${cue.clip} ${voice} ${row} ${size}`
      assert.ok(cue.startsAt >= LISTEN.FIRST_START && cue.startsAt <= LISTEN.LAST_START, at)
      assert.ok(cue.playAt >= 0, at)
      assert.equal(cue.endsAt + cue.spare, wholeOf(plan), at)
      assert.ok(cue.spare >= LISTEN.SPARE, `${at}: ${cue.spare}`)
      least = Math.min(least, wholeOf(plan) - LISTEN.FIRST_START - (cue.endsAt - cue.startsAt))
    }
  }
  assert.ok(least >= 600, `the tightest passage leaves ${least} ms`)
})

test('every recording is there, and none is longer than its cut allows', () => {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const page = path.resolve(here, '../../../../public/prototypes/windward-passages/audio')
  for (const clip of clipIds()) for (const voice of voices) {
    const file = isOnPage(clip)
      ? path.join(page, VOICES[voice].kokoro, `${clip.split('.').slice(0, 2).join('_')}.mp3`)
      : path.join(here, 'audio', voice, `${clip}.mp3`)
    assert.ok(existsSync(file), file)
    const ms = TIMINGS[clip][voice][2]
    if (clip !== 'sample') assert.ok(ms <= (clip.endsWith('.long') ? LISTEN.LONG_MAX : LISTEN.SHORT_MAX), `${clip} ${voice} ${ms}`)
    assert.ok(ms > 2500, `${clip} ${voice} ${ms}`)
  }
})

test('the size decides the cut', () => {
  for (const { size, plan } of PLANS) assert.equal(cutFor(plan), size === 'full' ? 'long' : 'short')
})

test('phrases are short, whole, in order, and up long enough to read', () => {
  for (const clip of clipIds()) {
    const phrases = phrasesOf(textOf(clip))
    assert.equal(phrases.join(' '), textOf(clip))
    for (const p of phrases) assert.ok(p.length <= LISTEN.CAPTION_MAX, p)
    for (const voice of voices) {
      const [, , ms, starts] = TIMINGS[clip][voice]
      assert.equal(starts.length, phrases.length)
      assert.equal(starts[0], 0)
      starts.forEach((at, i) => {
        const up = (starts[i + 1] ?? ms) - at
        assert.ok(up >= 400, `${clip} ${voice} "${phrases[i]}" ${up} ms`)
        assert.ok(phrases[i].length / (up / 1000) < 34, `${clip} ${voice} "${phrases[i]}" ${up} ms`)
      })
    }
  }
})

test('captions start and end with the voice; in level 5 the last phrase waits for the kite', () => {
  const cue = cueFor(RULES.plans.even.small, story(1)[0], { seed: 3 })
  assert.equal(captionAt(cue, cue.startsAt - 1), null)
  assert.equal(captionAt(cue, cue.startsAt), 'late ferry here.')
  assert.equal(captionAt(cue, cue.endsAt, { level: 4, kiteOpen: true }), null)
  assert.equal(captionAt(cue, cue.endsAt + 500, { level: 5, kiteOpen: true }), cue.phrases.at(-1).text)
  assert.equal(captionAt(cue, cue.endsAt + 500, { level: 5, kiteOpen: false }), null)
  assert.equal(captionAt(cue, null), null)
})

test('the call waits for the voice, and level 4 lets go of a long one', () => {
  const cue = { startsAt: 400, endsAt: 6100 }
  assert.deepEqual(callAt({ level: 4, cue, closedAt: 5200 }), { fades: false, at: 6400 })
  assert.deepEqual(callAt({ level: 4, cue, closedAt: 7000 }), { fades: false, at: 7300 })
  assert.deepEqual(callAt({ level: 4, cue: { startsAt: 300, endsAt: 9900 }, closedAt: 3000 }), { fades: true, at: 3700 })
  assert.deepEqual(callAt({ level: 5, cue: { startsAt: 300, endsAt: 9900 }, closedAt: 3000 }), { fades: false, at: 10200 })
})

test('how a passage is given', () => {
  assert.equal(howGiven({ soundOn: false, ready: true }), 'words')
  assert.equal(howGiven({ soundOn: true, ready: true, captions: 'instead' }), 'words')
  assert.equal(howGiven({ soundOn: true, ready: false }), 'wordsNoSound')
  assert.equal(howGiven({ soundOn: true, ready: true, captions: 'with' }), 'both')
  assert.equal(howGiven({ soundOn: true, ready: true }), 'voice')
})

test('where the voice fell', () => {
  const fell = whereItFell({ startsAt: 900, endsAt: 6000 }, { rest: 500, in: 2900, pause: 600, out: 3100 })
  assert.deepEqual(fell, { startedIn: 'in', endedIn: 'out', turns: ['pause', 'out'] })
  assert.equal(whereItFell({ startsAt: 900, endsAt: 6000 }, { rest: 500, in: 1500, pause: 500, out: 1500 }).endedIn, 'after')
})

test('fair weather is pleasant and neutral only; all weather is two of each; never three alike', () => {
  for (let seed = 0; seed < 300; seed++) for (const [dial, want] of [['fair', 'nnnppp'], ['all', 'nnppuu']]) {
    const tones = passagesFor({ level: 4, seed, dial }).map((p) => p.tone)
    assert.equal([...tones].sort().join(''), want)
    assert.ok(!/(.)\1\1/.test(tones.join('')))
  }
})

test('sixty rounds: no frame twice in a round or within four rounds, and no repeat in the first six', () => {
  for (const dial of ['fair', 'all']) for (let run = 0; run < 20; run++) {
    const seen = []
    for (let r = 0; r < 60; r++) {
      const seed = seedFrom(`${dial} ${run} ${r}`)
      const passages = passagesFor({ level: 4, seed, seen, dial })
      assert.deepEqual(passages, passagesFor({ level: 4, seed, seen, dial }))
      const ids = passages.map((p) => p.id)
      assert.equal(new Set(ids).size, 6)
      const recent = new Set(seen.slice(-LISTEN.REST_ROUNDS).flatMap((s) => s.passages.map((p) => p.id)))
      assert.ok(ids.every((id) => !recent.has(id)))
      assert.ok(passages.every((p) => p.repeat === (r >= 6)))
      if (r >= 6) for (const p of passages) {
        const last = seen.flatMap((s) => s.passages).findLast((x) => x.id === p.id)
        assert.equal(last.tone, p.tone, 'a repeat comes back in the tone it had')
      }
      seen.push(heardIt(passages))
    }
  }
})

test('changing the dial, or stopping rounds early, never runs out of passages', () => {
  const seen = []
  for (let r = 0; r < 200; r++) {
    const passages = passagesFor({ level: 4, seed: r, seen, dial: r % 7 < 3 ? 'all' : 'fair' })
    assert.equal(new Set(passages.map((p) => p.id)).size, 6)
    seen.push(heardIt(passages, 1 + (r % 6)))
  }
})

test('all weather off during a round: the same scenes, neutral, from that slot on', () => {
  const round = ['p', 'u', 'n', 'n', 'u', 'p'].map((tone, i) => ({ kind: 'frame', id: `T${i + 1}`, tone }))
  const after = fairFrom(round, 2)
  assert.deepEqual(after.map((p) => p.tone), ['p', 'u', 'n', 'n', 'n', 'p'])
  assert.deepEqual(after.map((p) => p.id), round.map((p) => p.id))
})

test('the story plays in order, an unfinished episode plays again, and then there is a choice', () => {
  const seen = []
  for (let e = 1; e <= 6; e++) {
    assert.deepEqual(programmesFor(seen), { offered: ['serial'], suggested: 'serial' })
    const passages = passagesFor({ level: 5, seed: 1, seen })
    assert.deepEqual(passages.map((p) => p.id), story(e).map((p) => p.id))
    assert.ok(passages.every((p) => !p.repeat))
    seen.push(heardIt(passages, 4))
    const second = passagesFor({ level: 5, seed: 2, seen })
    assert.deepEqual(second.map((p) => [p.episode, p.repeat]), [1, 2, 3, 4, 5, 6].map((i) => [e, i <= 4]))
    seen.push(heardIt(second))
    assert.equal(logBook(seen).length, e)
  }
  assert.deepEqual(programmesFor(seen), { offered: ['frames', 'serial'], suggested: 'frames' })
  assert.equal(passagesFor({ level: 5, seed: 3, seen })[0].kind, 'frame')
  assert.equal(nextEpisode(seen).episode, 1)
  seen.push(heardIt(passagesFor({ level: 5, seed: 4, seen, programme: 'serial' })))
  assert.equal(nextEpisode(seen).episode, 2)
})

test('any round with four scored kites has a story question that can be answered', () => {
  for (let e = 1; e <= 6; e++) for (let mask = 0; mask < 64; mask++) {
    const heard = [0, 1, 2, 3, 4, 5].map((i) => !!(mask & (1 << i)))
    if (heard.filter(Boolean).length < 4) continue
    for (let seed = 0; seed < 6; seed++) {
      const [q, ...more] = questionsFor(story(e), { seed, heard })
      assert.ok(q && !more.length, `episode ${e} heard ${heard}`)
    }
  }
})

test('story questions: one not had before first, and never about a piece not reached', () => {
  const first = questionsFor(story(3), { seed: 5 })[0]
  const second = questionsFor(story(3), { seed: 5, asked: [first.id] })[0]
  const third = questionsFor(story(3), { seed: 5, asked: [first.id, second.id] })[0]
  assert.equal(new Set([first.id, second.id, third.id]).size, 3)
  for (let e = 1; e <= 6; e++) for (let seed = 0; seed < 20; seed++) {
    const [q] = questionsFor(story(e), { seed, heard: [true, true, true, true, false, false] })
    const { on } = SERIALS[0].episodes[e - 1].asks[q.id.at(-1)]
    assert.ok(Math.max(...on) <= 4)
  }
})

test('answers: the right one is among three, in an order that changes', () => {
  const places = new Set()
  for (let seed = 0; seed < 40; seed++) {
    const [q] = questionsFor(story(2), { seed })
    assert.deepEqual(q.answers.map((a) => a.choice).sort(), [0, 1, 2])
    const at = q.answers.findIndex((a) => isRight(a.choice))
    assert.equal(q.answers[at].text, q.said)
    places.add(at)
  }
  assert.equal(places.size, 3)
})

test('scenes: one question for each passage heard, tied to its kite', () => {
  const frames = [1, 2, 3, 4, 5, 6].map((n) => ({ kind: 'frame', id: `T${n}`, tone: 'n' }))
  const asked = questionsFor(frames, { heard: [true, true, true, false, true, true] })
  assert.deepEqual(asked.map((q) => [q.slot, q.id]), [[0, 'T1'], [1, 'T2'], [2, 'T3'], [4, 'T5'], [5, 'T6']])
  assert.equal(questionsFor(story(1))[0].slot, 'round')
})

// Whole rounds through the engine, with the breather's own presses left out: these are
// kites as the engine closes them.
const kiteOn = (plan, scored = true) => ({ ...plan, size: 'full', scored, ended: scored ? 'flown' : 'stop' })
const even = RULES.plans.even.full
const quick = { ...even, out: 2500 }
const judge = (programme, fits, answers) => judgeRound({ kind: 'listen', row: 'even', programme, gated: programme === 'serial' },
  fits.map((f) => kiteOn(f === false ? quick : even, f !== null)), answers)

test('LE5 to LE7: what the answers do, in the engine', () => {
  const five = [true, true, false, true, true, true]
  assert.equal(judge('serial', five).heldSlot, 4)
  assert.equal(judge('serial', five, { round: { right: true } }).earnedSlot, 4)
  assert.equal(judge('serial', five, { round: { right: false } }).earned, false)
  const fits = [true, true, true, true, false, true]
  const answers = (two) => Object.fromEntries([true, two, true, true, true, true].map((right, i) => [i, { right }]))
  assert.equal(judge('frames', fits, answers(false)).earned, false)
  assert.equal(judge('frames', fits, answers(true)).earnedSlot, 3)
})

// The words themselves.

const BODY = /\b(breath\w*|air|smok\w*|sigh\w*|yawn\w*|pant\w*|inhal\w*|exhal\w*|lungs?|chok\w*|cough\w*|gasp\w*|drown\w*|panic\w*|die[sd]?|dead|death|kill\w*|blood|hospital|sick|ill|illness|injur\w*|hurt)\b/i
const CONTROLS = /\b(hold|press|rest|let go|begin|pause)\b/i

test('no passage speaks of breathing, harm or the controls', () => {
  for (const clip of clipIds()) assert.doesNotMatch(textOf(clip), BODY, clip)
  for (const p of everyPiece) assert.doesNotMatch(textOf(p.id), CONTROLS, p.id)
  for (const f of FRAMES) for (const tone of TONES) assert.doesNotMatch(say(f.short, tone), CONTROLS, f.id)
})

test('a short cut changes the same words as the long one', () => {
  for (const f of FRAMES) {
    const swaps = (t) => [...t.matchAll(/\{([^}]*)\}/g)].map((m) => m[1].split('|'))
    for (const s of [...swaps(f.long), ...swaps(f.short)]) assert.equal(s.length, 3, f.id)
    const known = new Set(swaps(f.long).map(String))
    for (const s of swaps(f.short)) assert.ok(known.has(String(s)) || f.id === 'T5', `${f.id} ${s}`)
  }
})

test('wrong answers are as long as the right one', () => {
  const sets = [...FRAMES.map((f) => [f.id, f.answers]), ...SERIALS.flatMap((s) => s.episodes.flatMap((e) => Object.entries(e.asks).map(([k, q]) => [`${e.title} ${k}`, q.answers])))]
  for (const [id, answers] of sets) {
    assert.equal(new Set(answers).size, 3, id)
    const [right, ...wrong] = answers.map((a) => a.length)
    for (const w of wrong) assert.ok(Math.abs(w - right) <= Math.max(5, right * 0.3), `${id}: ${answers}`)
    // The right one must not stand out as the longest by more than a few letters.
    assert.ok(right <= Math.max(...wrong) + 4, `${id}: ${answers}`)
    for (const a of answers) assert.equal(a, a.toLowerCase(), id)
  }
})

test('every episode has six pieces, and question a needs only the first four', () => {
  for (const s of SERIALS) for (const e of s.episodes) {
    assert.equal(e.pieces.length, 6)
    assert.ok(Math.max(...e.asks.a.on) <= 4, e.title)
  }
})
