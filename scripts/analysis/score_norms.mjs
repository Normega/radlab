// Builds the frozen rank tables in src/games/norms/scoreNorms.js from Sandy
// Study 3 (2026-12-17). READ ONLY; writes 99 quantiles per measure to the file
// named on the command line, never ids or anyone's scores.
//
//   node scripts/analysis/score_norms.mjs .env.local out.txt     (from the repo root; needs SUPABASE_SERVICE_KEY)
//
// The tables are frozen: do not rebuild them under the same key. Word lists that
// change later would move the category ranks.
import fs from 'fs'
import { categories } from '../../src/games/AptitudeSuite/data/categories.js'
import { matchCategoryWord } from '../../src/games/AptitudeSuite/fluencyMatch.js'
const [envFile, outFile] = process.argv.slice(2)
const env = Object.fromEntries(fs.readFileSync(envFile, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l))
  .map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')]))
async function get(q) {
  const out = []
  for (let o = 0; ; o += 1000) {
    const r = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/${q}&limit=1000&offset=${o}`, { headers: { apikey: env.SUPABASE_SERVICE_KEY } })
    if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`)
    const rows = await r.json()
    out.push(...rows)
    if (rows.length < 1000) return out
  }
}
const firstPerPerson = rows => { const seen = new Set(); return rows.filter(s => enrolled.has(s.user_id) && !seen.has(s.user_id) && seen.add(s.user_id)) }

const STUDY3 = 'f8cbf629-d477-4ada-ae47-23a59c602b13'
const enrolled = new Set((await get(`study_enrollments?select=profile_id&study_id=eq.${STUDY3}&is_test=eq.false&order=id`)).map(e => e.profile_id))

// Aptitude Suite: first completed session each, category answers rescored with today's word lists
const suite = firstPerPerson(await get(`aptitude_sessions?select=id,user_id,session_start,category_assigned,anagram_score,fluency_score,wordprobe_score&study_id=eq.${STUDY3}&game=is.null&session_end=not.is.null&is_test=eq.false&order=session_start,id`))
const typed = {}
for (const e of await get('aptitude_events?select=session_id,event_type,value&task=eq.fluency&event_type=in.(submit_valid,submit_invalid,submit_duplicate)&order=created_at,id')) (typed[e.session_id] ??= []).push(e)
for (const s of suite) {
  const k = Object.keys(categories).find(c => c === s.category_assigned || categories[c].label === s.category_assigned)
  const tries = typed[s.id] ?? []
  // rescored only where the log reproduces the stored score
  const replays = k && tries.filter(e => e.event_type === 'submit_valid').length === s.fluency_score
  s.category = replays ? new Set(tries.map(e => matchCategoryWord(e.value ?? '', categories[k].words)).filter(Boolean)).size : s.fluency_score
}
// Word Probe's scoring changed on 2026-08-11
const played = suite.filter(s => s.session_start >= '2026-08-11T20:00' && s.anagram_score + s.fluency_score + s.wordprobe_score > 0)
const colour = firstPerPerson(await get('aptitude_sessions?select=user_id,session_start,results&game=eq.color_max&session_end=not.is.null&is_test=eq.false&results=not.is.null&order=session_start,id'))
  .filter(s => s.results.avgCoverage > 0)

const cuts = a => { const b = [...a].sort((x, y) => x - y); return Array.from({ length: 99 }, (_, i) => b[Math.ceil((i + 1) * b.length / 100) - 1]) }
const rank = (c, x) => c.filter(v => x > v).length
const mean = xs => Math.round(100 * xs.reduce((a, b) => a + b, 0) / xs.length) / 100
function table(rows, measures) {
  const t = Object.fromEntries(Object.entries(measures).map(([k, f]) => [k, cuts(rows.map(f))]))
  t.overall = cuts(rows.map(r => mean(Object.entries(measures).map(([k, f]) => rank(t[k], f(r))))))
  return { n: rows.length, ...t }
}
const out = {
  aptitude_suite: table(played, { unscramble: s => s.anagram_score, category: s => s.category, wordprobe: s => s.wordprobe_score }),
  color_max: table(colour, { coverage: s => s.results.avgCoverage, precision: s => s.results.avgPrecision }),
}
fs.writeFileSync(outFile, Object.entries(out).map(([g, t]) =>
  `    ${g}: {\n${Object.entries(t).map(([k, v]) => `      ${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : v},`).join('\n')}\n    },`).join('\n') + '\n')
console.log(`aptitude_suite n = ${played.length}, color_max n = ${colour.length}; written to ${outFile}`)
