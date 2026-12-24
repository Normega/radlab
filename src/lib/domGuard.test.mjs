// Run: node src/lib/domGuard.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { installDomGuard } from './domGuard.js'

// The few DOM rules that matter here, as the browser enforces them.
function makeDom() {
  class N {
    constructor(name) { this.name = name; this.parentNode = null; this.kids = [] }
    removeChild(c) {
      if (!c || c.parentNode !== this) throw new Error("Failed to execute 'removeChild' on 'Node'")
      this.kids.splice(this.kids.indexOf(c), 1); c.parentNode = null; return c
    }
    insertBefore(n, ref) {
      if (ref && ref.parentNode !== this) throw new Error("Failed to execute 'insertBefore' on 'Node'")
      n.parentNode?.removeChild(n)
      this.kids.splice(ref ? this.kids.indexOf(ref) : this.kids.length, 0, n); n.parentNode = this; return n
    }
  }
  return N
}
const names = (p) => p.kids.map((k) => k.name).join(' ')

test('without the guard, a moved node throws (the crash it is for)', () => {
  const N = makeDom(); const p = new N('p'), t = new N('t'), font = new N('font')
  p.insertBefore(t, null); p.insertBefore(font, t); font.insertBefore(t, null)
  assert.throws(() => p.removeChild(t), /removeChild/)
})

test('a node moved into a wrapper is removed from the wrapper', () => {
  const N = makeDom(); const seen = []; const off = installDomGuard(N, (w) => seen.push(w))
  const p = new N('p'), t = new N('t'), font = new N('font')
  p.insertBefore(t, null); p.insertBefore(font, t); font.insertBefore(t, null)
  assert.equal(p.removeChild(t), t)
  assert.equal(t.parentNode, null); assert.equal(names(p), 'font')
  // A node already gone is simply gone, and only the first rescue is reported.
  assert.equal(p.removeChild(t), t)
  assert.deepEqual(seen, ['removeChild'])
  off()
  assert.throws(() => p.removeChild(t), /removeChild/)
})

test('inserting beside a moved node lands beside its wrapper; beside a lost one, at the end', () => {
  const N = makeDom(); const off = installDomGuard(N)
  const p = new N('p'), a = new N('a'), t = new N('t'), font = new N('font'), z = new N('z')
  p.insertBefore(a, null); p.insertBefore(t, null); p.insertBefore(font, t); font.insertBefore(t, null)
  p.insertBefore(z, t)
  assert.equal(names(p), 'a z font')
  p.removeChild(t)
  p.insertBefore(new N('y'), t)
  assert.equal(names(p), 'a z font y')
  off()
})

test('ordinary changes, and genuine mistakes, behave as before', () => {
  const N = makeDom(); const seen = []; const off = installDomGuard(N, (w) => seen.push(w))
  const p = new N('p'), a = new N('a'), b = new N('b')
  p.insertBefore(b, null); p.insertBefore(a, b); p.removeChild(b)
  assert.equal(names(p), 'a'); assert.deepEqual(seen, [])
  assert.throws(() => p.removeChild(null), /removeChild/)
  assert.doesNotThrow(() => installDomGuard(N)())   // a second install is a no-op
  p.removeChild(a)
  off()
})
