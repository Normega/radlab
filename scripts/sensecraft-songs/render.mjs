// Renders song files to WAV through the page's own synth, in an offline audio context. Usage: node render.mjs <tempo 0|1|2> <file.json> [...]
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const ti = +process.argv[2], files = process.argv.slice(3);
const b = await chromium.launch(); const p = await b.newPage(); p.on('pageerror', e => console.log('page error', e.message.slice(0, 200)));
await p.goto('file:///home/user/radlab/public/prototypes/sensecraft.html?fast&sense=none&clearing=none'); await p.waitForFunction(() => window.__sc);
for (const f of files){ const song = JSON.parse(fs.readFileSync(f, 'utf8'));
  const r = await p.evaluate(async ([song, ti]) => { const { AU, songCompile, bandNote } = __sc, K = songCompile(song), bpm = song.bpm[ti], step = 60 / bpm / song.spb, dur = K.total * step + 3, sr = 44100;
    const oc = new OfflineAudioContext(2, Math.ceil(dur * sr), sr), keep = [AU.ctx, AU.noise]; const nb = oc.createBuffer(1, sr * 2, sr), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    AU.ctx = oc; AU.noise = nb; const out = oc.createGain(); out.gain.value = K.voices.length > 5 ? 0.4 : 0.46; out.connect(oc.destination);
    K.voices.forEach((v, i) => { v.g = oc.createGain(); v.g.gain.value = v.rest; const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520 + (v.clear - 520) * 0.5; lp.Q.value = 0.5; const pn = oc.createStereoPanner(); pn.pan.value = (i / (K.voices.length - 1) - 0.5) * 1.2; v.g.connect(lp); lp.connect(pn); pn.connect(out); });
    for (let st = 0; st < K.total; st++) K.voices.forEach(v => { const ev = v.ev.get(st); if (ev) ev.f.forEach(fr => bandNote(null, v, fr, 0.2 + st * step, ev.len * step, ev.hit)); });
    const buf = await oc.startRendering(); AU.ctx = keep[0]; AU.noise = keep[1]; const L = buf.getChannelData(0), R = buf.getChannelData(1); let pk = 0, sq = 0; for (let i = 0; i < L.length; i++){ pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); sq += L[i] * L[i]; }
    const pcm = new Int16Array(L.length * 2), g = Math.min(1, 0.95 / Math.max(pk, 1e-6)) ; for (let i = 0; i < L.length; i++){ pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
    let bin = ''; const u8 = new Uint8Array(pcm.buffer); for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return { b64: btoa(bin), pk, rms: Math.sqrt(sq / L.length), dur, bpm, sr }; }, [song, ti]);
  const data = Buffer.from(r.b64, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(r.sr, 24); h.writeUInt32LE(r.sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  const out = f.replace(/\.json$/, `-${['sleepy', 'between', 'awake'][ti]}.wav`); fs.writeFileSync(out, Buffer.concat([h, data])); console.log(out.split('/').pop(), `${r.dur.toFixed(0)} s at ${r.bpm} bpm, peak ${r.pk.toFixed(2)}, rms ${r.rms.toFixed(3)}`); }
await b.close();
