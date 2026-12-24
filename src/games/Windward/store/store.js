// The store: append-only facts, one adapter underneath.
//
// Nothing here changes or removes a fact, except clear(), which the player asks for.
// Whatever cannot be saved stays in memory, is tried again, and shows in status().

import { deviceAdapter } from './device.js'
import { freeze, inOrder, problemIn, sameFact, unwrap, wrap } from './record.js'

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
  let unreadable = new Map()    // id -> { raw, why }
  let refused = 0
  let conflicts = 0
  let missing = 0
  let why = null
  let epoch = null
  let list = null
  let state = null
  let unwatch = () => {}

  const unsaved = () => [...held.values()].filter((e) => !e.saved)

  function changed() {
    list = null
    state = null
    // A screen that throws must not stop a kite from being saved.
    for (const fn of [...listeners]) { try { fn() } catch (e) { console.error('windward store: a listener failed', e) } }
  }

  // Take in one record found in the adapter. True if it was news.
  function takeIn(id, raw) {
    const mine = held.get(id)
    if (mine?.raw === raw) { const news = !mine.saved; mine.saved = true; return news }
    const found = unwrap(raw, reading)
    if (!found.fact || found.fact.id !== id) {
      if (unreadable.get(id)?.raw === raw) return false
      unreadable.set(id, { raw, why: found.why ?? 'damaged' })
      return true
    }
    unreadable.delete(id)
    if (mine) {
      if (sameFact(mine.fact, found.fact)) held.set(id, { ...found, fact: mine.fact, saved: true })
      else if (!mine.clash) { mine.clash = true; conflicts++ }
      return true
    }
    held.set(id, { ...found, saved: true })
    return true
  }

  // Read the adapter again. It adds what is new. It forgets only what was cleared.
  function look() {
    let news = false
    const latest = adapter.epoch()
    if (latest !== epoch) { held.clear(); unreadable = new Map(); missing = 0; epoch = latest; news = true }
    const records = adapter.read()
    for (const { id, raw } of records) news = takeIn(id, raw) || news
    // Gone, and nobody pressed clear: the browser's own settings, most likely. Writing
    // them back would undo what the person asked the browser for, so only say so.
    const there = new Set(records.map((r) => r.id))
    const gone = [...held].filter(([id, e]) => e.saved && !there.has(id)).length
    if (gone !== missing) { missing = gone; news = true }
    return news
  }

  function write(entry, how) {
    const { id } = entry.fact
    let failed = adapter.write(id, entry.raw, how)
    if (failed?.held !== undefined) {
      takeIn(id, failed.held)
      if (held.get(id).saved) return null                      // another tab saved the same fact
      if (unreadable.get(id)?.why === 'damaged') {
        failed = adapter.setAside(id) ?? adapter.write(id, entry.raw, how)
        if (!failed) unreadable.delete(id)
      } else return { why: 'conflict' }
    }
    if (!failed) entry.saved = true
    return failed
  }

  // Everything not yet saved, oldest first. Each is tried: a small one may still fit, and
  // an account adapter can send what the device has no room for.
  function saveRest(how) {
    why = null
    for (const entry of unsaved().sort(inOrder)) {
      why = write(entry, how)?.why ?? why
    }
    if (!held.size) why = adapter.check()
  }

  const nextPlace = () => [...held.values()].reduce((top, e) => (e.d === adapter.device() ? Math.max(top, e.n) : top), 0) + 1

  // Puts a sound record in memory, and says what became of it.
  function hold(found) {
    const before = held.get(found.fact.id)
    if (before) return sameFact(before.fact, found.fact) ? 'already' : 'conflict'
    held.set(found.fact.id, { ...found, saved: false })
    return 'added'
  }

  function start(next) {
    unwatch()
    adapter = next
    epoch = adapter.epoch()
    look()
    why = adapter.check()
    unwatch = adapter.watch({
      record(id, raw) {
        if (!takeIn(id, raw)) return
        if (!unsaved().length) why = null
        changed()
      },
      look() { if (look()) changed() },
      changed,
    })
  }
  start(adapter)

  // The best clock there is. Give this to career/, and stamp new facts with it.
  const now = () => adapter.now?.() ?? clock()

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
      const n = nextPlace()
      const copy = JSON.parse(JSON.stringify(fact))
      const became = hold({ fact: freeze(copy), d, n, raw: wrap(copy, d, n) })
      if (became === 'conflict') { conflicts++; changed(); return { ok: false, why: 'conflict' } }
      saveRest()
      changed()
      const { saved } = held.get(fact.id)
      return { ok: saved, why: saved ? null : why, ...(became === 'already' && { already: true }) }
    },

    // Try again to save what is still only in memory.
    retry() { saveRest(); changed(); return unsaved().length === 0 },

    // What the screens may tell the player. `safe` is the one to watch.
    //   place      'device' or 'account'
    //   why        null, 'full', 'blocked' or 'conflict'
    //   unsaved    facts that will be gone when this page closes
    //   waiting    facts saved here that have not reached the account yet
    //   damaged, newer   records left where they are, but not in facts()
    //   refused, conflicts   facts turned away since the page opened
    //   missing    facts in this page that the browser no longer has
    status() {
      if (state) return state
      const n = unsaved().length
      const count = (w) => [...unreadable.values()].filter((u) => u.why === w).length
      return (state = Object.freeze({
        safe: n === 0 && !why && !refused && !conflicts && !missing,
        place: adapter.place, why, unsaved: n, waiting: adapter.waiting?.() ?? 0,
        damaged: count('damaged'), newer: count('newer'), refused, conflicts, missing,
      }))
    },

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
      return { ok: unsaved().length === 0, why, ...report }
    },

    // Removes everything here, in every tab. Only when the player asks.
    clear() {
      const failed = adapter.clear(makeId())
      held.clear()
      unreadable = new Map()
      refused = conflicts = missing = 0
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
      const taken = bring ? [...held.values()].sort(inOrder) : []
      held.clear()
      unreadable = new Map()
      refused = conflicts = missing = 0
      start(next)
      for (const entry of taken) if (hold(entry) === 'conflict') conflicts++
      saveRest({ brought: true })
      changed()
      return { brought: taken.length, unsaved: unsaved().length }
    },

    close() { unwatch(); listeners.clear() },
  }
}
