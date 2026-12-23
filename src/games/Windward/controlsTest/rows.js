// A round's end-screen card as [label, words]. Every round gets the same rows
// whichever control it was flown with; only own rounds and shapes differ.

import { INPUT_RULES, PARTS } from '../core/index.js'
import { summarize } from './results.js'
import { END, secs } from './copy.js'

// A count and how sure it is: see results.js.
const sure = (count) => (count === null ? END.unknown : count.bound ? END[count.bound](count.n) : String(count.n))

export function rowsOf(round) {
  const r = summarize(round)
  return [
    ...(r.own ? [
      [END.whole, r.own.medianWhole === null ? '–' : `${secs(r.own.medianWhole)} s`],
      [END.under4, END.outOf(r.own.underFloor, r.own.kites)],
      [END.under3, END.outOf(r.own.underOwnMin, r.own.kites)],
    ] : [
      [END.succeeded, END.outOfScored(r.succeeded, r.scored)],
      [END.shortStill, String(r.shortStillOnly)],
    ]),
    [END.finished, END.outOf(r.flown, r.kites)],
    [END.unscored, String(r.unscored)],
    [END.leftOut, String(r.leftOut)],
    ...INPUT_RULES.map((rule) => [`${END.lost}: ${END.rule[rule]}`, sure(r.pausesLost[rule])]),
    [END.split, sure(r.split)],
    [END.reversed, sure(r.reversed)],
    [END.outside, sure(r.outside)],
    [END.ignored, String(r.ignored)],
    [END.second, String(r.second)],
    [END.slides, sure(r.slides)],
    [END.cancelled, String(r.cancelled)],
  ]
}
export const mediansOf = (round) => {
  const { medians } = summarize(round)
  return PARTS.map((p) => [END.parts[p], secs(medians[p])])
}
