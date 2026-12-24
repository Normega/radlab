import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCorrections, createNotes } from './guard.js'

// The page as a loop: it looks, may write, and looks again because it wrote.
function page(ask, { restores = [] } = {}) {
  const guard = createCorrections()
  let writes = 0
  let outside = 10
  for (let turn = 0; turn < 1000; turn++) {
    if (restores.includes(turn)) outside += 50
    if (guard.due(ask(turn), outside)) writes++
  }
  return writes
}
test('a career that always asks for the same correction gets one write', () => {
  assert.equal(page(() => ({ past: 5000 })), 1)
})
test('a career that asks for a further one each time still gets one', () => {
  assert.equal(page((turn) => ({ past: 5000 + turn })), 1)
})
test('a restore may be corrected once more, and never without end', () => {
  assert.equal(page((turn) => ({ past: turn < 500 ? 5000 : 9000 }), { restores: [500] }), 2)
  assert.equal(page((turn) => ({ past: 5000 + turn }), { restores: Array.from({ length: 900 }, (_, i) => i) }), 3)
})
test('no correction, no write', () => { assert.equal(page(() => null), 0) })
test('a note that cannot be taken away is settled once', () => {
  const notes = createNotes()
  const note = { round: 'r', slot: 2, at: 1000, kind: 'run' }
  assert.deepEqual([notes.due(note), notes.due({ ...note }), notes.due(null), notes.due({ ...note, at: 2000 })], [true, false, false, true])
})
