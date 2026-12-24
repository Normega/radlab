// How well each control measures a breath whose length is known, with made-up people.
//   node src/games/Windward/controls/bench.mjs [people]
// It says what each control does with a breath, not what people will do (people.js).

import process from 'node:process'
import { PARTS } from '../core/index.js'
import { compare, flyPerson } from './people.js'

export function bench(id, people, options) {
  const all = Array.from({ length: people }, (_, n) => compare(flyPerson(id, 1000 + n, options)))
  const each = all.flatMap((a) => a.each)
  const whole = each.filter((e) => e.is === 'whole')
  const share = (list, test) => (list.length ? list.filter(test).length / list.length : 0)
  const mid = (list) => Math.round(list.sort((a, b) => a - b)[list.length >> 1] ?? NaN)
  return {
    breaths: each.length,
    near: Object.fromEntries(PARTS.map((p) => [p, share(whole, (e) => Math.abs(e.off[p]) <= 200)])),
    bias: Object.fromEntries(PARTS.map((p) => [p, mid(whole.map((e) => e.off[p]))])),
    lost: share(each, (e) => e.is === 'lost'),
    split: share(each, (e) => e.is === 'split'),
    extra: all.reduce((sum, a) => sum + a.extra, 0) / people,
    tips: all.reduce((sum, a) => sum + a.tips, 0) / people,
  }
}

const IDS = ['begin', 'flow', 'thumb', 'touches', 'taps', 'belly']
if (process.argv[1]?.endsWith('bench.mjs')) {
  const people = Number(process.argv[2] ?? 300)
  const pc = (x) => `${Math.round(x * 100)}%`.padStart(5)
  const row = (name, r) => console.log(name.padEnd(28), ...PARTS.map((p) => `${pc(r.near[p])} (${String(r.bias[p]).padStart(4)})`), pc(r.lost), pc(r.split), r.extra.toFixed(2).padEnd(8), r.tips.toFixed(2))
  const head = (what) => console.log(`\n${what}\n${''.padEnd(28)} rest         in           pause        out          lost split  a round: kites that are no breath, tips shown`)
  console.log(`${people} made-up people each. within 200 ms of the true part, (middle error in ms). not what people will do.`)
  head('natural pauses, 100 to 400 ms')
  for (const id of IDS) row(id, bench(id, people))
  row('begin, up to 2 s early', bench('begin', people, { beginAt: [0, 2000] }))
  head('3 s for each part')
  for (const id of IDS) row(id, bench(id, people, { shape: 'square' }))
  head('natural, no slips or forgotten presses')
  for (const id of IDS) row(id, bench(id, people, { guesses: { forget: 0, lift: 0, stray: 0, stall: 0, shift: 0 } }))
  head('natural, timing twice as shaky')
  for (const id of IDS) row(id, bench(id, people, { guesses: { shake: 140 } }))
}
