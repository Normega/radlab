// Asking about what was heard (RULES_LISTEN.md, section 5). A story round asks one
// question; a round of unrelated scenes asks one for each. What an answer does to a kite
// or a round is the engine's: round.answer(slot, isRight(choice), t, { choice }).

import { FRAMES } from './passages.js'
import { dice, episodeOf } from './choose.js'

export const NOT_CAUGHT = 'notCaught'
const RIGHT = 0                                  // the first answer in the data
const LETTERS = ['a', 'b', 'c']

const isStory = (passages) => passages[0].kind === 'piece'
const storyId = (p, letter) => `${p.serial}.${p.episode}.${letter}`
export const isRight = (choice) => choice === RIGHT

const card = (slot, id, { ask, answers }, roll) => ({
  slot, id, ask, said: answers[RIGHT], answers: roll.shuffle(answers.map((text, choice) => ({ choice, text }))),
})

// -> [{ slot, id, ask, said, answers: [{ choice, text }] }]   slot counts from 0, or is
// 'round' for a story; `said` is what the voice said.
//   heard   for each slot, whether its passage was given to the end
//   asked   ids of questions this player has had before
export function questionsFor(passages, { seed = 0, asked = [], heard = passages.map(() => true) } = {}) {
  const roll = dice(seed)
  if (!isStory(passages)) {
    return passages.flatMap((p, slot) => (heard[slot] ? [card(slot, p.id, FRAMES.find((f) => f.id === p.id), roll)] : []))
  }
  const { asks } = episodeOf(passages[0])
  const from = Math.floor(roll() * LETTERS.length)
  const order = LETTERS.map((_, i) => LETTERS[(from + i) % LETTERS.length])
  // A piece lost to a stop was shown in words (L25), so it can be asked about if nothing
  // else can. A piece never reached cannot.
  const used = heard.lastIndexOf(true) + 1
  const can = [(on) => heard[on - 1], (on) => on <= used]
    .map((ok) => order.filter((l) => asks[l].on.every(ok))).find((list) => list.length) ?? []
  const letter = can.find((l) => !asked.includes(storyId(passages[0], l))) ?? can[0]
  return letter ? [card('round', storyId(passages[0], letter), asks[letter], roll)] : []
}
