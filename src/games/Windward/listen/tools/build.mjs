// Makes any recording that is missing, measures every one from its own sound, and
// writes timings.js. Nothing plays aloud.
//   node src/games/Windward/listen/tools/build.mjs [--models <kokoro dir>] [--redo <id prefix>]
// Without --models it only measures. Needs ffmpeg; making recordings needs kokoro-onnx.

import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { VOICES } from '../rules.js'
import { clipIds, textOf, isOnPage, phrasesOf } from '../clips.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const listen = path.dirname(here)
const page = path.resolve(listen, '../../../../public/prototypes/windward-passages/audio')
const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1] }

const fileOf = (clip, voice) => isOnPage(clip)
  ? path.join(page, VOICES[voice].kokoro, `${clip.split('.').slice(0, 2).join('_')}.mp3`)
  : path.join(listen, 'audio', voice, `${clip}.mp3`)

const all = clipIds().flatMap((clip) => Object.keys(VOICES).map((voice) => ({ clip, voice, file: fileOf(clip, voice) })))

const redo = arg('--redo')
const jobs = all.filter((c) => !isOnPage(c.clip) && (!existsSync(c.file) || (redo && c.clip.startsWith(redo))))
if (jobs.length && arg('--models')) {
  const list = path.join(mkdtempSync(path.join(tmpdir(), 'windward-')), 'jobs.json')
  // The page's recordings were read from text with straight apostrophes.
  writeFileSync(list, JSON.stringify(jobs.map((c) => ({
    text: textOf(c.clip).replaceAll('’', "'"), voice: VOICES[c.voice].kokoro, speed: VOICES[c.voice].speed, out: c.file,
  }))))
  execFileSync('python', [path.join(here, 'render.py'), list, arg('--models')], { stdio: 'inherit' })
}

const RATE = 24000
const HOP = 240            // 10 ms
const QUIET = 10 ** (-45 / 20)

// Loudness every 10 ms -> when the speech starts and ends, and the gaps inside it.
function measure(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 26 })
  const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length))
  const loud = []
  for (let i = 0; i + HOP <= x.length; i += HOP) {
    let peak = 0
    for (let j = i; j < i + HOP; j++) peak = Math.max(peak, Math.abs(x[j]))
    loud.push(peak > QUIET)
  }
  const on = loud.indexOf(true) * 10
  const off = (loud.lastIndexOf(true) + 1) * 10
  const gaps = []
  for (let i = on / 10, from = null; i < off / 10; i++) {
    if (!loud[i]) from ??= i
    else if (from !== null) { if (i - from >= 8) gaps.push({ from: from * 10, to: i * 10 }); from = null }
  }
  return { ms: Math.round((x.length / RATE) * 1000), on, off, gaps }
}

const syllables = (s) => (s.toLowerCase().match(/[aeiouy]+/g) ?? []).length || 1

// When each phrase starts, from the first word. A phrase after a comma or full stop is
// set to the nearest gap in the sound; the rest share out the time by syllables.
function phraseStarts(text, m) {
  const phrases = phrasesOf(text)
  const weight = phrases.map((p) => syllables(p) + (/[.?!]$/.test(p) ? 1.6 : /[,:]$/.test(p) ? 0.8 : 0))
  weight[weight.length - 1] -= /[.?!]$/.test(phrases.at(-1)) ? 1.6 : 0
  const anchors = [{ i: 0, t: m.on }]
  const end = { i: phrases.length, t: m.off }
  const sum = (a, b) => weight.slice(a, b).reduce((s, w) => s + w, 0)
  for (let i = 1; i < phrases.length; i++) {
    if (!/[.,:?!]$/.test(phrases[i - 1])) continue
    const reach = /[.?!]$/.test(phrases[i - 1]) ? 1100 : 600
    const last = anchors.at(-1)
    const guess = last.t + (end.t - last.t) * sum(last.i, i) / sum(last.i, end.i)
    const near = m.gaps.filter((g) => g.to > last.t + 200 && Math.abs(g.to - guess) < reach)
      .sort((a, b) => (b.to - b.from - 0.5 * Math.abs(b.to - guess)) - (a.to - a.from - 0.5 * Math.abs(a.to - guess)))
    if (near.length) anchors.push({ i, t: near[0].to })
  }
  anchors.push(end)
  return phrases.map((_, i) => {
    const k = anchors.findLastIndex((a) => a.i <= i)
    const [a, b] = [anchors[k], anchors[k + 1]]
    return Math.round((a.t + (b.t - a.t) * sum(a.i, i) / sum(a.i, b.i) - m.on) / 10) * 10
  })
}

const lines = new Map()
for (const c of all) {
  if (!existsSync(c.file)) throw new Error(`no recording: ${c.file}`)
  const m = measure(c.file)
  const row = [m.ms, m.on, m.off - m.on, phraseStarts(textOf(c.clip), m)]
  lines.set(c.clip, `${lines.get(c.clip) ?? ''}${c.voice}: ${JSON.stringify(row)}, `)
}
writeFileSync(path.join(listen, 'timings.js'), `// Made by tools/build.mjs from the recordings themselves. Do not edit.
// voice: [length of the file, when the first word starts in it, how long the speech
// lasts, when each phrase starts after the first word]. Whole ms.

export const TIMINGS = {
${[...lines].map(([id, row]) => `  '${id}': { ${row.replace(/, $/, '')} },`).join('\n')}
}
`)
console.log(`${lines.size} passages in ${Object.keys(VOICES).length} voices measured`)
