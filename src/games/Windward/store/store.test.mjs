import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createStore, deviceAdapter, newId, openStore } from './index.js'
import { canonical, pack, problemIn, unpack, unwrap, wrap } from './record.js'
import { createStamp, fact as make } from '../career/facts.js'
import { flyCareer } from '../core/breather.js'

// A browser's storage with a size limit, shared by any number of tabs. As in a
// browser, a tab is told what the others did and never what it did itself.
function browser({ limit = Infinity } = {}) {
  const map = new Map()
  const tabs = new Set()
  const used = () => [...map].reduce((n, [k, v]) => n + k.length + v.length, 0)
  const b = {
    map, limit, used, deaf: false,
    raw: (id) => map.get(`windward/guest/f/${id}`),
    tab() {
      const win = Object.assign(new EventTarget(), { document: Object.assign(new EventTarget(), { visibilityState: 'visible' }) })
      const tell = (key, newValue) => b.deaf || [...tabs].filter((t) => t !== win)
        .forEach((t) => t.dispatchEvent(Object.assign(new Event('storage'), { key, newValue })))
      tabs.add(win)
      const storage = {
        get length() { return map.size },
        key: (i) => [...map.keys()][i] ?? null,
        getItem: (k) => map.get(k) ?? null,
        setItem(k, v) {
          b.before?.(k)
          if (used() - (map.has(k) ? k.length + map.get(k).length : 0) + k.length + v.length > b.limit) {
            throw Object.assign(new Error('full'), { name: 'QuotaExceededError' })
          }
          map.set(k, v)
          tell(k, v)
        },
        removeItem(k) { if (map.delete(k)) tell(k, null) },
      }
      const store = createStore({ adapter: deviceAdapter({ storage, win, newId }), clock: () => 5000 })
      return { store, win, storage, show: () => win.document.dispatchEvent(new Event('visibilitychange')) }
    },
  }
  return b
}
let at = 1000
const fact = (more) => ({ id: newId(), at: at++, tz: 'America/Toronto', type: 'kite', ...more })
const ids = (store) => store.facts().map((f) => f.id)
const quietly = (work) => { const was = console.error; console.error = () => {}; try { return work() } finally { console.error = was } }

test('a fact is on the device when add returns, and comes back the same', () => {
  const b = browser()
  const a = fact({ kites: [{ in: 5000, flags: { fast: false } }], note: null })
  assert.deepEqual(b.tab().store.add(a), { ok: true, why: null })
  assert.deepEqual(b.tab().store.facts(), [a])
})

test('a reload in the middle of a round keeps every kite so far', () => {
  const b = browser()
  const { store } = b.tab()
  const round = [fact({ type: 'begun' }), fact(), fact(), fact()]
  round.forEach(store.add)
  // The page is gone: nothing was closed, nothing was flushed.
  assert.deepEqual(b.tab().store.facts(), round)
})

test('a whole round of the facts career/ makes is saved and read back', () => {
  const b = browser()
  const { store } = b.tab()
  const stamp = createStamp({ now: store.now, tz: () => 'America/Toronto', newId })
  const spec = { kind: 'plan', row: 'even' }
  const { kites } = flyCareer(1, { loads: 1, maxRounds: 1, choose: () => ({ spec, size: 'full', control: 'two' }) })[0]
  const round = newId()
  const all = [make.begun(stamp(), { round, step: { key: '2.even', spec, size: 'full' }, control: 'two' }),
    ...kites.map((kite, slot) => make.kite(stamp(), { round, slot, kite })), make.ended(stamp(), { round, how: 'flown', kites }), make.time(stamp(), { round, ms: 4200 }), make.clock(stamp(), { past: 1 }),
    make.rating(stamp(), { round, line: 'calm', when: 'after', value: null }), make.pick(stamp(), { which: 'calm', cell: null })]
  assert.ok(all.every((f) => store.add(f).ok))
  assert.deepEqual(b.tab().store.facts(), JSON.parse(JSON.stringify(all)))
})

test('facts cannot be changed by whoever gave them or whoever reads them', () => {
  const { store } = browser().tab()
  const mine = fact({ kites: [1, 2] })
  store.add(mine)
  mine.kites.push(3)
  assert.deepEqual(store.facts()[0].kites, [1, 2])
  assert.throws(() => store.facts()[0].kites.push(9), TypeError)
  assert.throws(() => store.facts().push(fact()), TypeError)
})

test('the same fact twice is one fact; a different one under its id is turned away', () => {
  const { store } = browser().tab()
  const a = fact({ size: 'full', kites: 6 })
  store.add(a)
  assert.deepEqual(store.add({ kites: 6, size: 'full', ...a }), { ok: true, why: null, already: true })
  assert.equal(store.status().safe, true)
  assert.equal(store.add({ ...a, kites: 5 }).why, 'conflict')
  assert.equal(store.facts()[0].kites, 6)
  assert.equal(store.status().safe, false)
})

test('a fact that would not read back the same is refused out loud', () => quietly(() => {
  const loop = fact(); loop.me = loop
  const bad = [[fact({ kites: [{ in: NaN }] }), 'kites.0.in'], [fact({ when: new Date(0) }), 'when'], [fact({ list: [undefined] }), 'list.0'],
    [fact({ note: 'a\0b' }), 'note'], [fact({ note: '\ud83d' }), 'note'],
    [{ ...fact(), id: 'no spaces' }, 'id'], [{ ...fact(), at: 1.5 }, 'at'], [{ ...fact(), tz: undefined }, 'tz'], [loop, 'me'], [null, 'fact']]
  const { store } = browser().tab()
  for (const [f, where] of bad) assert.deepEqual(store.add(f), { ok: false, why: 'bad', where })
  assert.equal(store.status().refused, bad.length)
  assert.equal(store.status().safe, false)
  assert.equal(problemIn(fact({ gone: undefined, note: '\u{1fa81} ok' })), null)
}))

test('storage that throws, or is missing: play goes on in memory, and the player can be told', () => {
  const throwing = new Proxy({}, { get() { throw new Error('denied') } })
  for (const storage of [null, throwing]) {
    const store = createStore({ adapter: deviceAdapter({ storage, win: null, newId }) })
    assert.deepEqual([store.status().safe, store.status().why], [false, 'blocked'])   // before anything is lost
    assert.deepEqual(store.add(fact()), { ok: false, why: 'blocked' })
    assert.equal(store.facts().length, 1)
    assert.equal(store.status().unsaved, 1)
    assert.equal(JSON.parse(store.exportAll()).records.length, 1)
  }
})

test('storage that takes a write and keeps nothing is noticed', () => {
  const storage = { length: 0, key: () => null, getItem: () => null, setItem() {}, removeItem() {} }
  assert.equal(createStore({ adapter: deviceAdapter({ storage, win: null, newId }) }).status().why, 'blocked')
})

test('a full device: the fact stays, the flag goes up, and it is saved once there is room', () => {
  const b = browser({ limit: 1200 })
  const { store } = b.tab()
  const all = Array.from({ length: 8 }, () => fact())
  const saved = all.map((f) => store.add(f).ok)
  assert.ok(saved[0] && !saved.at(-1))
  assert.equal(store.facts().length, 8)
  assert.deepEqual([store.status().safe, store.status().why], [false, 'full'])
  assert.equal(store.status().unsaved, saved.filter((ok) => !ok).length)
  b.limit = Infinity
  store.add(fact())                                  // the next fact takes the others with it
  assert.equal(store.status().safe, true)
  assert.equal(b.tab().store.facts().length, 9)
})

test('two tabs at once: neither writes over the other, and each hears of the rest', () => {
  const b = browser()
  const [one, two] = [b.tab(), b.tab()]
  let heard = 0
  two.store.subscribe(() => { heard++ })
  for (let i = 0; i < 20; i++) { one.store.add(fact()); two.store.add(fact()) }
  assert.equal(one.store.facts().length, 40)
  assert.deepEqual(ids(one.store), ids(two.store))
  assert.ok(heard >= 40)
  assert.deepEqual(ids(b.tab().store), ids(one.store))
})

test('a tab that was frozen catches up when it is shown', () => {
  const b = browser()
  const [one, two] = [b.tab(), b.tab()]
  b.deaf = true
  one.store.add(fact())
  assert.equal(two.store.facts().length, 0)
  two.show()
  assert.equal(two.store.facts().length, 1)
})

test('two tabs add the same id: the same fact settles, a different one replaces nothing', () => {
  const b = browser()
  b.deaf = true
  const [one, two] = [b.tab(), b.tab()]
  const a = fact({ kites: 6 })
  one.store.add(a)
  assert.equal(two.store.add(a).ok, true)
  const c = fact({ kites: 1 })
  one.store.add(c)
  assert.equal(two.store.add({ ...c, kites: 2 }).why, 'conflict')
  assert.equal(b.tab().store.facts().at(-1).kites, 1)
  assert.equal(two.store.status().safe, false)
})

test('a damaged record harms only itself, is kept, and a backup repairs it', () => {
  const b = browser()
  const { store } = b.tab()
  const all = [fact(), fact({ kites: 6 }), fact()]
  all.forEach(store.add)
  const backup = store.exportAll()
  const key = `windward/guest/f/${all[1].id}`
  for (const spoil of [(s) => s.slice(0, 40), (s) => s.replace('"kites":6', '"kites":5'), () => 'null', () => '']) {
    b.map.set(key, spoil(store.exportAll() && wrap(all[1], 'd', 2)))
    const next = b.tab().store
    assert.equal(next.facts().length, 2)
    assert.equal(next.status().damaged, 1)
    assert.equal(JSON.parse(next.exportAll()).unread[0], b.raw(all[1].id))
    const report = next.importAll(backup)
    assert.deepEqual([report.added, report.already], [1, 2])
    assert.deepEqual(next.facts(), all)
    assert.equal(next.status().damaged, 0)
  }
  assert.equal([...b.map.keys()].filter((k) => k.includes('/aside/')).length, 4)       // nothing was thrown away
})

test('an older record is read through the upgrades and left as it was written', () => {
  const old = wrap(fact({ breath: 'in' }), 'dev', 1)
  const upgrades = { 1: (r) => ({ ...r, f: { ...r.f, pad: r.f.breath } }), 2: (r) => ({ ...r, f: { ...r.f, two: true } }) }
  const read = unwrap(old, { version: 3, upgrades })
  assert.deepEqual([read.fact.pad, read.fact.two, read.raw], ['in', true, old])
  assert.equal(unwrap(old, { version: 2, upgrades: { 1: () => { throw new Error() } } }).why, 'damaged')
})

test('a record from a newer version is left alone, counted and exported', () => {
  const b = browser()
  const [one, two] = [b.tab(), b.tab()]
  const raw = JSON.stringify({ v: 2, something: 'else' })
  one.storage.setItem('windward/guest/f/later', raw)
  assert.equal(two.store.status().newer, 1)
  assert.equal(two.store.add({ ...fact(), id: 'later' }).why, 'conflict')
  assert.equal(b.raw('later'), raw)
  assert.deepEqual(JSON.parse(two.store.exportAll()).unread, [raw])
})

test('export and import carry everything to another device, and twice is the same as once', () => {
  const [one, two] = [browser().tab().store, browser().tab().store]
  const shared = fact()
  for (const s of [one, two]) { s.add(shared); s.add(fact()) }
  assert.deepEqual(one.importAll(two.exportAll()), { ok: true, why: null, added: 1, already: 1, conflict: 0, damaged: 0, newer: 0 })
  assert.equal(one.importAll(two.exportAll()).added, 0)
  two.importAll(one.exportAll())
  assert.deepEqual(one.facts(), two.facts())
})

test('a text that is not kites is turned away with a reason', () => {
  const { store } = browser().tab()
  const why = (t) => store.importAll(t).why
  assert.deepEqual([why('hello'), why('null'), why('{"app":"other"}'), why('{"app":"windward","kind":"kites","v":9,"records":[]}')],
    ['unreadable', 'notKites', 'notKites', 'newer'])
  store.add(fact())
  const spoilt = store.exportAll().replace('"type":"kite"', '"type":"kits"')
  assert.equal(store.importAll(spoilt).damaged, 1)
})

test('facts of the same moment keep the order they were made in', () => {
  const b = browser()
  const { store } = b.tab()
  const same = Array.from({ length: 12 }, (_, i) => ({ ...fact({ i }), at: 7 }))
  same.forEach(store.add)
  assert.deepEqual(b.tab().store.facts().map((f) => f.i), same.map((f) => f.i))
})

// ── room ──
const kiteBody = (i) => ({ round: newId(), slot: i % 6, kite: { begin: 1000 * i, ms: 9000 + i, in: 4000 + i, out: 5000 - i, ended: 'flown', scored: true, size: 'full', flags: {}, success: i % 3 > 0 } })
const many = (n, more) => Array.from({ length: n }, (_, i) => fact({ ...kiteBody(i), ...more }))
const keysOf = (b, part) => [...b.map.keys()].filter((k) => k.startsWith(`windward/guest/${part}/`))
const fill = (b, spare = 0) => { b.limit = b.used() + spare }
// Until something other than a kite or a limit cannot be saved.
const crowd = (store) => { let n = 0; while (store.add(fact({ type: 'rating', value: Math.random() })).ok) n++; return n }

test('a block holds every record exactly, and says so if it does not', () => {
  const raws = many(100, { note: 'caf\u00e9 \u{1fa81} "quoted"\n' }).map((f, i) => wrap(f, 'dev', i + 1))
  const block = pack(raws)
  assert.deepEqual(unpack(block), raws)
  assert.ok(block.length < raws.join('').length / 3)
  for (const bad of [block.slice(0, -40), block.replace(/.(.{50})$/, '#$1'), block.replace('1.100.', '1.99.'), '', 'x']) assert.equal(unpack(bad), null)
})

test('older facts are packed when the game opens, and nothing about them changes', () => {
  const b = browser()
  const one = b.tab()
  const all = many(350)
  all.forEach(one.store.add)
  const before = b.used()
  const two = b.tab()
  assert.deepEqual(two.store.facts(), all)
  assert.deepEqual([keysOf(b, 'p').length, keysOf(b, 'f').length], [3, 50])
  assert.ok(b.used() - 120000 < (before - 120000) / 2, `${before} ${b.used()}`)   // beside the room held back
  assert.deepEqual([one.store.facts().length, one.store.status().missing, one.store.status().safe], [350, 0, true])
  assert.equal(two.store.add(all[5]).already, true)
  assert.equal(two.store.add({ ...all[5], slot: 9 }).why, 'conflict')
  assert.equal(JSON.parse(two.store.exportAll()).records.length, 350)
  assert.deepEqual(b.tab().store.facts(), all)
  two.store.clear()
  assert.deepEqual([one.store.facts().length, keysOf(b, 'p').length], [0, 0])
})

test('a page that dies while packing loses nothing, and the next one finishes', () => {
  const all = many(130)
  for (let dies = 0; dies < 110; dies += 9) {
    const b = browser()
    const { store, storage } = b.tab()
    all.forEach(store.add)
    let left = dies
    const dying = { ...storage, key: storage.key, getItem: storage.getItem,
      setItem(k, v) { if (left-- <= 0) throw new Error('dead'); storage.setItem(k, v) },
      removeItem(k) { if (left-- <= 0) throw new Error('dead'); storage.removeItem(k) } }
    Object.defineProperty(dying, 'length', { get: () => storage.length })
    createStore({ adapter: deviceAdapter({ storage: dying, win: null, newId }) })
    const next = b.tab().store
    assert.deepEqual(next.facts(), all, `died after ${dies}`)
    assert.equal(keysOf(b, 'p').length * 100 + keysOf(b, 'f').length, 130)
  }
})

test('a damaged block is kept, counted and exported, and a backup brings its facts back', () => {
  const b = browser()
  const all = many(250)
  all.forEach(b.tab().store.add)
  const backup = b.tab().store.exportAll()
  const key = keysOf(b, 'p')[0]
  const spoilt = `${b.map.get(key).slice(0, 500)}AAAA${b.map.get(key).slice(504)}`
  b.map.set(key, spoilt)
  const { store } = b.tab()
  assert.deepEqual([store.facts().length, store.status().damaged], [150, 100])
  assert.deepEqual(store.unread().map((u) => [u.why, u.count, u.fact]), [['damaged', 100, null]])
  assert.equal(JSON.parse(store.exportAll()).unread[0], spoilt)
  assert.equal(store.importAll(backup).added, 100)
  assert.deepEqual(b.tab().store.facts(), all)
  assert.equal(b.map.get(key), spoilt)
})

test('a block from a newer version is left alone', () => {
  const b = browser()
  b.map.set('windward/guest/p/x', '2.40.00000000.zzz')
  const { store } = b.tab()
  assert.deepEqual([store.status().newer, store.unread()[0].why], [40, 'newer'])
  assert.equal(b.map.get('windward/guest/p/x'), '2.40.00000000.zzz')
})

test('a record nobody can read keeps the date it was first met, and is given with what can be made out', () => {
  const b = browser()
  const { storage } = b.tab()
  const newer = JSON.stringify({ v: 2, f: fact({ type: 'dizzy' }) })
  b.map.set('windward/guest/f/later', newer)
  b.map.set('windward/guest/f/torn', '{"v":1,"f"')
  const open = (time) => createStore({ adapter: deviceAdapter({ storage, win: null, newId }), clock: () => time })
  const first = open(1000).unread()
  assert.deepEqual(first.map((u) => [u.id, u.why, u.count, u.fact?.type, u.seenAt]).sort(), [['later', 'newer', 1, 'dizzy', 1000], ['torn', 'damaged', 1, undefined, 1000]])
  assert.deepEqual(open(9000).unread(), first)
  b.map.delete('windward/guest/f/torn')
  assert.deepEqual(open(9000).unread().map((u) => u.id), ['later'])
})

test('a full device packs what it has before it gives up', () => {
  const b = browser()
  const { store } = b.tab()
  many(90).forEach(store.add)
  fill(b)
  assert.equal(store.add(fact({ type: 'rating', value: 4 })).ok, true)
  assert.equal(b.tab().store.facts().length, 91)
})

test('a dizzy press on a full device is there after a reload, and so are the round and its kites', () => {
  const b = browser()
  const { store } = b.tab()
  many(10).forEach(store.add)
  fill(b, 20)
  const vital = [fact({ type: 'begun', round: 'r' }), fact({ type: 'time', round: 'r', ms: 4000 }), fact({ type: 'size', size: 'small', from: 'smaller' }), fact({ type: 'clock', past: 1 }), fact(kiteBody(1)), fact({ type: 'dizzy', round: 'r' }), fact({ type: 'ended', round: 'r', how: 'dizzy' })]
  for (const f of vital) assert.equal(store.add(f).ok, true, f.type)
  assert.deepEqual([store.status().why, store.status().safe, store.status().unguarded], ['low', false, false])     // told at once
  const more = crowd(store)
  assert.ok(more > 20, `${more}`)                                          // told well before anything is lost
  assert.equal(store.status().why, 'full')
  const last = [fact({ type: 'begun', round: 's' }), fact({ type: 'dizzy', round: 's' })]
  for (const f of last) assert.equal(store.add(f).ok, true)
  const next = b.tab().store
  assert.deepEqual(next.facts().filter((f) => f.type !== 'rating').slice(-vital.length - 2), [...vital, ...last])
  assert.equal(next.status().lost, store.status().unsaved)                 // and told again
  assert.equal(next.status().safe, false)
})

test('the room runs out for kites before it does for dizzy presses, and then it says so', () => {
  const b = browser()
  const { store } = b.tab()
  fill(b)
  let kites = 0
  while (store.add(fact({ ...kiteBody(kites), pad: 'x'.repeat(4000 - Math.floor(Math.random() * 9)) })).ok) kites++
  assert.ok(kites > 5)
  assert.equal(store.status().why, 'full')
  assert.equal(store.add(fact({ type: 'dizzy' })).ok, true)
  assert.equal(store.status().unguarded, false)
  let presses = 1
  while (store.add(fact({ type: 'begun', round: newId() })).ok) presses++
  assert.ok(presses > 100, `${presses}`)
  assert.equal(store.status().unguarded, true)
  assert.equal(b.tab().store.facts().filter((f) => f.type === 'dizzy').length, 1)
})

test('ratings, however many, never use up what is held back for the limits', () => {
  const b = browser()
  b.limit = 400000
  let kept = 0
  for (let day = 0; day < 12; day++) {
    const { store } = b.tab()
    kept += crowd(store)
    assert.ok(b.map.get('windward/reserve').length > 90000, `day ${day}: ${b.map.get('windward/reserve').length}`)
    assert.equal(store.status().unguarded, false)
    store.close()
  }
  assert.ok(kept > 500)
  assert.equal(b.tab().store.add(fact({ type: 'dizzy' })).ok, true)
})

test('the player is told of lost kites until they have read it', () => {
  const b = browser()
  const first = b.tab().store
  fill(b)
  crowd(first); first.add(fact({ type: 'rating' }))
  assert.equal(first.status().why, 'full')
  assert.deepEqual([b.tab().store.status().lost, b.tab().store.status().lost], [2, 2])
  b.limit = Infinity
  const later = b.tab().store
  assert.equal(later.status().why, 'lost')
  assert.equal(later.retry(), true)
  assert.equal(b.tab().store.status().safe, true)
})

test('nothing is said to be lost once there was room for it after all', () => {
  const b = browser()
  const { store } = b.tab()
  fill(b)
  const saved = crowd(store)
  assert.equal(b.tab().store.status().lost, 1)
  b.limit = Infinity
  assert.equal(store.retry(), true)
  assert.deepEqual([b.tab().store.status().lost, b.tab().store.facts().length], [0, saved + 1])
})

test('the kite in the air: one note, written over, kept on a full device, not a fact', () => {
  const b = browser()
  const { store } = b.tab()
  store.add(fact())
  assert.equal(store.air(), null)
  fill(b)
  for (let slot = 0; slot < 3; slot++) assert.equal(store.setAir({ round: 'r', slot, size: 'small', begin: 5000 }), true)
  const next = b.tab().store
  assert.deepEqual(next.air(), { round: 'r', slot: 2, size: 'small', begin: 5000 })
  assert.equal(next.facts().length, 1)
  next.setAir(null)
  assert.equal(b.tab().store.air(), null)
})

test('clear empties every tab and brings nothing back', () => {
  const b = browser()
  const [one, two] = [b.tab(), b.tab()]
  one.store.add(fact()); two.store.add(fact())
  one.store.clear()
  assert.deepEqual([one.store.facts().length, two.store.facts().length], [0, 0])
  two.store.add(fact())
  assert.equal(b.tab().store.facts().length, 1)
})

test('after clear, nothing kept under windward/ is from before, and the next player is not tied to the last', () => {
  const b = browser()
  b.map.set('windward/device', 'from-an-older-layout')
  const [one, two] = [b.tab(), b.tab()]
  assert.deepEqual([...b.map.keys()].sort(), ['windward/guest/gen', 'windward/reserve'])      // no id until there is a fact
  many(130).forEach(one.store.add)
  const damaged = one.store.facts()[3].id
  one.store.setAir({ round: 'the-round', slot: 2 })
  const three = b.tab()                                                                       // packs
  b.map.set(`windward/guest/f/${damaged}`, 'the-damaged-one')
  b.map.set('windward/guest/aside/x/y', 'the-one-put-aside')
  b.map.set('windward/guest/note/lost/other-tab', '3')
  one.show()
  assert.ok(one.store.unread().length)
  const player = () => new Set([...b.map].filter(([k]) => k.includes('/f/')).map(([, v]) => /"d":"([^"]+)"/.exec(v)?.[1]).filter(Boolean))
  const [last] = player()
  assert.ok(last)
  // Every id and word there was, in keys and in values, blocks opened.
  const words = new Set(['from-an-older-layout', 'the-round', 'the-damaged-one', 'the-one-put-aside', 'other-tab', 'America/Toronto', last])
  one.store.facts().forEach((f) => { words.add(f.id); words.add(f.round) })
  assert.ok(words.size > 250)

  assert.equal(two.store.clear(), true)
  const clean = () => {
    const text = [...b.map].flat().join('\n')
    for (const w of words) assert.ok(!text.includes(w), w)
  }
  clean()
  assert.deepEqual([...b.map.keys()].sort(), ['windward/guest/gen', 'windward/reserve'])
  assert.match(b.map.get('windward/reserve'), /^x+$/)
  assert.deepEqual([one, two, three].map((t) => t.store.facts().length), [0, 0, 0])
  one.store.add({ ...fact(), tz: 'UTC' }); two.store.add({ ...fact(), tz: 'UTC' })
  clean()
  assert.equal(player().size, 1)                                                              // the tabs agree on the new one
  assert.ok(!player().has(last))
  const again = b.tab().store
  again.add({ ...fact(), tz: 'UTC' })
  assert.equal(player().size, 1)                                                              // and it lasts
})

test('a page that dies while clearing has cleared everything or nothing', () => {
  const all = many(140)
  let kept = 0
  let gone = 0
  for (let dies = 0; dies < 60; dies++) {
    const b = browser()
    all.forEach(b.tab().store.add)
    const { storage } = b.tab()
    let left = Infinity
    const dying = { key: storage.key, getItem: storage.getItem,
      setItem(k, v) { if (left-- <= 0) throw new Error('dead'); storage.setItem(k, v) },
      removeItem(k) { if (left-- <= 0) throw new Error('dead'); storage.removeItem(k) } }
    Object.defineProperty(dying, 'length', { get: () => storage.length })
    const store = createStore({ adapter: deviceAdapter({ storage: dying, win: null, newId }) })
    left = dies
    store.clear()
    const n = b.tab().store.facts().length
    assert.ok(n === 140 || n === 0, `${n} left after dying at ${dies}`)
    if (n) kept++; else gone++
  }
  assert.ok(kept && gone > 30)
})

test('clearing in one tab while another is packing: nothing comes back', () => {
  for (let when = 0; when < 8; when++) {
    const b = browser()
    const { store, storage } = b.tab()
    many(250).forEach(store.add)
    let n = 0
    b.before = () => { if (n++ === when) { b.before = null; store.clear() } }
    const other = createStore({ adapter: deviceAdapter({ storage, win: null, newId }) })
    b.before = null
    store.clear()                                                          // if it never came to that
    assert.equal(b.tab().store.facts().length, 0, `${when}`)
    other.close()
  }
})

test('two tabs that cannot save: each speaks for itself, and only until it can', () => {
  const b = browser()
  const [one, two] = [b.tab().store, b.tab().store]
  fill(b)
  crowd(one); one.add(fact({ type: 'rating' }))
  two.add(fact({ type: 'rating' }))
  assert.deepEqual([one.status().unsaved, two.status().unsaved, two.status().lost], [2, 1, 2])
  assert.equal(b.tab().store.status().lost, 3)
  b.limit = Infinity
  two.retry()                                                              // read there, and there is room again
  assert.deepEqual([two.status().safe, one.status().safe, b.tab().store.status().lost], [true, true, 0])
  fill(b)
  crowd(one)
  assert.equal(b.tab().store.status().lost, one.status().unsaved)
  one.clear()
  fill(b)
  crowd(two)
  assert.equal(b.tab().store.status().lost, 1)
})

test('kites that another tab has moved away are not taken along', () => {
  const b = browser()
  const { store, storage } = b.tab()
  store.add(fact()); store.add(fact())
  const mover = deviceAdapter({ storage, win: null, newId })
  mover.release(store.facts()[0].id, b.raw(store.facts()[0].id))
  assert.equal(store.switchTo(deviceAdapter({ storage, win: null, newId, scope: 'someone' }), { bring: true }).brought, 1)
})

test('facts the browser removed are not written back, but the player can be told', () => {
  const b = browser()
  const { store, show } = b.tab()
  store.add(fact())
  b.map.clear()
  show()
  assert.deepEqual([store.facts().length, store.status().missing, store.status().safe, b.map.size], [1, 1, false, 0])
})

test('facts and status are the same objects until something changes', () => {
  const { store } = browser().tab()
  store.add(fact())
  assert.equal(store.facts(), store.facts())
  assert.equal(store.status(), store.status())
  const before = store.facts()
  store.add(fact())
  assert.notEqual(store.facts(), before)
})

test('a listener that throws stops nothing', () => quietly(() => {
  const { store } = browser().tab()
  let heard = 0
  store.subscribe(() => { throw new Error('screen') })
  store.subscribe(() => { heard++ })
  assert.equal(store.add(fact()).ok, true)
  assert.equal(heard, 1)
}))

test('another adapter can be put underneath without the screens noticing', () => {
  const b = browser()
  const { store, storage } = b.tab()
  let heard = 0
  store.subscribe(() => { heard++ })
  store.add(fact()); store.add(fact())
  const before = store.facts()
  const account = { ...deviceAdapter({ storage, win: null, newId, scope: 'someone' }), place: 'account', now: () => 42, waiting: () => 2 }
  assert.deepEqual(store.switchTo(account, { bring: true }), { brought: 2, unsaved: 0 })
  assert.deepEqual(store.facts(), before)
  assert.deepEqual([store.status().place, store.status().waiting, store.now()], ['account', 2, 42])
  assert.equal(heard, 3)
  assert.equal(b.tab().store.facts().length, 2)                              // the guest's copies stay until cleared
  store.switchTo(deviceAdapter({ storage, win: null, newId, scope: 'empty' }))
  assert.equal(store.facts().length, 0)
})

test('one record can be let go, and only if it is still the same', () => {
  const b = browser()
  const { store, storage } = b.tab()
  const a = fact()
  store.add(a)
  const adapter = deviceAdapter({ storage, win: null, newId })
  adapter.release(a.id, 'something else')
  assert.ok(b.raw(a.id))
  adapter.release(a.id, b.raw(a.id))
  assert.equal(b.raw(a.id), undefined)
  many(120).forEach(store.add)
  const again = deviceAdapter({ storage, win: null, newId })
  again.tidy()
  const packed = again.read().slice(0, 100)
  packed.slice(1).forEach(({ id, raw }) => again.release(id, raw))
  assert.equal(keysOf(b, 'p').length, 1)                                   // a block goes when all of it may
  again.release(packed[0].id, packed[0].raw)
  assert.deepEqual([keysOf(b, 'p').length, again.read().length], [0, 20])
})

test('the page has one store', () => {
  assert.equal(openStore(), openStore())
})

test('key order does not matter to what a fact says', () => {
  assert.equal(canonical({ a: 1, b: [{ d: 2, c: undefined }] }), canonical({ b: [{ d: 2 }], a: 1 }))
})
