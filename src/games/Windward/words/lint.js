// The house rules for a line, as data, so a reviewer can run them on any text.
// Sources: kitewright_design.md section 9, breath_training_achievements.md (D8)
// sections 6a and 7, r1_creative.md C5, PLAN.md section 1.

// Length by place. chars is what fits a 360 px phone; words keeps a line to one reading.
export const LIMITS = {
  title: { chars: 44, words: 9 },
  button: { chars: 26, words: 5 },
  pad: { chars: 12, words: 2 },
  chip: { chars: 32, words: 7 },
  label: { chars: 64, words: 12 },
  cue: { chars: 56, words: 9 },          // while breathing
  caption: { chars: 76, words: 13 },     // a teacher speaking
  fact: { chars: 40, lines: 2 },         // per line
  body: { chars: 130, words: 22 },
  say: { chars: 130, words: 24 },         // a teacher's longer line on a card, with numbers
  notice: { chars: 170, words: 30 },      // the who and where lines of the first notice
  lead: { chars: 110, words: 20 },
  aria: { chars: 130, words: 26 },
  subject: { chars: 50, words: 8 },
  mail: { chars: 130, words: 22 },
  speech: { chars: 400, words: 60 },     // the cap line only
}

const any = (list) => new RegExp(`\\b(${list.join('|')})\\b`, 'i')

export const BANNED = {
  verdict: any(['good', 'great', 'well done', 'nice', 'nicely', 'almost', 'tr(y|ies|ied|ying)', 'again', 'wrong', 'miss(ed|es|ing)?',
    'fail(s|ed|ing|ure)?', 'keep going', 'better', 'best', 'scor(e|es|ed|ing)', 'perfect(ly)?', 'excellent', 'amazing', 'awesome',
    'congratulations', 'bravo', 'proud', 'impressive', 'brilliant', 'correct(ly)?', 'incorrect', 'mistake', 'error', 'sorry', 'oops',
    'unfortunately', 'so close', 'nearly']),
  streak: any(['streaks?', "don't break", 'keep it going', 'in a row', "you're on", 'come back', "haven't flown", "don't lose", 'lapsed?']),
  register: any(['journey', 'path', 'inner', 'sacred', 'wisdom', 'mindful(ness)?', 'deep(er|ly)?', 'should', 'relax', 'my friend', 'student',
    'master your', 'unlock', 'level up']),
  promise: any(['will (calm|help|settle|wake|relax|energi[sz]e)', 'calms', 'reduces?', 'lowers', 'improves?', 'boosts?', 'heals?',
    'stress', 'anxi(ety|ous)', 'focus', 'benefits?', 'proven', 'healthy', 'healthier', 'wellbeing', 'wellness', 'therapy', 'treat(s|ment)?']),
}

// Words about feeling belong to the two rating lines, the picks and the lead line, and nowhere else.
export const FEELING = any(['calm(er)?', 'energy', 'lively', 'alert', 'relaxed', 'tense', 'drowsy', 'settles?', 'wakes?', 'tired', 'sleepy'])
export const FEELING_OK = ['land.lead', 'rate.', 'pick.', 'home.calm', 'home.lively', 'chart.', 'flight.title']

export const wordsIn = (text) => text.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length

// -> a list of complaints about one rendered line; empty when it is clean
export function check(text, { place, id = '' } = {}) {
  const out = []
  if (/[A-Z]/.test(text)) out.push('capital letter')
  for (const [name, re] of Object.entries(BANNED)) {
    const hit = text.match(re)
    if (hit) out.push(`${name}: "${hit[0]}"`)
  }
  const feel = text.match(FEELING)
  if (feel && !FEELING_OK.some((ok) => id.startsWith(ok))) out.push(`feeling word outside the rating lines: "${feel[0]}"`)
  const limit = LIMITS[place]
  if (!limit) out.push(`no such place: ${place}`)
  else {
    const lines = text.split('\n')
    if (lines.length > (limit.lines ?? 1)) out.push(`${lines.length} lines`)
    for (const l of lines) {
      if (l.length > limit.chars) out.push(`${l.length} characters, limit ${limit.chars}`)
      if (limit.words && wordsIn(l) > limit.words) out.push(`${wordsIn(l)} words, limit ${limit.words}`)
    }
  }
  return out
}

// Digits and names out, so two renderings can be compared for form alone.
export const mask = (text) => text.replace(/\d+(\.\d+)?/g, '#')
