// Percentile ranks from real earlier participants (Norm and Sandy, 2026-12-17).
//
// By default the Aptitude Suite and ColourMax turn a score into a "percentile"
// with a fixed curve that no one else's scores feed into (logisticPercentile).
// A study that names a set of norms in `studies.score_norms` shows real ranks
// instead: the share of an earlier sample who scored lower. Studies that name
// none are unchanged.
//
// `sandy_study3_2026`: each Sandy Study 3 participant's first completed session.
//   Aptitude Suite  n = 303, from 2026-08-11 on (Word Probe's scoring changed that
//                   day), without sessions where nothing was scored. Category
//                   answers were rescored with the word lists of 2026-12-09.
//                   Unscramble's lists changed that day too and can't be rescored;
//                   Word Probe had no letter board in Study 3.
//   ColourMax       n = 326, every session with any colouring. Same task.
//
// What is stored is each measure's 99 sample quantiles, not anyone's scores, and
// they are frozen: a change gets a new key, because the key is saved with every
// session (aptitude_sessions.score_norms). Built by scripts/analysis/score_norms.mjs.
//
// `overall` is the rank of the average, not the average of the ranks. The average
// of several ranks bunches around 50, so someone averaging 60 across the Aptitude
// Suite had really done better than 78% of Study 3.

export const SCORE_NORMS = Object.freeze({
  sandy_study3_2026: {
    aptitude_suite: {
      n: 303,
      unscramble: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 8, 8, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9, 10, 10, 10, 10, 10, 11, 11, 11, 11, 11, 11, 12, 12, 12, 12, 12, 13, 13, 14, 14, 15, 16, 16, 17, 18, 18, 19, 21],
      category: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 11, 12, 12, 12, 13, 13, 14, 14, 14, 14, 15, 15, 16, 16, 16, 17, 17, 17, 17, 18, 18, 18, 19, 19, 20, 20, 20, 20, 20, 21, 21, 22, 22, 23, 24, 25, 25, 25, 26, 26, 26, 27, 27, 28, 30, 31, 32],
      wordprobe: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 7, 7, 7, 8, 8, 8, 9, 9, 9, 9, 9, 10, 10, 10, 10, 11, 11, 11, 12, 12, 12, 13, 13, 14, 14, 15, 15, 15, 16, 18, 18, 18, 19, 20, 21, 22, 23, 24, 26, 28, 28, 31],
      overall: [5.67, 7.67, 11, 13.67, 16.33, 17.33, 19.67, 22, 23.33, 23.67, 23.67, 24, 25.33, 25.33, 26.33, 27.33, 29, 29.33, 30, 30.67, 30.67, 31.67, 32, 32.33, 33, 33, 33.33, 35, 35.33, 35.67, 37, 37.33, 37.67, 38.33, 38.33, 38.67, 39.33, 39.67, 40.33, 41, 41.33, 41.67, 42, 42.33, 43, 43.33, 43.67, 43.67, 44.33, 45, 45.33, 46, 46.33, 47, 47.33, 47.67, 48.33, 48.67, 49.67, 50, 50.67, 51.67, 52, 52.33, 52.67, 53.33, 54.33, 55, 55.33, 55.67, 56.67, 56.67, 57, 57.33, 58, 58.33, 59, 60, 61.67, 62.33, 62.67, 63, 63.67, 64.33, 64.67, 65.33, 66.67, 67.33, 68.67, 70, 72, 73, 73.33, 76, 77.33, 78, 79.67, 83, 86.33],
    },
    color_max: {
      n: 326,
      coverage: [3, 7.5, 10.3, 12.8, 14.1, 14.5, 15.9, 16.1, 16.6, 17, 17.3, 17.8, 18.1, 18.2, 18.6, 19.4, 20.1, 21, 21.6, 23.3, 24.8, 25.3, 26.7, 27.7, 28.7, 30.1, 30.7, 30.9, 32, 32.1, 33.4, 33.9, 35.7, 35.9, 37.2, 37.6, 37.8, 38.3, 39, 39.3, 39.9, 40.5, 41.4, 42.2, 42.3, 42.6, 43.5, 44.2, 44.8, 45.3, 46.2, 48.1, 48.3, 49.1, 49.3, 50.1, 50.5, 51.2, 51.5, 51.8, 52.4, 53.4, 54, 55.2, 55.3, 56.5, 57.2, 57.7, 58.7, 59.7, 60.4, 62.8, 63.8, 64.8, 65.1, 66, 66.5, 67.2, 67.6, 68.3, 69.9, 70.8, 71.1, 71.5, 72, 73.8, 74.5, 76.2, 78.1, 78.8, 79.2, 80, 81, 81.8, 82.2, 83, 83.4, 84.6, 86.7],
      precision: [18.7, 22, 34.3, 37.1, 39.2, 43.8, 46, 51.4, 53.6, 55.2, 56.8, 58.8, 60.9, 63.4, 64.4, 66, 66.9, 68.3, 69, 70.8, 71.8, 72.1, 72.4, 73.2, 73.3, 73.8, 74.5, 75.2, 75.7, 76.5, 77.7, 78, 78.7, 79.1, 79.4, 79.6, 80.3, 80.4, 80.7, 81.1, 81.8, 82, 82.4, 82.6, 82.8, 83, 83.2, 83.4, 83.7, 84, 84.1, 84.6, 84.8, 84.9, 85.3, 85.9, 86.4, 86.9, 87.3, 87.6, 87.9, 88.3, 88.4, 88.6, 88.7, 89.2, 89.4, 89.5, 89.7, 89.9, 90.1, 90.7, 90.9, 91.2, 91.4, 91.5, 91.8, 92, 92.1, 92.3, 92.6, 92.7, 92.7, 92.9, 93.2, 93.3, 93.6, 93.6, 94, 94.1, 94.5, 94.8, 95, 95.2, 95.5, 95.8, 96.4, 97, 97.5],
      overall: [0.5, 2.5, 3.5, 5.5, 7.5, 9, 10.5, 11.5, 14, 15.5, 16, 17.5, 19, 20, 22, 23.5, 25.5, 25.5, 27, 28, 29, 29, 29.5, 30, 31.5, 32.5, 33, 34.5, 35, 36.5, 37.5, 39, 39.5, 40.5, 40.5, 41, 41.5, 42, 43.5, 44, 44.5, 45, 46, 46.5, 47, 47.5, 48, 48.5, 49, 50, 50.5, 51.5, 52.5, 53.5, 53.5, 53.5, 54, 55, 56, 56.5, 57, 58.5, 58.5, 58.5, 59, 60, 60.5, 61.5, 63, 63.5, 64.5, 65, 65.5, 66, 66.5, 68, 69, 69.5, 70.5, 71.5, 72, 73.5, 75, 76, 77.5, 78, 78, 79, 80.5, 81, 82, 83.5, 84.5, 86, 87, 87.5, 91, 93, 94],
    },
  },
})

/** The share (0-99) of the earlier sample that scored below `score`. */
export function rankIn(cuts, score) {
  let n = 0
  for (const c of cuts) if (score > c) n++
  return n
}

/** A study's norms for one game, or null: no norms set, or a key this code does not have. */
export function normsFor(key, game) {
  if (!key) return null
  const set = Object.prototype.hasOwnProperty.call(SCORE_NORMS, key) ? SCORE_NORMS[key] : null
  if (!set) {
    console.warn(`score norms: the study names ${JSON.stringify(key)}, which this code does not have; the default curve is used`)
    return null
  }
  return set[game] ? { key, ...set[game] } : null
}

const mean2 = xs => Math.round(100 * xs.reduce((a, b) => a + b, 0) / xs.length) / 100

/** Ranks on each measure, their average, and the rank of that average. */
export function ranks(norms, scores) {
  const each = Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, rankIn(norms[k], v)]))
  const average = mean2(Object.values(each))
  return { each, average, overall: rankIn(norms.overall, average) }
}
