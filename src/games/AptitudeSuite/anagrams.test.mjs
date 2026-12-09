// Run directly: node --test src/games/AptitudeSuite/anagrams.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { anagramPool, alsoAccepted } from './data/anagrams.js'

const key = w => w.split('').sort().join('')

test('every word is the length of its list (the on-screen label)', () => {
  for (const [len, words] of Object.entries(anagramPool)) {
    const wrong = words.filter(w => w.length !== Number(len))
    assert.deepEqual(wrong, [], `${len}-letter list holds ${wrong.join(', ')}`)
  }
})

test('no word is listed twice', () => {
  const all = Object.values(anagramPool).flat()
  const dups = all.filter((w, i) => all.indexOf(w) !== i)
  assert.deepEqual(dups, [])
})

test('words are plain lowercase letters', () => {
  for (const w of [...Object.values(anagramPool).flat(), ...alsoAccepted]) {
    assert.match(w, /^[a-z]+$/, w)
  }
})

test('every extra accepted word uses exactly the letters of a dealt word', () => {
  const keys = new Set(Object.values(anagramPool).flat().map(key))
  for (const w of alsoAccepted) assert.ok(keys.has(key(w)), `${w} matches no dealt word`)
})

test('the pilot reports: usurp is gone, theatre is accepted', () => {
  assert.ok(!Object.values(anagramPool).flat().includes('usurp'))
  assert.ok(alsoAccepted.includes('theatre'))
  assert.ok(anagramPool[7].includes('theater'))
})
