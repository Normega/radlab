// Run directly: node --test src/games/AptitudeSuite/fluencyMatch.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { matchCategoryWord } from './fluencyMatch.js'
import { categories } from './data/categories.js'

const animals = categories.animals.words

test('alligator is an animal (pilot report)', () => {
  assert.equal(matchCategoryWord('Alligator', animals), 'alligator')
})

test('an exact word wins over a typo of another word', () => {
  assert.equal(matchCategoryWord('rat', ['cat', 'rat']), 'rat')
})

test('plurals count as the singular', () => {
  assert.equal(matchCategoryWord('mangoes', ['mango']), 'mango')
  assert.equal(matchCategoryWord('cherries', ['cherry']), 'cherry')
  assert.equal(matchCategoryWord('shelves', ['shelf']), 'shelf')
  assert.equal(matchCategoryWord('wolves', animals), 'wolf')
})

test('one-letter typos and Canadian spellings are accepted', () => {
  assert.equal(matchCategoryWord('aligator', animals), 'alligator')
  assert.equal(matchCategoryWord('mitre saw', categories.tools.words), 'mitre saw')
  assert.equal(matchCategoryWord('jewellery armoire', categories.furniture.words), 'jewellery armoire')
  assert.equal(matchCategoryWord('snowplough', categories.vehicles.words), 'snowplough')
})

test('hyphens and extra spaces do not matter', () => {
  assert.equal(matchCategoryWord('  fire-truck ', categories.vehicles.words), 'fire truck')
})

test('no typo allowance below three letters', () => {
  assert.equal(matchCategoryWord('os', ['ox']), null)
})

test('a word from another category is refused', () => {
  assert.equal(matchCategoryWord('hammer', animals), null)
})

test('each category lists a word once', () => {
  for (const [k, c] of Object.entries(categories)) {
    const dups = c.words.filter((w, i) => c.words.indexOf(w) !== i)
    assert.deepEqual(dups, [], k)
  }
})
