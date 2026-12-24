import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createStore, deviceAdapter, newId, openStore } from './index.js'
import { canonical, problemIn, unwrap, wrap } from './record.js'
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
  const { kites, log } = flyCareer(1, { loads: 1, maxRounds: 1, choose: () => ({ spec, size: 'full', control: 'two' }) })[0]
  const round = newId()
  const all = [make.begun(stamp(), { round, step: { key: '2.even', spec, size: 'full' }, control: 'two' }),
    ...kites.map((kite, slot) => make.kite(stamp(), { round, slot, kite })), make.ended(stamp(), { round, how: 'flown', log }),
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
  const b = browser({ limit: 900 })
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

test('clear empties every tab and brings nothing back', () => {
  const b = browser()
  const [one, two] = [b.tab(), b.tab()]
  one.store.add(fact()); two.store.add(fact())
  one.store.clear()
  assert.deepEqual([one.store.facts().length, two.store.facts().length], [0, 0])
  two.store.add(fact())
  assert.equal(b.tab().store.facts().length, 1)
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
})

test('the page has one store', () => {
  assert.equal(openStore(), openStore())
})

test('key order does not matter to what a fact says', () => {
  assert.equal(canonical({ a: 1, b: [{ d: 2, c: undefined }] }), canonical({ b: [{ d: 2 }], a: 1 }))
})
