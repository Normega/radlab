// What this device remembers about today: planned breathing so far, planned rounds
// begun, and a dizzy press. Clearing the results does not clear it.

import { RULES } from '../core/index.js'

const KEY = 'windward-lab-day'
const DIZZY_KEY = 'breath-controls-dizzy'              // shared with the earlier test page: one closed day for both
export const ROUNDS_A_DAY = 6                          // R44

const two = (n) => String(n).padStart(2, '0')
const dateOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
export const gameDay = (now) => dateOf(new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() - RULES.DAY_TURNS_AT))

const read = (store, key) => { try { return store.getItem(key) } catch { return null } }
const write = (store, key, value) => { try { store.setItem(key, value) } catch { /* it holds until the page is closed */ } }

// A clock set back does not start a new day.
export function openDay(now = () => new Date(), store = globalThis.localStorage) {
  const today = gameDay(now())
  let day = { day: today, patternedMs: 0, rounds: 0, restUntil: 0 }
  try {
    const kept = JSON.parse(read(store, KEY))
    if (kept?.day >= today) day = { ...day, ...kept }
  } catch { /* unreadable: start afresh */ }
  let dizzy = (read(store, DIZZY_KEY) ?? '') >= today
  return {
    get dizzy() { return dizzy },
    get patternedMs() { return day.patternedMs },
    get rounds() { return day.rounds },
    get date() { return today },
    // The 20 s of normal breathing after a planned round, kept over a reload.
    restLeft: (ms) => Math.min(RULES.BREAK_S * 1000, Math.max(0, day.restUntil - ms)),
    save(change) { day = { ...day, ...change }; write(store, KEY, JSON.stringify(day)) },
    markDizzy() { dizzy = true; write(store, DIZZY_KEY, today) },
  }
}
