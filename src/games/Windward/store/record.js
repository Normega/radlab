// How one fact is written down. Pure: no clock, storage or randomness.
//
// A record is { v, d, n, s, f }: the version of this envelope, the device that wrote
// it, its place in that device's order, a checksum, and the fact itself. The fact is
// kept exactly as given; its own shape belongs to career/.

import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate'

export const VERSION = 1
// UPGRADES[1] turns a version 1 record into a version 2 one, and so on. They run each
// time a record is read. What is on the device is never rewritten.
export const UPGRADES = {}

const ID = /^[\w.:-]{1,64}$/

// The same text for the same facts, whatever order their keys are in.
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
  }
  return JSON.stringify(value)
}
export const sameFact = (a, b) => canonical(a) === canonical(b)

// FNV-1a, 32 bits. It finds damage. It is not a lock.
export function checksum(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}
const sumOf = (r) => checksum(canonical([r.v, r.d, r.n, r.f]))

// Where a fact could not be written down and read back the same, or null.
export function problemIn(fact) {
  if (!fact || typeof fact !== 'object' || Array.isArray(fact)) return 'fact'
  if (typeof fact.id !== 'string' || !ID.test(fact.id)) return 'id'
  if (!Number.isSafeInteger(fact.at)) return 'at'
  if (typeof fact.tz !== 'string') return 'tz'
  if (typeof fact.type !== 'string' || !fact.type) return 'type'
  return unwritable(fact, '')
}
// Half an emoji, or a NUL, is text here but not in every database.
const sound = (text) => !text.includes('\0') && !/[\ud800-\udfff]/u.test(text)
function unwritable(value, where, above = []) {
  if (value === null || typeof value === 'boolean') return null
  if (typeof value === 'string') return sound(value) ? null : where
  if (typeof value === 'number') return Number.isFinite(value) ? null : where
  if (typeof value !== 'object' || above.includes(value)) return where
  const plain = Array.isArray(value) || [Object.prototype, null].includes(Object.getPrototypeOf(value))
  if (!plain) return where
  for (const [key, inner] of Object.entries(value)) {
    if (inner === undefined && !Array.isArray(value)) continue
    if (!sound(key)) return where || 'key'
    const found = unwritable(inner, where ? `${where}.${key}` : key, [...above, value])
    if (found !== null) return found
  }
  return null
}

export function freeze(value) {
  if (value && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

// v: only for a fact written down by an earlier version and fetched back from an account.
export function wrap(fact, d, n, v = VERSION) {
  const r = { v, d, n, f: fact }
  return JSON.stringify({ ...r, s: sumOf(r) })
}

// { fact, d, n, raw }, or { why: 'damaged' | 'newer' }. A newer record is sound, but
// only a newer version of the game can read it.
// known: the parsed record, when a block's checksum has vouched for it.
export function unwrap(raw, { version = VERSION, upgrades = UPGRADES } = {}, known) {
  let r = known
  const block = !r && BLOCK.exec(raw)
  if (block) return { why: Number(block[1]) > BLOCK_VERSION ? 'newer' : 'damaged', count: Number(block[2]) }
  try { r ??= JSON.parse(raw) } catch { return { why: 'damaged' } }
  if (!r || typeof r !== 'object' || !Number.isInteger(r.v) || r.v < 1) return { why: 'damaged' }
  if (r.v > version) return { why: 'newer' }
  if (!known && r.s !== sumOf(r)) return { why: 'damaged' }
  try {
    while (r.v < version) r = { ...upgrades[r.v](r), v: r.v + 1 }
  } catch { return { why: 'damaged' } }
  if ((!known && problemIn(r.f)) || typeof r.d !== 'string' || !Number.isInteger(r.n)) return { why: 'damaged' }
  return { fact: freeze(r.f), d: r.d, n: r.n, raw }
}

// A block: many records in one entry, compressed, each exactly as it was written.
//   version . how many . checksum of them all . the compressed text
const BLOCK_VERSION = 1
const BLOCK = /^(\d{1,3})\.(\d{1,6})\.([0-9a-f]{8})\./
export function pack(raws) {
  const text = raws.join('\n')                           // JSON has no line breaks of its own
  const bytes = strFromU8(deflateSync(strToU8(text)), true)
  return `${BLOCK_VERSION}.${raws.length}.${checksum(text)}.${btoa(bytes)}`
}
// The records again, or null if they are not all there exactly as they were.
export function unpack(block) {
  const head = BLOCK.exec(block)
  if (!head || Number(head[1]) !== BLOCK_VERSION) return null
  try {
    const text = strFromU8(inflateSync(strToU8(atob(block.slice(head[0].length)), true)))
    const raws = text.split('\n')
    return checksum(text) === head[3] && raws.length === Number(head[2]) ? raws : null
  } catch { return null }
}

// One order on every device: by time, then as the device wrote them, then by id.
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
export const inOrder = (a, b) =>
  cmp(a.fact.at, b.fact.at) || cmp(a.d, b.d) || cmp(a.n, b.n) || cmp(a.fact.id, b.fact.id)
