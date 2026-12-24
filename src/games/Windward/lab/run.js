// What was tried and answered, kept on this device, and the text that can be copied.
// Every try is kept, a second go with the same control too.

import { PARTS, RULES, inDoubt } from '../core/index.js'
import { secs } from './copy.js'

const KEY = 'windward-lab'
export const newRun = () => ({ v: 1, rules: RULES.version, tries: [], order: [], size: null })
export function loadRun(store = globalThis.localStorage) {
  try { const run = JSON.parse(store.getItem(KEY)); return run?.v === 1 ? run : newRun() } catch { return newRun() }
}
export function saveRun(run, store = globalThis.localStorage) {
  try { store.setItem(KEY, JSON.stringify(run)) } catch { /* kept until the page is closed */ }
}
export function clearRun(store = globalThis.localStorage) {
  try { store.removeItem(KEY) } catch { /* nothing was kept */ }
}

export const newTry = (id) => ({ id, rounds: [], fit: null, sure: null })
export const recordOf = (result, view) => ({
  kind: result.spec.kind, size: view.size, plan: view.plan, endedBy: result.endedBy,
  kites: result.kites.map((k) => ({ ...Object.fromEntries(PARTS.map((p) => [p, k[p]])), ended: k.ended, doubt: inDoubt(k) })),
  ...(result.aside && { putAway: result.aside.putAway }),
})

// The latest order, with controls tried since then at the end.
export function orderOf(run) {
  const tried = [...new Set(run.tries.filter((t) => t.rounds.length).map((t) => t.id))]
  return [...run.order.filter((id) => tried.includes(id)), ...tried.filter((id) => !run.order.includes(id))]
}
export function move(list, at, by) {
  const to = at + by
  if (to < 0 || to >= list.length) return list
  const next = [...list]
  ;[next[at], next[to]] = [next[to], next[at]]
  return next
}

const row = (cells) => cells.map((c) => String(c).padStart(6)).join('')
export function textOf(run, { names, day, device, ask }) {
  const answer = (labels, n) => (n === null ? 'not asked' : n === 'skip' ? ask.skip : `${n} of 6, ${labels[n - 1]}`)
  const out = [`windward, ways to press · ${day} · ${device} · ${run.rules}`]
  run.tries.filter((t) => t.rounds.length).forEach((t) => {
    out.push('', names[t.id])
    out.push(`  fit your breathing: ${answer(ask.fit.labels, t.fit)}`)
    out.push(`  sure when to press: ${answer(ask.sure.labels, t.sure)}`)
    t.rounds.forEach((r) => {
      const how = [r.kind === 'own' ? 'own kites' : `even kites, ${r.size}`]
      if (r.endedBy !== 'flown') how.push(`ended by ${r.endedBy}`)
      if (r.putAway) how.push(`put away while resting: ${r.putAway}`)
      out.push(`  ${how.join(' · ')}`, `  ${row(['', ...PARTS])}`)
      if (r.plan) out.push(`  ${row(['plan', ...PARTS.map((p) => secs(r.plan[p]))])}`)
      r.kites.forEach((k, n) => {
        const notes = [k.ended !== 'flown' && `let go (${k.ended})`, k.doubt && 'may not be one breath'].filter(Boolean)
        out.push(`  ${row([n + 1, ...PARTS.map((p) => secs(k[p]))])}${notes.length ? `  ${notes.join(', ')}` : ''}`)
      })
    })
  })
  if (run.order.length > 1) out.push('', 'order, first choice at the top', ...run.order.map((id, n) => `  ${n + 1}. ${names[id]}`))
  return out.join('\n')
}
