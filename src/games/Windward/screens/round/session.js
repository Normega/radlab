// One round being flown: the engine's round, the voice that goes with it, the facts as they
// happen, and what to show. No React and no clock: every call is given the time, on the
// clock the presses carry.
//
//   const s = createSession({ step, size, wrap, load, id, write, kites, voice, sound })
//   s.frame(t)          each frame while the round is on screen
//   s.look(t)           what the screen says: small, and the same until something changes
//   s.draw(t)           what the live kite needs: { parts, bead, stitched, hidden }
//   s.watchFrom(t)      by heart: the bead starts its one turn
//   s.round             for the Pads
//   s.stop(why, t), s.goOn(t), s.smaller(t), s.end(t), s.dizzy(t), s.call(value, t), s.answer(q, choice, t)
//
// `voice`: null, or { radio, voice, captions, soundOn(), level }. `write(name, data)` adds a
// fact. `air(note)` keeps the one note about a kite that has not closed, or null. `sound`: null, or the game's sound, for the bells and what steps back under a voice.

import { KINDS, PARTS, SIZES, createRound, guideAt, guideSchedule, planFor, rowFor, slotsOf } from '../../core/index.js'
import { mayRing } from '../../sound/bells.js'
import { LISTEN, callAt, captionAt, cueFor, fairFrom, howGiven, isRight, questionsFor, textOf } from '../../listen/index.js'

const SAME_BEGIN = 60                                  // ms within which two begins are one
// How long a finished kite stays on the sheet before it lifts off, by where the round is.
// By heart it stays with its plan until the next one begins (R40).
const HOLD_MS = { rest: 0, wait: 900, revealed: 1500, over: 600, heartRest: 1200 }
const sideFits = (kite) => (kite.ended === 'flown' && kite.scored ? PARTS.filter((p) => !kite.failed.includes(p)) : [])

// The sides to stitch: those on the plan, or for a rule all it compares, once it is met.
const COMPARES = { even: ['in', 'out'], longTail: ['in', 'out'], tallTop: ['in', 'out'], rightWing: ['pause', 'rest'], leftWing: ['pause', 'rest'] }
export function stitchesOf(spec, kite) {
  if (!kite || spec.kind === 'own') return []
  if (spec.kind === 'rule') return kite.success ? COMPARES[spec.row] ?? PARTS : []
  return sideFits(kite)
}
export const canShrink = (spec, size) => KINDS[spec.kind].sized && KINDS[spec.kind].patterned && (spec.kind !== 'rule' || spec.row === 'slow') && size !== SIZES.at(-1)

export function createSession({ step, size: startSize, wrap = (r) => r, load, id, single = false, write: save = () => {}, air = () => {}, kites = [], outsideMs = 0, voice = null, sound = null, asked = [], pressing = 'two' }) {
  const { spec } = step
  // The one kite of F7 is not a round, and nothing of it is kept, but for a dizzy press.
  const write = single ? () => {} : save
  const kind = KINDS[spec.kind]
  const core = createRound({ spec, size: startSize, control: 'two', load, kites, outsideMs })
  const round = wrap(core)
  let begun = kites.length > 0 || outsideMs > 0
  let told = outsideMs                                 // patterned time outside kites, as written down
  let noted = ''                                       // the note about what is in the air
  let kept = kites.length
  let ended = false
  let kite = null                                      // the kite in the air: { at, slot, cue, given, spoken }
  let waiting = null                                   // the call, held back while a voice finishes: { at }
  let watchAt = null
  let watched = null                                   // the plan the bead has shown
  let passages = spec.passages ?? null
  let aways = 0
  let shown = kites.length                             // kites that may be seen
  let shownAt = -Infinity
  const heard = {}                                     // slot -> its passage was given to the end
  let lost = null                                      // level 5: the words cut off by a stop
  let questions = null

  const viewAt = (t) => round.view(t)
  const cueOf = (slot, size) => cueFor(planFor(spec, size, slot), passages[slot], { voice: voice.voice, seed: spec.seed, slot })
  const clipsFrom = (slot, size) => passages.slice(slot).map((_, i) => cueOf(slot + i, size).clip)

  function hush(ms) {
    if (kite?.spoken || waiting) voice?.radio.fade(ms)
    sound?.over?.()
    sound?.quiet?.()
  }
  // A kite starts, or starts over: its bells and its passage are placed against that moment.
  function open(at, v) {
    kite = { at, slot: v.slot, cue: null, given: null, spoken: false }
    lost = null
    if (mayRing(spec) && v.plan) sound?.ring?.(guideSchedule(v.plan), at, { far: step.script === 'F6' })
    if (!voice) return
    const cue = cueOf(v.slot, v.size)
    const given = howGiven({ captions: voice.captions, soundOn: voice.soundOn(), ready: voice.radio.ready(cue.clip, voice.voice) })
    const aloud = given === 'voice' || given === 'both'
    Object.assign(kite, { cue, given })
    if (aloud) {
      kite.spoken = voice.radio.speak(cue, at)
      if (!kite.spoken) kite.given = 'wordsNoSound'
      else sound?.under?.(at + cue.startsAt, at + cue.endsAt)
    }
  }
  // A kite closed: write it down, and decide when the call may come (L15).
  function close(k, slot) {
    let said
    if (voice) {
      const cue = kite?.slot === slot && kite.cue ? kite.cue : cueOf(slot, k.size)
      const closedAt = k.end - k.begin
      const call = k.scored ? callAt({ level: voice.level, cue, closedAt }) : null
      const how = !call ? 'cut' : call.fades ? 'faded' : 'finished'
      const p = passages[slot]
      heard[slot] = how === 'finished'
      said = { id: p.id, tone: p.tone, cut: cue.cut, voice: voice.voice, startsAt: cue.startsAt, endsAt: cue.endsAt, repeat: !!p.repeat, given: kite?.given ?? 'words', how }
      if (call) waiting = { at: k.begin + call.at, cue, given: said.given, begin: k.begin, fades: call.fades }
      if (call?.fades) { voice.radio.fade(LISTEN.FADE_LATE); sound?.over?.() }
      if (!call && voice.level === 5 && closedAt < cue.endsAt) lost = textOf(cue.clip)
    }
    write('kite', { round: id, slot, kite: k, voice: said })
  }

  function sync(t) {
    const v = viewAt(t)
    if (v.state === 'kite' && v.phase === 'rest') {
      const at = Math.floor(t) - Math.round(v.parts.rest)
      if (!kite || kite.slot !== v.slot || Math.abs(kite.at - at) > SAME_BEGIN) {
        settle()
        open(at, v)
      }
    }
    if (!begun && (v.begun || core.kiteOpen || v.used > 0)) { begun = true; write('begun', { round: id, step, size: startSize, control: pressing }) }
    settle()
    tell(t)
    note(t, v)
    if (kite && v.state === 'wait') { hush(LISTEN.FADE_EXIT); kite = null; aways++ }      // put away, or let go
    if (kite && ['call', 'ask', 'over'].includes(v.state)) kite = null
    if (waiting && t >= waiting.at) waiting = null
    const seen = v.state === 'call' ? v.used - 1 : v.used
    if (seen !== shown) { shown = seen; shownAt = t }
    if (v.state === 'over' && !ended && begun) finish(t)
    return v
  }
  // Breathing that no kite covers still counts toward the day (F3).
  function tell(t) {
    const { outside } = core.time(t)
    if (begun && outside > told) { write('time', { round: id, ms: outside - told }); told = outside }
  }
  // What is in the air, for a page that dies before it can say so (F7).
  function note(t, v) {
    const open = core.kiteOpen
    const going = open || kite || v.joining
    const key = going ? `${open ? 'kite' : 'run'}:${v.used}:${open || kite ? kite?.at : ''}` : ''
    if (key === noted) return
    noted = key
    air(going ? { round: id, slot: core.kites.length, size: v.size, kind: open ? 'kite' : 'run', begin: kite?.at ?? t } : null)
  }
  function settle() {
    const all = core.kites
    for (; kept < all.length; kept++) close(all[kept], kept)
  }
  function finish(t) {
    ended = true
    tell(t)
    air(null)
    const { endedBy } = core.view(t)
    write('ended', { round: id, how: endedBy, kites: core.kites })
  }

  // The bead goes round once before the first kite, and again if the size changes (R38).
  const watchDue = (v) => (v.state === 'wait' && v.watch && watched !== v.watch ? v.watch : null)

  function asks() {
    questions ??= questionsFor(passages, { seed: spec.seed, asked, heard: passages.map((_, slot) => !!heard[slot]) })
    return questions
  }

  const session = {
    id, spec, round, single,
    get begun() { return begun },
    get ended() { return ended },
    get passages() { return passages },
    clips: () => (voice ? clipsFrom(core.view(0).slot, core.view(0).size) : []),

    frame(t) {
      round.advance(t)
      if (watchAt !== null) {
        const v = viewAt(t)
        if (t - watchAt >= guideSchedule(v.plan).ms) { watched = v.watch; watchAt = null }
      }
      sync(t)
    },
    watchFrom(t) { watchAt = t },
    get watching() { return watchAt !== null },

    look(t) {
      const v = viewAt(t)
      const due = watchDue(v)
      const lastSlot = v.used - 1
      const last = v.state === 'call' ? v.used >= 2 ? core.kites[v.used - 2] : null : v.last
      const shownSlot = v.state === 'call' ? lastSlot - 1 : lastSlot
      const since = kite ? t - kite.at : waiting ? t - waiting.begin : null
      const cue = kite?.cue ?? waiting?.cue ?? null
      const given = kite?.given ?? waiting?.given ?? null
      const talking = !!cue && !waiting?.fades && since >= cue.startsAt && since < cue.endsAt
      const state = watchAt !== null ? 'watching' : due ? 'watch' : v.state === 'call' && waiting ? 'ending' : v.state
      const heartPlan = kind.ghost === 'after'
      const hold = state === 'over' || state === 'ask' ? HOLD_MS.over
        : state === 'wait' && !v.joining ? (heartPlan ? Infinity : kind.hidden ? HOLD_MS.revealed : HOLD_MS.wait)
          : state === 'kite' && v.phase === 'rest' && heartPlan && !kind.hidden ? HOLD_MS.heartRest : 0
      const onShow = last?.ended === 'flown' && t - shownAt < hold ? last : null
      const plan = state === 'watch' || state === 'watching' ? v.plan
        : onShow ? planFor(spec, onShow.size, shownSlot)
          : heartPlan ? null : v.plan
      return {
        state, phase: v.phase, joining: !!v.joining, cue: v.cue, size: v.size, howTo: !!v.howTo, aways, paused: !!v.paused, tip: v.tip ?? null,
        slot: v.slot, used: v.used, row: rowFor(spec, v.slot), plan,
        slots: v.slots, earned: v.earned, earnedSlot: v.earnedSlot, heldSlot: v.heldSlot,
        last, lastSlot: shownSlot, onShow: !!onShow, aloft: shownSlot + (onShow ? 0 : 1), hidden: kind.hidden && !onShow && state !== 'watch' && state !== 'watching',
        endedBy: v.endedBy, beginIs: v.beginIs,
        talking: talking && (given === 'voice' || given === 'both'), given,
        caption: cue && given !== 'voice' && !waiting?.fades ? captionAt(cue, since, { level: voice.level, kiteOpen: !!kite }) : null,
        whole: cue && (given === 'words' || given === 'wordsNoSound') ? cue.text : null,
        watchLeft: watchAt === null ? null : Math.max(0, guideSchedule(v.plan).ms - (t - watchAt)),
      }
    },
    draw(t) {
      const l = session.look(t)
      const v = viewAt(t)
      if (l.state === 'watching') return { parts: null, bead: guideAt(guideSchedule(v.plan), t - watchAt), stitched: [], hidden: false }
      if (l.onShow) return { parts: l.last, bead: null, stitched: stitchesOf(spec, l.last), hidden: false }
      return { parts: l.state === 'kite' ? v.parts : null, bead: l.state === 'kite' ? v.bead : null, stitched: [], hidden: l.hidden }
    },

    stop(why, t) {
      const used = kept                                // the pads may have let go already: count from what was last seen
      const talking = kite?.cue
      round.letGo(why, t)
      watchAt = null
      hush(LISTEN.FADE_EXIT)
      waiting = null
      sync(t)
      kite = null
      return { kiteLost: core.kites.length > used, lost: talking ? lost : null }
    },
    smaller(t) {
      const { size } = core.view(t)
      const to = SIZES[SIZES.indexOf(size) + 1]
      if (!to || !canShrink(spec, size)) return size
      round.setSize(to, t)
      write('size', { size: to, from: 'smaller' })     // at once, so a round gone on with keeps it (F8)
      sync(t)
      voice?.radio.preload(clipsFrom(core.view(t).slot, to), voice.voice)
      return to
    },
    // All weather off: the unpleasant ones still to come are told in their plain version (L9).
    calmWeather(t) {
      if (!passages) return
      const { slot, size } = core.view(t)
      passages = fairFrom(passages, slot)
      voice?.radio.preload(clipsFrom(slot, size), voice.voice)
    },
    setCaptions(to) { if (voice) voice.captions = to },
    end(t) {
      hush(LISTEN.FADE_EXIT)
      waiting = null
      round.end('stop', t)
      sync(t)
      // A story cut so short that nothing can be asked about it is simply over.
      if (session.look(t).state === 'ask' && !asks().length) { core.end('stop', t); sync(t) }
    },
    dizzy(t) {
      hush(LISTEN.FADE_EXIT)
      waiting = null
      watchAt = null
      const was = ended
      round.end('dizzy', t)
      sync(t)
      if (single) save('dizzy', { round: null })
      else if (was || !begun) write('dizzy', { round: begun ? id : null })
    },
    // The page is going for good: what is in the air is let go and kept.
    away(t) { if (!ended) session.stop('hidden', t) },

    call(value, t) {
      const { state, slot } = session.look(t)
      if (state !== 'call') return false
      round.call(value, t)
      write('call', { round: id, slot, value })
      sync(t)
      return true
    },
    // What is still to be asked, as cards: [{ slot, id, ask, said, answers }]
    questions(t) {
      const { toAnswer } = core.view(t)
      const left = asks().filter((q) => toAnswer.includes(q.slot))
      if (!left.length && core.view(t).state === 'ask') { core.end('stop', t); sync(t) }
      return left
    },
    answer(q, choice, t) {
      round.answer(q.slot, isRight(choice), t, { choice })
      write('answer', { round: id, slot: q.slot, question: q.id, choice, right: isRight(choice) })
      sync(t)
    },
    kites: () => core.kites,
    slotCount: slotsOf(spec),
  }
  return session
}
