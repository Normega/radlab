// The store: append-only facts, one adapter underneath.
//
// Nothing here changes or removes a fact, except clear(), which the player asks for.
// Whatever cannot be saved stays in memory, is tried again, and shows in status().

import { deviceAdapter } from './device.js'
import { freeze, inOrder, problemIn, sameFact, unwrap, wrap } from './record.js'

// What the daily limits are worked out from. When the device is full these may use the
// room held back: 'always' down to the last of it, 'while' only the first half.
const VITAL = { dizzy: 'always', begun: 'always', ended: 'always', time: 'always', clock: 'always', kite: 'while', size: 'while' }

const FILE = { app: 'windward', kind: 'kites', v: 1 }

// crypto.randomUUID is missing on a phone that opens the dev server over plain http.
export function newId() {
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('')
}

export function createStore({ adapter: first, clock = Date.now, reading, makeId = newId } = {}) {
  let adapter = first ?? deviceAdapter({ newId: makeId })
  const listeners = new Set()
  const held = new Map()        // id -> { fact, d, n, raw, saved }
  const loose = new Set()       // ids in held that are not saved
  let unreadable = new Map()    // id -> { raw, why, count }
  let refused = 0
  let conflicts = 0
  let missing = 0
  let why = null
  let epoch = null
  const tops = new Map()        // device id -> the last place given to one of its facts
  let lost = 0                  // facts that another visit, or another tab, says it could not save
  const me = makeId()           // this visit, for its own note about that
  let seenAt = {}               // id of an unreadable record -> when this device first met it
  let list = null
  let state = null
  let unwatch = () => {}

  const put = (id, entry) => {
    held.set(id, entry)
    if (entry.saved) loose.delete(id); else loose.add(id)
    tops.set(entry.d, Math.max(tops.get(entry.d) ?? 0, entry.n))
  }
  const empty = () => { held.clear(); loose.clear(); unreadable = new Map(); refused = conflicts = missing = 0; tops.clear() }

  function changed() {
    list = null
    state = null
    // A screen that throws must not stop a kite from being saved.
    for (const fn of [...listeners]) { try { fn() } catch (e) { console.error('windward store: a listener failed', e) } }
  }

  // Take in one record found in the adapter. True if it was news.
  function takeIn(id, raw, known) {
    const mine = held.get(id)
    if (mine?.raw === raw) { const news = !mine.saved; put(id, { ...mine, saved: true }); return news }
    const found = unwrap(raw, reading, known)
    if (!found.fact || found.fact.id !== id) {
      if (unreadable.get(id)?.raw === raw) return false
      unreadable.set(id, { raw, why: found.why ?? 'damaged', count: found.count ?? 1 })
      return true
    }
    unreadable.delete(id)
    if (mine) {
      if (sameFact(mine.fact, found.fact)) put(id, { ...found, fact: mine.fact, saved: true })
      else if (!mine.clash) { mine.clash = true; conflicts++ }
      return true
    }
    put(id, { ...found, saved: true })
    return true
  }

  // Read the adapter again. It adds what is new. It forgets only what was cleared.
  function look() {
    let news = false
    const latest = adapter.epoch()
    if (latest !== epoch) { empty(); epoch = latest; news = true }
    const records = adapter.read()
    for (const { id, raw, r } of records) news = takeIn(id, raw, r) || news
    // Gone, and nobody pressed clear: the browser's own settings, most likely. Writing
    // them back would undo what the person asked the browser for, so only say so.
    const there = new Set(records.map((r) => r.id))
    const gone = [...held].filter(([id, e]) => e.saved && !there.has(id) && !adapter.isSafe?.(id)).length
    if (gone !== missing) { missing = gone; news = true }
    if (news) noteUnread()
    const others = lostElsewhere()
    if (others !== lost) { lost = others; news = true }
    return news
  }

  // A record that cannot be read has no date of its own, and career/ needs one: what might
  // have been a dizzy press closes the day it was met, not every day.
  function noteUnread() {
    const was = adapter.note('unread') ?? {}
    seenAt = Object.fromEntries([...unreadable.keys()].map((id) => [id, was[id] ?? seenAt[id] ?? now()]))
    if (!sameFact(was, seenAt)) adapter.setNote('unread', unreadable.size ? seenAt : null)
  }

  function write(entry, how) {
    const { id } = entry.fact
    const terms = { ...how, vital: VITAL[entry.fact.type] }
    let failed = adapter.write(id, entry.raw, terms)
    if (failed?.held !== undefined) {
      takeIn(id, failed.held)
      if (held.get(id).saved) return null                      // another tab saved the same fact
      if (unreadable.get(id)?.why === 'damaged') {
        failed = adapter.setAside(id) ?? adapter.write(id, entry.raw, terms)
        if (!failed) { unreadable.delete(id); noteUnread() }
      } else return { why: 'conflict' }
    }
    if (!failed) put(id, { ...entry, saved: true })
    return failed
  }

  // Everything not yet saved, oldest first. Each is tried: a small one may still fit, and
  // an account adapter can send what the device has no room for.
  function saveRest(how) {
    why = null
    for (const entry of [...loose].map((id) => held.get(id)).sort(inOrder)) {
      why = write(entry, how)?.why ?? why
    }
    if (!held.size) why = adapter.check()
    noteLost()
  }

  // Facts only in memory are gone at the next visit, so leave word of how many. It is
  // written at once, because a page that dies gives no warning.
  // Each visit has its own note, and takes it back if it can save them after all.
  function noteLost() {
    const n = loose.size || null
    if (adapter.note(`lost/${me}`) !== n) adapter.setNote(`lost/${me}`, n)
  }
  const lostElsewhere = () => [...adapter.notes('lost/')].reduce((n, [who, k]) => (who === me ? n : n + (Number(k) || 0)), 0)

  // Puts a sound record in memory, and says what became of it.
  function hold(found) {
    const before = held.get(found.fact.id)
    if (before) return sameFact(before.fact, found.fact) ? 'already' : 'conflict'
    put(found.fact.id, { ...found, saved: false })
    return 'added'
  }

  function start(next) {
    unwatch()
    adapter = next
    epoch = adapter.epoch()
    adapter.tidy()
    look()
    why = adapter.check()
    unwatch = adapter.watch({
      record(id, raw) {
        if (!takeIn(id, raw)) return
        noteUnread()
        saveRest()                                       // there may be room again
        changed()
      },
      look() { if (look()) changed() },
      changed,
    })
  }
  // The best clock there is. Give this to career/, and stamp new facts with it.
  const now = () => adapter.now?.() ?? clock()
  start(adapter)

  function status() {
    if (state) return state
    const count = (w) => [...unreadable.values()].reduce((n, u) => (u.why === w ? n + u.count : n), 0)
    const worst = why ?? (lost ? 'lost' : adapter.low() ? 'low' : null)
    return (state = Object.freeze({
      safe: !loose.size && !worst && !refused && !conflicts && !missing,
      place: adapter.place, why: worst, unsaved: loose.size, waiting: adapter.waiting?.() ?? 0, lost, unguarded: adapter.spent(),
      damaged: count('damaged'), newer: count('newer'), refused, conflicts, missing,
    }))
  }

  return {
    now,

    // The same frozen list until something changes, so React can compare it.
    facts: () => (list ??= Object.freeze([...held.values()].sort(inOrder).map((e) => e.fact))),

    // { ok, why, already }. ok means it is saved. If not, it is still in facts(), unless
    // why is 'bad' (it cannot be written down; `where` says which part) or 'conflict'
    // (that id already says something else).
    add(fact) {
      const where = problemIn(fact)
      if (where !== null) {
        refused++
        console.error(`windward store: a fact was refused at "${where}"`)
        changed()
        return { ok: false, why: 'bad', where }
      }
      if (adapter.epoch() !== epoch) look()
      const d = adapter.device()
      const n = (tops.get(d) ?? 0) + 1
      const copy = JSON.parse(JSON.stringify(fact))
      const became = hold({ fact: freeze(copy), d, n, raw: wrap(copy, d, n) })
      if (became === 'conflict') { conflicts++; changed(); return { ok: false, why: 'conflict' } }
      saveRest()
      changed()
      const { saved } = held.get(fact.id)
      return { ok: saved, why: saved ? null : why, ...(became === 'already' && { already: true }) }
    },

    // The player has read what status() said and pressed close: try again to save what is
    // only in memory, and stop telling of an earlier visit. True if all is well now.
    retry() {
      for (const who of adapter.notes('lost/').keys()) if (who !== me) adapter.setNote(`lost/${who}`, null)
      lost = 0
      saveRest()
      changed()
      return status().safe
    },

    // One small note outside the facts, written over each time: the kite in the air, so
    // that a page that dies mid-kite can still count it (career's factsFromAir). null takes
    // it away. Read it only in the tab that may fly, or another tab's kite would look lost.
    air: () => adapter.note('air'),
    setAir: (value) => adapter.setNote('air', value) === null,

    // The records facts() leaves out: [{ id, why, count, fact, seenAt }]. fact is what could
    // still be made out, unchecked, or null. count is more than 1 for a whole block. seenAt:
    // when this device first met it. For derive(facts, { unread }).
    unread: () => [...unreadable].map(([id, { raw, why: reason, count }]) => {
      let made = null
      try { made = JSON.parse(raw).f ?? null } catch { /* nothing to make out */ }
      return { id, why: reason, count, fact: freeze(made), seenAt: seenAt[id] }
    }),

    // What the screens may tell the player. `safe` is the one to watch.
    //   place      'device' or 'account'
    //   why        null, or the worst of these:
    //              'full', 'blocked', 'conflict'   some facts could not be saved
    //              'lost'   another visit could not save `lost` facts. If it has closed they are gone
    //              'low'    all is saved so far, but the device is nearly full
    //   unsaved    facts that will be gone when this page closes
    //   unguarded  true: not even a dizzy press or a begun round would survive a reload, so
    //              the daily limits cannot be kept. No planned round should begin
    //   waiting    facts saved here that have not reached the account yet
    //   damaged, newer   records left where they are, but not in facts()
    //   refused, conflicts   facts turned away since the page opened
    //   missing    facts in this page that the browser no longer has
    status,

    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },

    // Everything, as text, with what could not be saved or read as well.
    exportAll() {
      const records = [...held.values()].sort(inOrder).map((e) => JSON.parse(e.raw))
      return JSON.stringify({ ...FILE, at: now(), records, unread: [...unreadable.values()].map((u) => u.raw) })
    },

    // Adds what a text holds. Removes and replaces nothing.
    importAll(text) {
      let file
      try { file = JSON.parse(text) } catch { return { ok: false, why: 'unreadable' } }
      if (file?.app !== FILE.app || file.kind !== FILE.kind || !Array.isArray(file.records)) return { ok: false, why: 'notKites' }
      if (file.v > FILE.v) return { ok: false, why: 'newer' }
      const report = { added: 0, already: 0, conflict: 0, damaged: 0, newer: 0 }
      if (adapter.epoch() !== epoch) look()
      for (const raw of [...file.records.map((r) => JSON.stringify(r)), ...(file.unread ?? []).map(String)]) {
        const found = unwrap(raw, reading)
        report[found.fact ? hold(found) : found.why]++
      }
      saveRest()
      changed()
      return { ok: !loose.size, why, ...report }
    },

    // Removes everything here, in every tab. Only when the player asks.
    clear() {
      const failed = adapter.clear(makeId())
      empty()
      lost = 0
      epoch = adapter.epoch()
      why = failed?.why ?? null
      look()
      changed()
      return !failed
    },

    // Put another adapter underneath, for signing in and out. The screens keep the same
    // store. bring: true takes every fact along; the old adapter keeps its copies, for
    // the caller to clear once the new one has them. Without it, facts that were never
    // saved are left behind, so check status() first.
    switchTo(next, { bring = false } = {}) {
      // Only what is still here. Another tab may have moved these kites into someone's
      // account already, and this page would still be showing them.
      const there = new Set(bring ? adapter.read().map((r) => r.id) : [])
      const taken = bring ? [...held.values()].filter((e) => !e.saved || there.has(e.fact.id)).sort(inOrder) : []
      if (bring) adapter.setNote(`lost/${me}`, null)
      empty()
      lost = 0
      start(next)
      for (const entry of taken) if (hold(entry) === 'conflict') conflicts++
      saveRest({ brought: true })
      changed()
      return { brought: taken.length, unsaved: loose.size }
    },

    close() { unwatch(); listeners.clear() },
  }
}
