// Page and task. Schedule and scoring rules are in core.js.
const HERE = document.currentScript.src;                    // cues sit beside this script
const C = window.Core, $ = id => document.getElementById(id);
const rnd = C.rng((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
const pick = name => document.querySelector(`input[name="${name}"]:checked`).value;
const fmt = (x, d = 2) => x === null || Number.isNaN(x) ? "–" : x.toFixed(d).replace(/^-(?=0\.?0*$)/, "").replace("-", "−");
const MIN_SIZE = 0.3;                                     // circle at its smallest, as a share of its largest
const scaleOf = s => MIN_SIZE + (1 - MIN_SIZE) * s;       // constant rate of change, as in the original IEAT

const WORDS = {
  circle: { it: "the circle", up: "begins to grow", down: "begins to shrink", nowUp: "growing", nowDown: "shrinking" },
  sound: { it: "the sound", up: "begins to rise", down: "begins to fall", nowUp: "rising", nowDown: "falling" }
};

// Sound ---------
let ctx = null, tone = null, toneGain = null;
const cueBuffers = {};
async function loadSound() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    tone = ctx.createOscillator(); toneGain = ctx.createGain();
    tone.type = "sine"; tone.frequency.value = 220; toneGain.gain.value = 0;
    tone.connect(toneGain).connect(ctx.destination); tone.start();
  }
  await ctx.resume();
  for (const w of ["breath", "circle", "sound"]) {
    if (cueBuffers[w]) continue;
    const r = await fetch(new URL(`cues/${w}.wav`, HERE));
    if (!r.ok) throw new Error(`cue ${w}: ${r.status}`);
    cueBuffers[w] = await ctx.decodeAudioData(await r.arrayBuffer());
  }
}
// Plays a cue `delay` seconds from now and returns how much later than that it is heard
function playCue(word, delay = 0) {
  const s = ctx.createBufferSource();
  s.buffer = cueBuffers[word]; s.connect(ctx.destination);
  s.start(ctx.currentTime + Math.max(0, delay));
  return ctx.outputLatency || ctx.baseLatency || 0;
}
const setTone = (size, level) => {
  tone.frequency.setTargetAtTime(220 * Math.pow(2, size), ctx.currentTime, 0.015);
  toneGain.gain.setTargetAtTime(level, ctx.currentTime, 0.04);
};

// Cards ---------
function card(html, buttons) {
  return new Promise(resolve => {
    const c = $("card");
    c.innerHTML = html + `<div class="row">${buttons.map((b, i) => `<button type="button" class="${i ? "" : "main"}" data-i="${i}">${b}</button>`).join("")}</div>`;
    c.hidden = false; $("task").classList.remove("playing");
    c.querySelectorAll("button").forEach(b => b.addEventListener("click", () => { c.hidden = true; resolve(+b.dataset.i); }));
    c.querySelector("button.main").focus();
  });
}
const say = (main, sub = "") => { $("say").textContent = main; if (sub) { const s = document.createElement("small"); s.textContent = sub; $("say").append(s); } };

// Player: runs the clock, the circle or tone, the cues and the keys ---------
// Pausing freezes the clock. Returns { presses, cues, pauses, stopped, endedAt }.
let active = null;
function play({ turns = null, cues = [], end = Infinity, version, onPress = null, onCue = null }) {
  return new Promise(resolve => {
    const log = { presses: [], cues: [], pauses: [], stopped: false, endedAt: end };
    let t0 = performance.now(), frozen = null, next = 0, done = false, duckUntil = -1;
    const clock = (stamp = performance.now()) => (stamp - t0) / 1000;
    const showing = !!turns;
    $("disc").style.visibility = showing ? "" : "hidden";
    $("field").classList.toggle("sound", version === "sound");
    $("task").classList.add("playing");
    if (document.activeElement) document.activeElement.blur();

    function finish(stopped) {
      if (done) return;
      done = true; active = null; log.stopped = stopped; log.endedAt = Math.min(end, clock(frozen || performance.now()));
      if (ctx) toneGain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
      $("task").classList.remove("playing"); say("");
      resolve(log);
    }
    function frame() {
      if (done || frozen !== null) return;
      const t = clock();
      if (t >= end) return finish(false);
      while (next < cues.length && cues[next].t - t < 0.06) {        // schedule just ahead, on the audio clock
        const late = playCue(cues[next].word, cues[next].t - t);
        log.cues.push({ t: Math.max(t, cues[next].t) + late, word: cues[next].word });
        duckUntil = cues[next].t + 0.8;
        if (onCue) onCue(next);
        next++;
      }
      if (showing) {
        const s = C.sizeAt(t, turns);
        if (version === "sound") setTone(s, t < duckUntil ? 0.02 : 0.09);
        else $("disc").style.transform = `scale(${scaleOf(s)})`;
      }
      requestAnimationFrame(frame);
    }
    async function pause() {
      if (done || frozen !== null) return;
      frozen = performance.now();
      log.pauses.push(clock(frozen));
      if (ctx) toneGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      const i = await card("<h2>Paused</h2><p>The block you paused in won't be scored.</p>", ["Resume", "End here"]);
      if (i === 1) return finish(true);
      t0 += performance.now() - frozen; frozen = null;
      $("task").classList.add("playing");
      requestAnimationFrame(frame);
    }
    function press(key, stamp) {
      if (done || frozen !== null) return;
      const p = { t: clock(stamp), key };
      log.presses.push(p);
      if (onPress) onPress(p, log, () => finish(false));
    }
    active = { pause, press };
    requestAnimationFrame(frame);
  });
}
const KEYS = { KeyJ: 1, KeyK: -1, ArrowLeft: 1, ArrowRight: -1 };
addEventListener("keydown", e => {
  if (!active) return;
  if (e.code === "Escape") { e.preventDefault(); active.pause(); return; }
  if (KEYS[e.code] && $("card").hidden) { e.preventDefault(); if (!e.repeat) active.press(KEYS[e.code], e.timeStamp); }
});
addEventListener("blur", () => active && active.pause());
document.addEventListener("visibilitychange", () => document.hidden && active && active.pause());
$("stop").addEventListener("click", () => active && active.pause());
document.querySelectorAll("#pads button").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); if (active) active.press(+b.dataset.key, e.timeStamp); }));
if (matchMedia("(pointer: coarse)").matches) $("pads").classList.add("touch");

// Practice feedback on one press of the circle ---------
function feedback(p, log, turns, cue, w) {
  const since = log.presses.filter(x => x.t >= cue);
  const state = C.stateAt(p.t, turns), nowIs = state === 1 ? w.nowUp : w.nowDown;
  const near = turns.reduce((a, b) => Math.abs(b.t - p.t) < Math.abs(a.t - p.t) ? b : a), off = p.t - near.t;
  if (since.length === 1 && Math.abs(off) > 0.35) return p.key === state ? say("Good start") : say("Other key", `It was ${nowIs}.`);
  if (p.key !== near.type) return say("Other key", `J as it ${w.up}, K as it ${w.down}.`);
  if (Math.abs(off) <= 0.4) return say("On time");
  say(off < 0 ? "Early" : "Late");
}

// The whole visit ---------
async function visit() {
  const version = pick("version"), length = pick("length"), w = WORDS[version], name = version;
  const touch = $("pads").classList.contains("touch");
  const keys = touch ? "the left and right buttons" : "<kbd>J</kbd> with your index finger and <kbd>K</kbd> with your middle finger";
  $("task").hidden = false; $("disc").style.visibility = "hidden"; $("field").classList.toggle("sound", version === "sound"); say("");
  const leave = () => { $("task").hidden = true; $("task").classList.remove("playing"); $("start").focus(); };
  try { await loadSound(); } catch {
    await card("<h2>The spoken words didn't load</h2><p>Check your connection, reload the page and try again.</p>", ["Close"]);
    return leave();
  }

  // Sound check
  for (;;) {
    const i = await card(`<h2>Check your sound</h2><p>Play both words and set a comfortable volume.${version === "sound" ? " The tone will be quieter than the words." : ""}</p>
      <p>You will use ${keys}. Keep your eyes on the cross.</p>`, ["I can hear them", "Play the words", "Exit"]);
    if (i === 2) return leave();
    if (i === 0) break;
    playCue("breath"); playCue(name, 1.1);
  }

  // Breathing check
  let cycles = C.defaultCycles(), ownBreath = false;
  const b = await card(`<h2>Your breathing</h2><p>Breathe naturally for six breaths. Press J as each breath in begins, and K as each breath out begins.</p>
    <p class="soft">Don't slow down or deepen your breathing. Stop if you feel dizzy or unwell.</p>`, ["Begin", "Skip"]);
  if (b === 0) {
    let got = [];
    say("Breathe naturally", "J as you begin to breathe in, K as you begin to breathe out");
    const log = await play({ version, end: 90, onPress: (p, l, finish) => {
      got = C.cyclesFromPresses(l.presses);
      say(`${Math.min(got.length, 6)} of 6 breaths`);
      if (got.length >= 6) finish();
    } });
    if (log.pauses.length) got = [];                       // a pause breaks the timing
    if (got.length >= 4) { cycles = got; ownBreath = true; }
    else if (!log.stopped) await card("<h2>Using a standard breath</h2><p>There weren't enough clear breaths to time, so the circle will use 5-second breaths.</p>", ["Continue"]);
  }

  // Practice: the external rhythm alone
  let lag = 0;
  const p1 = await card(`<h2>Practise with ${w.it}</h2>
    <p>When you hear “${name}”, press at once for what ${w.it} is doing now: J if it's ${w.nowUp}, K if it's ${w.nowDown}.</p>
    <p>Then press J each time it ${w.up} and K each time it ${w.down}.</p>`, ["Practise", "Skip"]);
  if (p1 === 0) {
    const plan = C.buildPlan({ cycles, seq: [{ target: "circle", transition: "practice", breaths: 5, factor: 0.85 }], rnd, startFactor: 0.85, leadIn: 2 });
    const cue = plan.blocks[0].cue;
    const log = await play({ turns: plan.turns, cues: [{ t: cue, word: name }], end: plan.end, version, onPress: (p, l) => p.t > cue && feedback(p, l, plan.turns, cue, w) });
    const after = log.presses.filter(p => p.t > cue).slice(1);
    lag = C.usualLag(after, plan.turns);
  }

  // Practice: four cued blocks
  const p2 = await card(`<h2>Practise switching</h2><p>Now the word can be “breath” or “${name}”. Do the same thing each time:</p>
    <ul><li>Press at once for what that rhythm is doing now.</li><li>Then press at each turn until the next word.</li></ul>
    <p>${w.it[0].toUpperCase() + w.it.slice(1)} keeps going while you follow your breath. Ignore it, and breathe naturally.</p>`, ["Practise", "Skip"]);
  if (p2 === 0) {
    const seq = ["circle", "breath", "breath", "circle"].map((target, i) => ({ target, transition: "practice", breaths: 3, factor: i % 2 ? 1.2 : 0.8 }));
    const plan = C.buildPlan({ cycles, seq, rnd, leadIn: 2 });
    await play({ turns: plan.turns, cues: plan.blocks.map(x => ({ t: x.cue, word: x.target === "breath" ? "breath" : name })), end: plan.end, version,
      onCue: () => say(""),
      onPress: (p, l) => {
        const cur = plan.blocks.filter(x => x.cue <= p.t).pop();
        if (!cur) return;
        if (cur.target === "breath") say(p.key === 1 ? "Breathing in" : "Breathing out", "Not checked without a belt");
        else feedback(p, l, plan.turns, cur.cue, w);
      } });
  }

  // Main run
  const seq = length === "full" ? C.makeSequence(16, 10, rnd) : C.makeSequence(4, 4, rnd);
  const plan = C.buildPlan({ cycles, seq, rnd });
  const go = await card(`<h2>Ready to start</h2><p>${seq.length} blocks, about ${Math.max(1, Math.round(plan.end / 60))} minutes, with no feedback. Press Esc to pause.</p>
    <p>At each word, press at once for what that rhythm is doing now, then at each turn.</p>`, ["Start the run", "Exit"]);
  if (go === 1) return leave();
  const log = await play({ turns: plan.turns, cues: plan.blocks.map(x => ({ t: x.cue, word: x.target === "breath" ? "breath" : name })), end: plan.end, version });
  leave();
  last = { version, lag, ownBreath, plan, log };
  showResults(last);
  $("results-title").focus({ preventScroll: true });
  $("results").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
let last = null, busy = false;
$("start").addEventListener("click", async () => { if (busy) return; busy = true; try { await visit(); } finally { busy = false; } });

// Charts ---------
const NS = "http://www.w3.org/2000/svg";
function el(parent, tag, attrs, text) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text;
  parent.append(e); return e;
}
// Rhythm as a zigzag: up while it grows or the person breathes in
function trace(svg, turns, from, to, x, top, height, color, width = 2.5) {
  const pts = [[from, C.sizeAt(from, turns)]];
  turns.filter(q => q.t > from && q.t < to).forEach(q => pts.push([q.t, q.type === 1 ? 0 : 1]));
  pts.push([to, C.sizeAt(to, turns)]);
  el(svg, "polyline", { points: pts.filter(q => !isNaN(q[1])).map(q => `${x(q[0]).toFixed(1)},${(top + height * (1 - q[1])).toFixed(1)}`).join(" "), fill: "none", stroke: color, "stroke-width": width, "stroke-linejoin": "round" });
}
const triangle = (svg, x, y, key, r = 7) => el(svg, "path", { d: key === 1 ? `M${x} ${y - r}l${r} ${2 * r}h${-2 * r}z` : `M${x} ${y + r}l${r} ${-2 * r}h${-2 * r}z`, fill: "var(--ink)" });

const EXPLAIN = {
  clean: "The start press comes quickly and every press lands on a turn of the breath.",
  stuck: "The person keeps pressing, but in time with the circle. Tracking is poor and selectivity is negative: they are stuck on the old target.",
  silent: "The person stops pressing, then tracks the breath well. Selectivity looks healthy because it only sees the presses that were made. The late start and the missed turns show the cost.",
  loose: "The person presses for the breath but off the beat. Tracking drops, while selectivity stays positive: the timing is lost, and they aren't following the circle."
};
function drawExample() {
  const profile = pick("profile"), e = C.example(profile), svg = $("example"), s = e.score;
  svg.replaceChildren();
  svg.setAttribute("aria-label", `Simulated switch from circle to breath. ${EXPLAIN[profile]}`);
  const L = 84, x = t => L + (t + 6) / 21 * (960 - L - 12);
  el(svg, "rect", { x: x(s.windowStart), y: 34, width: x(s.windowEnd) - x(s.windowStart), height: 226, fill: "var(--window)" });
  el(svg, "text", { x: x(s.windowEnd) - 8, y: 52, "text-anchor": "end" }, "scored: four turns");
  e.presses.filter(p => p.t > -6 && p.t < 15).forEach(p => {
    el(svg, "line", { x1: x(p.t), x2: x(p.t), y1: 62, y2: 236, stroke: "var(--ink)", "stroke-width": 1, "stroke-dasharray": "2 4", opacity: 0.55 });
    triangle(svg, x(p.t), 244, p.key);
  });
  trace(svg, e.breath, -6, 15, x, 66, 58, "var(--breath)");
  trace(svg, e.circle, -6, 15, x, 152, 58, "var(--circle)");
  el(svg, "line", { x1: x(0), x2: x(0), y1: 26, y2: 262, stroke: "var(--ink)", "stroke-width": 2 });
  el(svg, "text", { x: x(0), y: 17, "text-anchor": "middle", class: "strong" }, "“breath”");
  el(svg, "text", { x: x(-6), y: 17 }, "following the circle");
  [["Breath", 100], ["Circle", 186], ["Presses", 249]].forEach(q => el(svg, "text", { x: 0, y: q[1], class: "strong" }, q[0]));
  for (let t = -5; t <= 15; t += 5) el(svg, "text", { x: Math.min(x(t), 945), y: 288, "text-anchor": t === 15 ? "end" : "middle" }, t === 0 ? "0 s" : String(t).replace("-", "−"));
  const box = [["Target tracking", fmt(s.tracking), "1 is perfect, 0 is chance or silence"], ["Start time", s.start === null ? "none" : `${fmt(s.start, 1)} s`, "cue to first correct press"],
    ["Missed turns", `${s.missed} of 4`, "turns with no press"], ["Selectivity", fmt(s.S), "1 follows the target, −1 the other rhythm"]];
  $("example-scores").replaceChildren(...box.map(q => {
    const d = document.createElement("div"), a = document.createElement("span"), v = document.createElement("strong"), n = document.createElement("em");
    a.textContent = q[0]; v.textContent = q[1]; n.textContent = q[2]; d.append(a, v, n); return d;
  }));
  $("example-text").textContent = EXPLAIN[profile];
}
document.querySelectorAll('input[name="profile"]').forEach(r => r.addEventListener("change", drawExample));

// Results ---------
function scoreRun(r) {
  return r.plan.blocks.map((b, i) => {
    const heard = r.log.cues[i] ? r.log.cues[i].t : b.cue;
    const out = { b, heard, presses: r.log.presses.filter(p => p.t >= heard && p.t < b.end) };
    const paused = r.log.pauses.some(t => t >= b.cue && t < b.end);
    if (b.cue >= r.log.endedAt) return Object.assign(out, { status: "not reached" });
    const s = C.scoreBlock({ cue: heard, end: b.end, presses: r.log.presses, turns: r.plan.turns, lag: r.lag });
    out.s = s;
    if (paused) out.status = "paused";
    else if (Math.min(s.windowEnd, b.end) > r.log.endedAt) out.status = "cut short";
    else if (b.target === "breath") out.status = "needs a belt";
    else out.status = b.transition === "starter" ? "starter, not scored" : "scored";
    return out;
  }).filter(x => x.status !== "not reached");
}
function showResults(r) {
  const rows = scoreRun(r), scored = rows.filter(x => x.status === "scored"), name = r.version;
  const of = tr => scored.filter(x => x.b.transition === tr).map(x => x.s), sw = of("switch"), rp = of("repeat");
  $("results").hidden = false;
  const breathN = rows.filter(x => x.b.target === "breath").length;
  $("results-lead").textContent = `${rows.length} ${rows.length === 1 ? "block" : "blocks"}: ${rows.length - breathN} on the ${name} and ${breathN} on your breath. ` +
    (scored.length ? `The scores cover the ${scored.length} ${name} ${scored.length === 1 ? "block" : "blocks"} after the starter.` : `No ${name} blocks were completed, so there is nothing to score.`);
  const started = x => x.filter(s => s.start !== null).map(s => s.start);
  const col = x => ({ tr: C.mean(x.map(s => s.tracking)), st: C.mean(started(x)), mi: 100 * C.mean(x.map(s => s.missed / 4)) });
  const a = col(sw), z = col(rp), pct = v => isNaN(v) ? "–" : `${Math.round(v)}%`.replace("-", "−"), sec = v => isNaN(v) ? "–" : `${fmt(v)} s`;
  const n = (k, one) => `${k} ${k === 1 ? one : one + (one === "switch" ? "es" : "s")}`;
  $("summary").innerHTML = `<thead><tr><th></th><th class="num">After a switch (${sw.length})</th><th class="num">After a repeat (${rp.length})</th><th class="num">Cost of switching</th></tr></thead><tbody>
    <tr><th scope="row">Target tracking</th><td class="num">${fmt(a.tr)}</td><td class="num">${fmt(z.tr)}</td><td class="num"><b>${fmt(z.tr - a.tr)}</b></td></tr>
    <tr><th scope="row">Start time</th><td class="num">${sec(a.st)}</td><td class="num">${sec(z.st)}</td><td class="num"><b>${sec(a.st - z.st)}</b></td></tr>
    <tr><th scope="row">Missed turns</th><td class="num">${pct(a.mi)}</td><td class="num">${pct(z.mi)}</td><td class="num"><b>${pct(a.mi - z.mi)}</b></td></tr></tbody>`;
  const none = sw.concat(rp).filter(s => s.start === null).length;
  $("results-note").textContent = `A positive cost means switching was harder. ${n(sw.length, "switch")} and ${n(rp.length, "repeat")} show how the scoring works, but are too few to estimate your switch cost.` +
    (none ? ` ${none} ${none === 1 ? "block" : "blocks"} had no correct press in the scored part and ${none === 1 ? "is" : "are"} left out of the start time.` : "") +
    (r.lag ? ` Your usual lag in practice was used to centre the timing.` : "");
  const head = `<thead><tr><th class="num">Block</th><th style="padding-left:0.9rem">Target</th><th></th><th class="num">Tracking</th><th class="num">Start</th></tr></thead>`;
  $("blocks").innerHTML = head;
  const body = document.createElement("tbody");
  rows.forEach(q => {
    const tr = document.createElement("tr"), isB = q.b.target === "breath";
    const label = { starter: "starter", switch: "switch", repeat: "repeat" }[q.b.transition];
    tr.innerHTML = `<td class="num">${q.b.index + 1}</td><td style="padding-left:0.9rem"><span class="dot" style="background:var(--${isB ? "breath" : "circle"})"></span>${isB ? "Breath" : name[0].toUpperCase() + name.slice(1)}<br><span class="small soft">${label}</span></td><td></td>` +
      (q.status === "scored" ? `<td class="num">${fmt(q.s.tracking)}</td><td class="num">${q.s.start === null ? "none" : fmt(q.s.start) + " s"}</td>` : `<td class="num soft small" colspan="2">${q.status}</td>`);
    const svg = document.createElementNS(NS, "svg"), span = Math.max(...rows.map(x => x.b.end - x.b.cue)), x = t => 8 + (t - q.b.cue) / span * 484;
    svg.setAttribute("viewBox", "0 0 500 62"); svg.setAttribute("class", "chart"); svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `${q.presses.length} presses in this block`);
    if (q.status === "scored") el(svg, "rect", { x: x(q.s.windowStart), y: 0, width: x(Math.min(q.s.windowEnd, q.b.end)) - x(q.s.windowStart), height: 62, fill: "var(--window)" });
    if (!isB) trace(svg, r.plan.turns, q.b.cue, q.b.end, x, 5, 32, "var(--circle)", 2);
    q.presses.forEach(p => triangle(svg, +x(p.t).toFixed(1), 51, p.key, 5));
    tr.children[2].append(svg); body.append(tr);
  });
  $("blocks").append(body);
  $("csv").value = csvOf(r, rows); $("csv").hidden = true; $("copy-note").textContent = "";
}
function csvOf(r, rows) {
  const out = ["time_s,event,block,target,transition,value"], add = (t, ...x) => out.push([t.toFixed(3), ...x].join(","));
  const events = [];
  rows.forEach(q => events.push([q.heard, "cue", q.b.index + 1, q.b.target === "breath" ? "breath" : r.version, q.b.transition, `speed_factor=${q.b.factor.toFixed(3)}`]));
  const blockAt = t => { const b = rows.filter(q => q.heard <= t).pop(); return b ? [b.b.index + 1, b.b.target === "breath" ? "breath" : r.version, b.b.transition] : ["", "", ""]; };
  r.plan.turns.filter(t => t.t < r.log.endedAt).forEach(t => events.push([t.t, "external_turn", ...blockAt(t.t), t.type === 1 ? "grow" : "shrink"]));
  r.log.presses.forEach(p => events.push([p.t, "press", ...blockAt(p.t), p.key === 1 ? "index" : "middle"]));
  r.log.pauses.forEach(t => events.push([t, "pause", ...blockAt(t), ""]));
  events.sort((a, b) => a[0] - b[0]).forEach(e => add(...e));
  return out.join("\n");
}
$("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("csv").value); $("copy-note").textContent = "Copied. Paste it into a text file or spreadsheet."; }
  catch { $("csv").hidden = false; $("csv").focus(); $("csv").select(); $("copy-note").textContent = "Select the text below and copy it."; }
});

// Live circle beside the introduction ---------
const heroTurns = []; { let t = 0; for (let k = 0; k < 400; k++) C.shuffle(C.defaultCycles(), rnd).forEach(c => { heroTurns.push({ t, type: 1 }); t += c.inh; heroTurns.push({ t, type: -1 }); t += c.exh; }); }
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let from = 0;
function hero(now) {
  if ($("task").hidden) {
    const t = now / 1000 % 9000;
    while (from + 1 < heroTurns.length && heroTurns[from + 1].t <= t) from++;
    if (heroTurns[from].t > t) from = 0;
    const near = heroTurns.slice(from, from + 2), s = C.sizeAt(t, near), up = near[0].type === 1;
    $("hero-disc").style.transform = `scale(${scaleOf(s)})`;
    $("hero-j").classList.toggle("on", up); $("hero-k").classList.toggle("on", !up);
  }
  requestAnimationFrame(hero);
}
if (!still) requestAnimationFrame(hero);
function syncVersion() {
  const sound = pick("version") === "sound";
  $("hero-j").lastChild.textContent = sound ? "pitch begins to rise" : "begins to grow";
  $("hero-k").firstChild.textContent = sound ? "pitch begins to fall" : "begins to shrink";
}
document.querySelectorAll('input[name="version"]').forEach(r => r.addEventListener("change", syncVersion));
drawExample();

// Keep the choices and a finished run if the page is updated while open
const hot = window.claude && window.claude.hot;
const restore = d => {
  if (!d) return;
  ["version", "length", "profile"].forEach(k => { const r = document.querySelector(`input[name="${k}"][value="${d[k]}"]`); if (r) r.checked = true; });
  syncVersion(); drawExample();
  if (d.last) { last = d.last; showResults(last); }
};
if (hot) { hot.snapshot(() => ({ version: pick("version"), length: pick("length"), profile: pick("profile"), last })); if (hot.ready) hot.ready(restore); else restore(hot.data); }
