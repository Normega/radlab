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

// R12 as F1 rules it. A day keeps the zone it was opened in, by the first round or dizzy press in it.
// A new one opens only when the date has moved on there and here, and four hours after the
// last planned round closed or dizzy was pressed. So neither a change of zone nor playing on
// through 04:00 opens one early.
// held: where another left off, { day, zone, since, guard }.
export function createDays(held = { day: null, zone: null, since: null, guard: null }) {
  let { day: last, zone, since, guard } = held
  const dayAt = (at, tz) => {
    const here = dateOf(at, tz)
    if (last === null) return here
    const moved = here > last && (tz === zone || dateOf(at, zone) > last)
    return moved && (guard === null || at - guard >= LIMITS.DAY_GAP_S * 1000) ? here : last
  }
  const begun = (at, tz) => {
    const day = dayAt(at, tz)
    if (day !== last) { last = day; zone = tz; since = at }
    return day
  }
  // planned: anything of a planned round, or a dizzy press. It opens its day too, or the hours
  // it holds the day for would be held for the day before.
  return {
    dayAt, begun,
    planned(at, tz) { const day = begun(at, tz); guard = Math.max(guard ?? at, at); return day },
    get held() { return { day: last, zone, since, guard } },
  }
}

// When the day after `day` opens for someone in this zone: { at, hour }. hour is local, on
// the clock's 24, and rounded up, so that nobody is told an hour too soon.
export function nextDayAt({ day, zone, guard, now, tz }) {
  let at = Math.max(Math.ceil(now / QUARTER) * QUARTER, now)
  for (let n = 0; n < 400 && !(dateOf(at, tz) > day && dateOf(at, zone ?? tz) > day); n++) at += QUARTER
  if (guard !== null) at = Math.max(at, guard + LIMITS.DAY_GAP_S * 1000)
  return { at, hour: hourOf(at + 3600000 - 1, tz) }
}

export const partOfDay = (hour) => (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening')
