// Checks a sound garden song file against SPEC.md. Usage: node validate.mjs <file.json> [...]
import fs from 'fs';
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(n){ const m = /^([A-G])([#b]?)(-?\d)$/.exec(n); if (!m) return null; return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); }
const RANGE = { bass: ['C1', 'C3'], pad: ['C2', 'C5'], bow: ['C2', 'C5'], flute: ['C4', 'C6'], pluck: ['C3', 'C6'], marimba: ['C3', 'C6'], piano: ['C2', 'C6'], bell: ['C5', 'C7'] };
const HITS = new Set(['drum', 'shaker']), CHORD = new Set(['pad', 'pluck', 'piano']);
export function parsePart(str, bar, kind, errs, where){
  const bars = str.trim().split('|').map(b => b.trim().split(/\s+/).filter(Boolean)), ev = [];
  bars.forEach((b, bi) => { if (b.length !== bar) errs.push(`${where}: bar ${bi + 1} has ${b.length} tokens, wants ${bar}`);
    b.forEach((tok, si) => { const step = bi * bar + si; if (tok === '.') return;
      if (tok === 'x' || tok === 'X'){ if (!HITS.has(kind)) errs.push(`${where}: hit in a ${kind} part`); ev.push({ step, len: 1, hit: tok === 'X' ? 2 : 1, notes: [] }); return; }
      if (HITS.has(kind)){ errs.push(`${where}: note "${tok}" in a ${kind} part`); return; }
      const [ns, ls] = tok.split(':'), len = ls == null ? 1 : +ls, names = ns.split('+'), notes = names.map(midi);
      if (!(len >= 1) || len !== Math.floor(len)) errs.push(`${where}: bad length in "${tok}"`);
      if (notes.some(n => n == null)){ errs.push(`${where}: bad note "${tok}"`); return; }
      if (notes.length > 1 && !CHORD.has(kind)) errs.push(`${where}: chord in a ${kind} part`); if (notes.length > 4) errs.push(`${where}: chord of more than 4 notes`);
      const [lo, hi] = RANGE[kind].map(midi); notes.forEach((n, i) => { if (n < lo || n > hi) errs.push(`${where}: ${names[i]} is outside ${kind} range ${RANGE[kind].join(' to ')}`); });
      ev.push({ step, len, notes }); }); });
  return { bars: bars.length, ev };
}
export function check(song){
  const errs = [], warn = [];
  for (const k of ['id', 'title', 'mood', 'key', 'notes']) if (typeof song[k] !== 'string' || !song[k]) errs.push(`missing ${k}`);
  if (!['low', 'mid', 'high'].includes(song.energy)) errs.push('energy must be low, mid or high'); if (!['reflective', 'excited'].includes(song.tone)) errs.push('tone must be reflective or excited');
  if (!Array.isArray(song.bpm) || song.bpm.length !== 3 || !(song.bpm[0] < song.bpm[1] && song.bpm[1] < song.bpm[2])) errs.push('bpm must be three rising numbers');
  if (![2, 3, 4].includes(song.spb)) errs.push('spb must be 2, 3 or 4'); if (!(song.bar >= 3 && song.bar <= 16)) errs.push('bar must be 3 to 16');
  if (!Array.isArray(song.form) || song.form.length < 2 || song.form.length > 6) errs.push('form needs 2 to 6 entries');
  if (!Array.isArray(song.voices) || song.voices.length < 4 || song.voices.length > 7) errs.push('needs 4 to 7 voices');
  if (errs.length) return { errs, warn };
  const secs = [...new Set(song.form)], len = {}, parsed = {};
  song.voices.forEach(v => { if (!v.name || !(v.kind in RANGE || HITS.has(v.kind))) errs.push(`voice ${v.name}: unknown kind ${v.kind}`); if (!(v.gain >= 0.25 && v.gain <= 0.6)) errs.push(`voice ${v.name}: gain must be 0.25 to 0.6`);
    parsed[v.name] = {}; let any = false;
    for (const s of secs){ const str = v.parts && v.parts[s]; if (!str) continue; const p = parsePart(str, song.bar, v.kind, errs, `${v.name}/${s}`); parsed[v.name][s] = p; if (p.ev.length) any = true;
      if (len[s] == null) len[s] = p.bars; else if (len[s] !== p.bars) errs.push(`${v.name}/${s}: ${p.bars} bars, others have ${len[s]}`); }
    if (!any) warn.push(`voice ${v.name} never plays`); });
  if (new Set(song.voices.map(v => v.name)).size !== song.voices.length) errs.push('voice names must differ');
  for (const s of secs){ if (len[s] == null){ errs.push(`section ${s} has no parts`); continue; } if (len[s] < 2 || len[s] > 8) errs.push(`section ${s}: ${len[s]} bars, wants 2 to 8`);
    const playing = song.voices.filter(v => parsed[v.name][s] && parsed[v.name][s].ev.length).length; if (playing < 3) errs.push(`section ${s}: only ${playing} voices play`);
    // clashes: notes a semitone (or a minor ninth) apart that start on the same step, and crowded steps
    const steps = len[s] * song.bar, on = Array.from({ length: steps }, () => []);
    song.voices.forEach(v => { const p = parsed[v.name][s]; if (p) p.ev.forEach(e => e.notes.forEach(n => { if (e.step < steps) on[e.step].push([n, v.name]); })); });
    on.forEach((ns, st) => { if (ns.length > 6) warn.push(`section ${s} bar ${Math.floor(st / song.bar) + 1} step ${st % song.bar + 1}: ${ns.length} notes start together`);
      for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++){ const d = Math.abs(ns[i][0] - ns[j][0]) % 12; if (d === 1 || d === 11) warn.push(`section ${s} bar ${Math.floor(st / song.bar) + 1} step ${st % song.bar + 1}: ${ns[i][1]} and ${ns[j][1]} start a semitone apart`); } });
  }
  if (!song.voices.some(v => v.kind === 'bass' || (v.kind === 'bow' && Object.values(parsed[v.name]).some(p => p.ev.some(e => e.notes.some(n => n < 48)))))) warn.push('no low voice (bass, or bow below C3)');
  const totalSteps = song.form.reduce((a, s) => a + (len[s] || 0) * song.bar, 0), secsMid = totalSteps / song.spb * 60 / song.bpm[1];
  if (secsMid < 20 || secsMid > 70) errs.push(`one pass lasts ${secsMid.toFixed(0)} s at the middle tempo, wants 20 to 70`);
  return { errs, warn, secsMid, parsed, len };
}
if (process.argv[1] && process.argv[1].endsWith('validate.mjs')) for (const f of process.argv.slice(2)){
  let song; try { song = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e){ console.log(f, 'NOT JSON:', e.message); process.exitCode = 1; continue; }
  const r = check(song); r.warn.forEach(w => console.log('  warning:', w)); r.errs.forEach(e => console.log('  ERROR:', e));
  console.log(f.split('/').pop(), r.errs.length ? 'FAILED' : `OK  (${song.voices.length} voices, one pass ${r.secsMid.toFixed(0)} s at ${song.bpm[1]} bpm)`); if (r.errs.length) process.exitCode = 1; }
