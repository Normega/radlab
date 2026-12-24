// What a round's card says, as word ids with their data. Pure. One card serves the list,
// the board, the flights and "fly today's kites": RoundCard.jsx draws it.

import { KINDS, RULES, SIZES, planFor, planOf, wholeOf, preselectSize } from '../../../core/index.js'
import { cellOf, mayBegin } from '../../../career/index.js'
import { whyNot, whyNotOwn, shapeOf, quickerLine } from './model.js'

const KIND_LINE = {
  rule: 'card.noBead', plan: 'card.plan', wind: 'card.plan', hidden: 'card.hidden', heart: 'card.heart', lastflight: 'row.lastFlight.card',
  through: 'relay.card4', listen: 'relay.card5',
}
const tenth = (ms) => Math.round(ms / 100) / 10

// Sizes change a plan and the slow kite's threshold, and nothing else (R24).
const sized = ({ kind, row }) => KINDS[kind].sized && KINDS[kind].patterned && (kind !== 'rule' || row === 'slow')
const spanOf = ({ kind, row }, size) => tenth(kind === 'rule' ? RULES.slowWhole[size] : wholeOf(planOf(RULES.plans[row] ? row : 'even', size)))

// -> { title, speech, chip, skill, numbers, plan, shape, lines, fold, uses, small, sizes, cut, newcomer, record, why }
//   title, chip, skill, numbers: [id, data] or null. speech, lines, small: lists of them.
//   fold     the rule in exact numbers, folded away on the card. Empty where nothing is earned
//   uses     what the round takes from the day, said before it starts: [id, data] or null
//   shape    the kite to draw, or null for a row drawn another way
//   sizes    [{ size, seconds, yours }], or none
//   record   what the row has to show: { shown, earnedDate, size, rank, count, nextRank }, or null
//   newcomer the first day's card: its fold does not say how a kite is earned
//   why      the reason it may not begin, as [id, data], or null
export function cardFor(state, step) {
  const { spec, row } = step
  const { size } = state
  const known = KINDS[spec.kind]
  const plan = spec.kind === 'own' || spec.kind === 'rule' || spec.plans ? null : planFor(spec, size)
  const mine = state.rows[step.key]
  const counted = known.patterned && known.earns && step.uses === 'six'
  const out = {
    title: [`name.row.${row}`], speech: [], chip: null, skill: null, numbers: null, plan, shape: plan ?? shapeOf(row), lines: [],
    small: [], fold: counted && spec.kind !== 'cell' ? [['card.limits'], ['card.begun']] : [],
    uses: step.uses === 'six' ? ['card.six'] : null,
    sizes: sized(spec) ? SIZES.map((s) => ({ size: s, seconds: spanOf(spec, s), yours: s === size })) : [],
    cut: preselectSize(state.first?.kites ?? []).size,
    newcomer: false, record: null, why: !known.patterned ? whyNotOwn(state) : whyNot(state, mayBegin(state, step), step.key),
  }
  if (mine?.earned) out.record = { earnedDate: mine.earnedDate, size: mine.size, count: mine.count, shown: mine.count >= 2 ? 'count' : 'stamp', rank: mine.count >= 2 ? mine.rank.id : null, nextRank: mine.count >= 2 ? mine.rank.next : null }

  if (step.type === 'lastKite') return { ...out, title: ['s1.last.title'], speech: [['s1.last.1']] }
  if (step.script === 'F2') {
    const before = state.rounds.findLast((r) => r.spec.kind === 'own')
    return { ...out, title: ['first.title'], lines: [['first.1'], ['first.2']], small: before?.kites.length ? [['away.script', { n: before.kites.length }]] : [] }
  }
  if (step.nine?.opener) {
    const left = state.nine.pass.cells.filter((c) => !c.state).length
    return { ...out, title: ['name.row.own'], record: null, lines: [step.nine.half === 'A' ? ['nine.halfA'] : ['nine.halfB', { n: left }], ['nine.own']] }
  }
  // Picked from the list, the row is shown for what it is; as the start of a press, for what it does.
  if (spec.kind === 'own') return step.skip ? { ...out, record: null, lines: [['home.own.1'], ['row.own.free']] } : { ...out, skill: ['row.own.skill'], lines: [['row.own.card'], ['row.own.free']] }
  if (step.key === 'guided') {
    return { ...out, title: ['s1.guided.title'], numbers: ['card.numbers', { plan }], lines: [['s1.guided.card'], ['card.small']] }
  }
  if (spec.kind === 'cell') {
    return {
      ...out, title: ['nine.cell', { ...cellOf(spec.cell), pace: step.said.name }], chip: ['nine.place', { n: step.nine.place }], numbers: ['nine.numbers', { plan }],
      lines: cellOf(spec.cell).pace === 'quicker' ? [quickerLine(step.said), ['nine.quicker.2']] : [['nine.card.2'], ['nine.card.3'], ['card.small']],
    }
  }
  if (spec.kind === 'flight') {
    const cell = cellOf(spec.cell)
    return {
      ...out, title: ['flight.title', { which: step.which }], skill: ['nine.cell', { ...cell, pace: step.said.name }], numbers: ['nine.numbers', { plan }], uses: step.uses === 'six' ? ['flight.uses'] : null,
      lines: [step.swap ? [step.swap === 'quickerOff' ? 'flight.swapOff' : 'flight.swap', cell] : ['flight.what'], ['card.small']],
      small: [
        ...(cell.pace === 'quicker' ? [['flight.quickerOne']] : []),         ...(step.choices?.includes(2) ? [['flight.twoNote', { seconds: Math.round((wholeOf(plan) * 12) / 1000) }]] : []),
      ],
    }
  }
  if (step.key === 'day.wind') return { ...out, title: ['wind.title'], lines: [['wind.card'], ['wind.plans', { plans: spec.plans }], ['card.small']], uses: ['wind.once'] }
  if (step.key === 'day.heartDay') return { ...out, title: ['wind.heart.title'], numbers: ['card.numbers', { plan }], lines: [['wind.heart.card', { row: spec.row }], ['card.small']], uses: ['wind.once'] }
  const last = row === 'lastFlight'
  // Y15: on the first day the even and slow kites come with what a newcomer can use, and no more.
  // What a round uses, and how a kite is earned, wait for the second day or the list.
  const first = (step.script === 'F4' || step.script === 'F5') && state.first?.day === state.day.number
  return {
    ...out, ...(first && { uses: null, newcomer: true }),
    shape: last ? null : out.shape,
    skill: [`row.${row}.skill`, { seconds: RULES.slowWhole[size] / 1000 }],
    numbers: plan ? ['card.numbers', { plan }] : null,
    fold: [...(spec.kind === 'rule' || row === 'changing' ? [[`row.${row}.card`]] : []), ...(row === 'slow' ? [['row.slow.top']] : []), ...(first ? [['card.limits']] : out.fold)],
    lines: [
      ...(spec.kind === 'rule' && (row === 'even' || row === 'slow') ? [['card.shortRest']] : []),
      ...(first ? [] : [[KIND_LINE[row === 'changing' && spec.kind === 'wind' ? 'plan' : spec.kind]]]),
      ['card.small'],                                  // on every plan and rule card (S7)
      ...(spec.kind === 'hidden' ? [['call.free']] : []),
      // it says a smaller size is on the card, so only where one is
      ...(out.sizes.length && (mine?.dry >= state.limits.TIRED_ROW_AFTER || step.tired) ? [['list.three']] : []),
    ],
  }
}
