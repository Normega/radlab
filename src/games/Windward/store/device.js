// The device adapter: one entry in localStorage for each new fact, and blocks of a
// hundred for older ones.
//
// One entry each, so two tabs never write over each other and one damaged entry harms
// only itself. localStorage and not IndexedDB, because a write is finished when the
// call returns: a tab closed in the middle of a round has already saved its kites.
//
// Room. Older facts are packed, every character kept, which takes a quarter of the space.
// Some room is held back, so that what the daily limits are worked out from can still be
// saved when nothing else can.
//
// Removing. All records and notes sit under a generation, and one entry names the
// generation in force. Removing everything is a single write of a new name: a page that
// dies has done all of it or none, and whatever another tab was still writing goes to
// the old generation, which nobody reads. Old ones are swept away when there is time.
//
// What any adapter must supply:
//   place                 'device', or 'account'
//   device()              an id for whoever plays here, made when it is first asked for. It
//                         lasts as long as the generation: nothing ties the next player,
//                         or another account on this device, to the last one
//   epoch()               the generation in force
//   read()                every record held, as [{ id, raw }]. With r, the parsed record,
//                         when it is already known to be sound
//   write(id, raw, how)   null when it is saved. Otherwise { why: 'full' | 'blocked' },
//                         or { held } when that id already holds something else.
//                         how.vital: 'always' or 'while', may use more of the room held back.
//                         how.brought: it comes from another adapter
//   setAside(id)          moves what an id holds out of the way, without deleting it
//   note(name), notes(start), setNote(name, value, how)   small notes that are not facts and
//                         are written over. notes() gives a Map, without the start
//   clear(epoch)          removes every record and note. null, or { why } if that will not last
//   release(id, raw)      lets go of one record, if it is still exactly that one. Only for
//                         moving a guest's kites into an account, once they are safe there
//   watch({ record, look }) tells of a record from another tab, or that all should be
//                         read again. Returns a function that stops it.
//   check()               null, or 'blocked' when the browser saves nothing at all
//   low(), spent()        some, or all, of the room held back is gone
// and, if it has them: now() for a better clock than the device's, waiting() for how many
// facts are safe here but have not reached the account yet, and isSafe(id) for a fact that
// is kept somewhere other than this device.
//
// Here how.under names the generation a write was meant for. If that is no longer the one
// in force, nothing is written: { why: 'stale' }.

import { pack, unpack, unwrap } from './record.js'

const RESERVE = 'windward/reserve'
const HELD_BACK = 120000                                 // characters, of about 5 million
const TOO_LITTLE = 2000
// How much of it each kind must leave. Anything may take the first part, so that the
// player is told while everything is still being saved.
const KEEP = { any: 100000, while: 60000, always: 0 }
const BLOCK = 100                                        // facts in a block
const LOOSE = 20                                         // the newest facts are not packed

const isFull = (e) => e?.name === 'QuotaExceededError' || e?.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e?.code === 22

function browserStorage() {
  try { return globalThis.localStorage ?? null } catch { return null }     // blocked: reading it throws
}

// mayPack(id): whether a fact may go into a block. packed(ids): these just did.
export function deviceAdapter({ storage = browserStorage(), win = globalThis.window, newId, scope = 'guest', mayPack = () => true, packed = () => {} }) {
  const base = `windward/${scope}/`
  const pointer = `${base}gen`
  let memory = null                                      // the pointer, when the device will not take it
  const opened = new Map()                               // block's key -> { text, records }. A block never changes
  const packedIn = new Map()                             // fact's id -> { key, raw }
  const letGo = new Map()                               // block's key -> ids released from it
  let device = {}                                        // { g, id }: the id, and the generation it is for

  const attempt = (work, otherwise) => { try { return storage ? work() : otherwise } catch { return otherwise } }
  const get = (key) => attempt(() => storage.getItem(key), null)
  const drop = (key) => attempt(() => storage.removeItem(key))
  function put(key, raw) {
    if (!storage) return { why: 'blocked' }
    try {
      storage.setItem(key, raw)
      return storage.getItem(key) === raw ? null : { why: 'blocked' }
    } catch (e) { return { why: isFull(e) ? 'full' : 'blocked' } }
  }
  const keys = (from = base) => attempt(() => Array.from({ length: storage.length }, (_, i) => storage.key(i)), [])
    .filter((k) => k?.startsWith(from))

  // ── the room held back ──
  const heldBack = () => get(RESERVE)?.length ?? 0
  // On a device with little room left, no more than about half of what there is.
  function holdBack() {
    const has = heldBack()
    for (let n = HELD_BACK; n > has; n = Math.floor(n / 2)) {
      if (put(RESERVE, 'x'.repeat(n))) continue
      if (n < HELD_BACK) put(RESERVE, 'x'.repeat(Math.max(has, Math.floor(n / 2))))
      return
    }
  }
  // Writes, taking from the room held back as long as `keep` of it is left.
  function putFrom(key, raw, keep) {
    const failed = put(key, raw)
    if (failed?.why !== 'full') return failed
    const left = heldBack() - (key.length + raw.length + 16)
    if (left < keep) return failed
    put(RESERVE, 'x'.repeat(left))
    return put(key, raw)
  }

  // ── the generation in force ──
  // { g, m }: its name, and a memo written in the same stroke (the account's, see account.js).
  function now() {
    try { return JSON.parse(memory ?? get(pointer)) ?? { g: '0', m: null } } catch { return { g: '0', m: null } }
  }
  function point(g, m) {
    const text = JSON.stringify({ g, m }).padEnd(200)    // always the same length, so writing over it needs no room
    const failed = putFrom(pointer, text, 0)
    memory = failed ? text : null
    return failed
  }
  const under = (g) => (g === '0' ? base : `${base}${g}/`)
  const here = (part = '', g = now().g) => `${under(g)}${part}`
  function sweep() {
    const { g } = now()
    if (g !== '0') keys().filter((k) => k !== pointer && !k.startsWith(under(g))).forEach(drop)
  }

  // ── blocks ──
  function records(key) {
    const text = get(key)
    if (text === null) return []
    if (opened.get(key)?.text !== text) {
      const raws = unpack(text)
      // The block's own checksum has been checked, so its records need no second look.
      const held = raws ? raws.map((raw) => { const r = JSON.parse(raw); return { id: r.f.id, raw, r } }) : [{ id: `p/${key.split('/').at(-1)}`, raw: text }]
      opened.set(key, { text, records: held })
      held.forEach(({ id, raw }) => packedIn.set(id, { key, raw }))
    }
    return opened.get(key).records
  }
  const inBlocks = (g) => keys(here('p/', g)).flatMap(records)
  const loose = (g) => {
    const from = here('f/', g)
    return keys(from).map((k) => ({ id: k.slice(from.length), raw: get(k) })).filter(({ raw }) => raw !== null)
  }
  // What an id holds: its own entry first, else the block it is in.
  function rawOf(id) {
    const block = packedIn.get(id)
    return get(here(`f/${id}`)) ?? (block?.key.startsWith(here('p/')) && get(block.key) !== null ? block.raw : null)
  }

  // Puts older facts into blocks. The block is written and read back before the single
  // entries go, so a page that dies in between leaves them twice, never not at all.
  function tidy(least) {
    const { g } = now()                                  // all of it in this one, whatever another tab does
    const facts = here('f/', g)
    const before = new Map(inBlocks(g).map((r) => [r.id, r.raw]))
    const single = []
    for (const r of loose(g)) {
      if (before.get(r.id) === r.raw) { drop(facts + r.id); packed([r.id]) } else single.push(r)
    }
    if (single.length < least) return false
    const ready = single.filter(({ id }) => mayPack(id)).map((r) => ({ ...r, at: unwrap(r.raw).fact?.at }))
      .filter((r) => r.at !== undefined).sort((a, b) => a.at - b.at)
    ready.splice(Math.max(0, ready.length - LOOSE))
    let done = false
    const had = heldBack()
    while (ready.length >= Math.min(BLOCK, least - LOOSE)) {
      const some = ready.splice(0, BLOCK)
      const raws = some.map((r) => r.raw)
      const key = here('p/', g) + newId()
      const text = pack(raws)
      if (unpack(text)?.join('\n') !== raws.join('\n') || putFrom(key, text, 0)) break
      some.forEach((r) => drop(facts + r.id))
      packed(some.map((r) => r.id))
      done = true
    }
    if (heldBack() < had) put(RESERVE, 'x'.repeat(had))  // lent for the blocks, and given back
    if (done) holdBack()
    return done
  }

  return {
    place: 'device',
    device() {
      const { g } = now()
      const id = get(here('device', g)) ?? (device.g === g ? device.id : null)
      if (!id) putFrom(here('device', g), device.id = newId(), 0)
      else device.id = id
      device.g = g
      return device.id
    },
    epoch: () => now().g,
    memo: () => now().m,
    setMemo: (m) => point(now().g, m),
    read: () => [...inBlocks(), ...loose()],
    loose: () => loose(),
    rawOf,
    tidy() {
      if (get(pointer) === null && !memory) point('0', null)                 // so that there is always room to write it over
      drop('windward/device')                            // kept apart from the generations at first
      sweep()
      tidy(BLOCK + LOOSE)
      holdBack()
    },
    write(id, raw, { vital = 'any', under: meant } = {}) {
      const { g } = now()
      if (meant !== undefined && meant !== g) return { why: 'stale' }
      const held = rawOf(id)
      if (held === raw) return null
      if (held !== null) return { held }
      const key = here('f/', g) + id
      const failed = put(key, raw)
      if (failed?.why !== 'full') { if (!failed && heldBack() < HELD_BACK) put(RESERVE, 'x'.repeat(HELD_BACK)); return failed }
      if (tidy(LOOSE + 10) && !put(key, raw)) return null
      return putFrom(key, raw, KEEP[vital])
    },
    // id: a fact's, or 'p/…' for a whole block.
    setAside(id) {
      const key = here(id.startsWith('p/') ? id : `f/${id}`)
      const held = get(key)
      if (held === null) return null
      const failed = put(here(`aside/${id}/${newId()}`), held)
      if (!failed) drop(key)
      return failed
    },
    note(name) { return attempt(() => JSON.parse(storage.getItem(here(`note/${name}`))), null) },
    notes(start) {
      const from = here(`note/${start}`)
      return new Map(keys(from).map((k) => [k.slice(from.length), attempt(() => JSON.parse(storage.getItem(k)), null)]))
    },
    setNote(name, value, { vital = 'always', under: meant } = {}) {
      const { g } = now()
      if (meant !== undefined && meant !== g) return { why: 'stale' }
      const key = here(`note/${name}`, g)
      if (value === null) { drop(key); return null }
      return putFrom(key, JSON.stringify(value), KEEP[vital])
    },
    // memo is written in the same stroke. keep: [{ id, raw, notes }], records that go along.
    // They are written first, and if one of them cannot be, nothing at all has happened.
    clear(epoch, { memo = null, keep = [] } = {}) {
      const next = here('', epoch)
      for (const { id, raw, notes = {} } of keep) {
        const failed = [[`f/${id}`, raw], ...Object.entries(notes).map(([k, v]) => [`note/${k}`, JSON.stringify(v)])]
          .reduce((bad, [k, v]) => bad ?? putFrom(next + k, v, 0), null)
        if (failed) { keys(next).forEach(drop); return failed }
      }
      const was = now().g
      let failed = point(epoch, memo)
      if (failed?.why === 'full') { keys(under(was)).filter((k) => k !== pointer && !k.startsWith(next)).forEach(drop); failed = point(epoch, memo) }
      // A tab that was just opening may have swept these away before the pointer named them.
      for (const { id, raw } of keep) if (get(`${next}f/${id}`) === null) putFrom(`${next}f/${id}`, raw, 0)
      opened.clear()
      packedIn.clear()
      letGo.clear()
      sweep()
      return failed
    },
    // Drops every record but these, to make room before a clear that takes them along.
    shed(ids) {
      keys(here('p/')).forEach(drop)
      loose().filter((r) => !ids.has(r.id)).forEach((r) => drop(here(`f/${r.id}`)))
    },
    release(id, raw) {
      const key = here(`f/${id}`)
      if (get(key) === raw) drop(key)
      for (const block of keys(here('p/'))) {
        const held = records(block)
        if (!held.some((r) => r.id === id && r.raw === raw)) continue
        const gone = letGo.get(block) ?? new Set()
        letGo.set(block, gone.add(id))
        if (held.every((r) => gone.has(r.id))) drop(block)
      }
    },
    check() {
      const failed = put(`${base}check`, 'x')
      drop(`${base}check`)
      return failed?.why === 'blocked' ? 'blocked' : null
    },
    low: () => !!storage && heldBack() < HELD_BACK,
    spent: () => heldBack() < TOO_LITTLE,
    watch({ record, look }) {
      if (!win?.addEventListener) return () => {}
      const onStorage = ({ key, newValue }) => {
        const facts = here('f/')
        if (key === pointer) sweep()                     // what this tab was writing when another one cleared
        if (key === null || key === pointer || key.startsWith(here('note/lost/')) || (key.startsWith(here('p/')) && newValue !== null)) look()
        else if (key.startsWith(facts) && newValue !== null) record(key.slice(facts.length), newValue)
      }
      // A page that was frozen or in the back list has missed what other tabs did.
      const onReturn = () => { if (win.document?.visibilityState !== 'hidden') look() }
      const on = [[win, 'storage', onStorage], [win, 'pageshow', onReturn], [win.document, 'visibilitychange', onReturn]]
      on.forEach(([at, type, fn]) => at?.addEventListener(type, fn))
      return () => on.forEach(([at, type, fn]) => at?.removeEventListener(type, fn))
    },
  }
}
