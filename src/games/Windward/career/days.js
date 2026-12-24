// The game's day (R12): the local date, turning over at 04:00. A day is a whole number,
// days since 1970-01-01. The only thing read from outside is the time zone table that
// every browser and Node carry.

import { LIMITS } from './limits.js'

const DAY = 86400000
const QUARTER = 900000                                 // offsets change on the quarter hour
const formats = new Map()
const offsets = new Map()

function formatFor(tz) {
  if (!formats.has(tz)) {
    const make = (timeZone) => new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    })
    let f
    try { f = make(tz) } catch { f = make('UTC') }     // a zone this browser has not heard of
    formats.set(tz, f)
  }
  return formats.get(tz)
}

// Local wall-clock time, as if it were UTC.
export function localTime(at, tz) {
  const quarter = Math.floor(at / QUARTER)
  const key = `${tz}|${quarter}`
  if (!offsets.has(key)) {
    const from = quarter * QUARTER
    const p = Object.fromEntries(formatFor(tz).formatToParts(from).map((x) => [x.type, Number(x.value)]))
    if (offsets.size > 20000) offsets.clear()
    offsets.set(key, Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - from)
  }
  return at + offsets.get(key)
}
export const hourOf = (at, tz) => new Date(localTime(at, tz)).getUTCHours()
export const dateOf = (at, tz) => Math.floor((localTime(at, tz) - LIMITS.DAY_TURNS_AT * 3600000) / DAY)

// { year, month, day } of a day, and '2027-03-01'
export function calendar(day) {
  const d = new Date(day * DAY)
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}
export const isoOf = (day) => new Date(day * DAY).toISOString().slice(0, 10)
export const dayOfIso = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY

// A new day starts only when the date has moved on both here and where the last round was
// flown, so changing the zone alone never starts one.
export function createDays() {
  let last = null                                      // { day, tz } of the last round begun
  const dayAt = (at, tz) => {
    const here = dateOf(at, tz)
    return last && (here <= last.day || dateOf(at, last.tz) <= last.day) ? last.day : here
  }
  return {
    dayAt,
    begun(at, tz) { const day = dayAt(at, tz); last = { day, tz }; return day },
  }
}

export const partOfDay = (hour) => (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening')
