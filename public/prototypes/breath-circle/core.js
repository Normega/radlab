// Schedule and scoring for the attention switching task. No page code here, so it can be tested in Node.
// Times are in seconds. Turn type: 1 = growth or inhale begins, -1 = shrinkage or exhale begins.
// Press key: 1 = index finger, -1 = middle finger.
(function (root) {
  const PI = Math.PI;

  // Random numbers ---------
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(x, rnd) {
    const a = x.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const mean = x => x.length ? x.reduce((a, b) => a + b, 0) / x.length : NaN;
  const median = x => { const a = x.slice().sort((p, q) => p - q), n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : NaN; };
  const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));

  // Breath cycles ---------
  // Used when the breathing check is skipped: 5 s breaths with natural-looking variability.
  function defaultCycles() {
    return [[2.1, 2.9], [1.9, 2.7], [2.3, 3.2], [2.0, 2.6], [2.2, 3.0], [2.4, 2.8]].map(c => ({ inh: c[0], exh: c[1] }));
  }
  // Cycles from alternating presses. A repeated key keeps the first press; implausible cycles are left out.
  function cyclesFromPresses(presses) {
    const p = presses.filter((x, i) => i === 0 || x.key !== presses[i - 1].key), out = [];
    for (let i = 0; i + 2 < p.length; i++) {
      if (p[i].key !== 1) continue;
      const inh = p[i + 1].t - p[i].t, exh = p[i + 2].t - p[i + 1].t;
      if (inh >= 0.5 && exh >= 0.5 && inh <= 8 && exh <= 8) out.push({ inh, exh });
    }
    return out;
  }

  // Block order ---------
  // Switches alternate direction by definition, so an even number gives equal numbers each way.
  // Repeats are split equally between targets, with no more than three blocks in a row on one target.
  function makeSequence(nSwitch, nRepeat, rnd) {
    const first = rnd() < 0.5 ? "breath" : "circle", other = first === "breath" ? "circle" : "breath";
    const extra = Array(nSwitch + 1).fill(0);
    [0, 1].forEach(par => {
      for (let k = 0; k < nRepeat / 2; k++) {
        const open = extra.map((e, i) => i).filter(i => i % 2 === par && extra[i] < 2);
        extra[open[Math.floor(rnd() * open.length)]]++;
      }
    });
    const seq = [];
    extra.forEach((e, i) => {
      const target = i % 2 ? other : first;
      seq.push({ target, transition: i === 0 ? "starter" : "switch" });
      for (let k = 0; k < e; k++) seq.push({ target, transition: "repeat" });
    });
    // Speed (faster or slower than the breath) balanced within each transition and target
    let extraFast = rnd() < 0.5;
    ["switch", "repeat"].forEach(tr => ["breath", "circle"].forEach(tg => {
      const cell = seq.filter(b => b.transition === tr && b.target === tg), n = cell.length;
      let nFast = Math.floor(n / 2);
      if (n % 2) { if (extraFast) nFast++; extraFast = !extraFast; }
      const fast = shuffle(cell.map((b, i) => i < nFast), rnd);
      cell.forEach((b, i) => { b.fast = fast[i]; });
    }));
    seq[0].fast = rnd() < 0.5;
    ["switch", "repeat", "starter"].forEach(tr => {
      const cell = seq.filter(b => b.transition === tr), len = shuffle(cell.map((b, i) => 3 + (i % 3)), rnd);
      cell.forEach((b, i) => { b.breaths = len[i]; });
    });
    seq.forEach(b => { b.factor = (b.fast ? 0.75 : 1.15) + 0.1 * rnd(); });
    return seq;
  }

  // Schedule ---------
  // The circle runs without a break. Each cue comes at a random point in the first third of the time to the
  // circle's next turn, and the block's new speed starts at that next turn.
  function buildPlan({ cycles, seq, leadIn = 3, rnd, startFactor = 1 }) {
    const breathDur = mean(cycles.map(c => c.inh + c.exh)), turns = [];
    let bag = [], cyc = null, t = 0, type = 1, f = startFactor;
    function nextTurn() {
      if (type === 1) { if (!bag.length) bag = shuffle(cycles, rnd); cyc = bag.pop(); }
      const dur = (type === 1 ? cyc.inh : cyc.exh) * f, h = { t, type, dur };
      turns.push(h); t += dur; type = -type;
      return h;
    }
    let earliest = leadIn;
    const blocks = seq.map((b, i) => {
      let h = nextTurn();
      while (h.t < earliest) h = nextTurn();
      const cue = h.t + (0.05 + 0.95 * rnd()) * h.dur / 3;
      f = b.factor;
      earliest = cue + b.breaths * breathDur;
      return Object.assign({ index: i, cue }, b);
    });
    blocks.forEach((b, i) => { b.end = i + 1 < blocks.length ? blocks[i + 1].cue : earliest; });
    const end = earliest;
    while (t < end + 4 * breathDur) nextTurn();
    return { turns, blocks, end, breathDur };
  }

  // Phase ---------
  // 0 at the start of growth or inhale, pi at the start of shrinkage or exhale, linear in time between turns
  function phaseAt(time, turns) {
    let i = turns.length - 1;
    while (i >= 0 && turns[i].t > time) i--;
    if (i < 0 || i + 1 >= turns.length) return NaN;
    return (turns[i].type === 1 ? 0 : PI) + PI * (time - turns[i].t) / (turns[i + 1].t - turns[i].t);
  }
  const stateAt = (time, turns) => { let s = NaN; for (const x of turns) { if (x.t > time) break; s = x.type; } return s; };
  const sizeAt = (time, turns) => { const p = phaseAt(time, turns); return p <= PI ? p / PI : 2 - p / PI; };
  const pressPhase = (p, turns) => wrap(phaseAt(p.t, turns) - (p.key === -1 ? PI : 0));

  // Usual lag for one person and target, from single-target tracking. 0 if the presses are too few or too scattered.
  function usualLag(presses, turns) {
    const d = presses.map(p => pressPhase(p, turns)).filter(x => !isNaN(x));
    const c = mean(d.map(Math.cos)), s = mean(d.map(Math.sin));
    return d.length >= 4 && Math.hypot(c, s) > 0.7 ? Math.atan2(s, c) : 0;
  }

  // Scoring ---------
  // First four turns of the cued rhythm at least 1 s after the cue. Each turn takes the presses nearer to it than to
  // its neighbours and scores the cosine of their distance from the expected phase; no press scores 0.
  // The first press after the cue is the start press: it counts for a turn only if that turn has no other press.
  // `other` is the unattended rhythm. Without it (no belt), S is left out.
  function scoreBlock({ cue, end, presses, turns, other = null, lag = 0, lagOther = 0 }) {
    const p = presses.filter(x => x.t >= cue && x.t < end).sort((a, b) => a.t - b.t);
    const half = median(turns.slice(1).map((x, i) => x.t - turns[i].t)), shift = lag / PI * half;
    const tt = turns.map(x => x.t + shift), k = tt.findIndex(x => x > cue + 1);
    const w = tt.slice(k, k + 5);
    const edges = [k > 0 ? Math.max(cue, (tt[k - 1] + tt[k]) / 2) : cue];
    for (let i = 0; i < 4; i++) edges.push((w[i] + w[i + 1]) / 2);
    const perTurn = [0, 1, 2, 3].map(i => {
      let inBin = p.filter(x => x.t >= edges[i] && x.t < edges[i + 1]);
      if (inBin.length > 1) inBin = inBin.filter(x => x !== p[0]);
      return inBin.length ? mean(inBin.map(x => Math.cos(wrap(pressPhase(x, turns) - lag)))) : null;
    });
    const windowEnd = edges[4];
    const hit = p.find(x => x.t < windowEnd && x.key === stateAt(x.t, turns));
    let S = null;
    if (other) {
      const d = p.slice(1).slice(0, 4).map(x => [wrap(pressPhase(x, turns) - lag), wrap(pressPhase(x, other) - lagOther)])
        .filter(x => Math.abs(wrap(x[0] - x[1])) > PI / 6).map(x => x.map(Math.abs));
      const a = mean(d.map(x => x[0])), b = mean(d.map(x => x[1]));
      S = d.length ? (b - a) / (b + a) : null;
    }
    return {
      tracking: mean(perTurn.map(x => x === null ? 0 : x)), perTurn,
      missed: perTurn.filter(x => x === null).length,
      start: hit ? hit.t - cue : null,               // null = no correct press by the end of the scored window
      windowStart: edges[0], windowEnd, S
    };
  }

  // One made-up switch from the circle to the breath, for the explanation on the page ---------
  function example(profile, shiftCircle = 0.7) {
    const lay = (t0, halves, type) => { const o = []; let t = t0; halves.forEach(h => { o.push({ t, type }); t += h; type = -type; }); return o; };
    const breath = lay(-9.9, [2.0, 2.9, 2.2, 3.0, 2.1, 2.8, 2.0, 3.1, 2.2, 2.7, 2.1, 2.9, 2.0], 1);
    const circle = lay(-8.2 + shiftCircle, [1.7, 2.2, 1.6, 2.3, 1.8, 2.3, 1.7, 2.4, 1.6, 2.2, 1.8, 2.3, 1.7, 2.2, 1.7], -1);
    const at = (turns, from, off) => turns.filter(x => x.t > from).slice(0, off.length).map((x, i) => off[i] === null ? null : { t: x.t + off[i], key: x.type }).filter(Boolean);
    const before = circle.filter(x => x.t > -7 && x.t < -0.5).map((x, i) => ({ t: x.t + [0.12, 0.2, 0.08, 0.17][i % 4], key: x.type }));
    const state = stateAt(0.8, breath);
    let after;
    if (profile === "clean") after = [{ t: 0.8, key: state }, ...at(breath, 1, [0.15, -0.1, 0.22, 0.05, 0.12, 0.18])];
    if (profile === "stuck") {
      const old = at(circle, 1, [0.15, 0.1, 0.2]);
      after = [{ t: 0.7, key: stateAt(0.7, circle) }, ...old, ...at(breath, old[2].t + 0.5, [0.15, 0.1, 0.05])];
    }
    if (profile === "silent") after = at(breath, 1, [null, null, 0.1, 0.18, 0.05, 0.12]);
    if (profile === "loose") after = [{ t: 1.2, key: state }, ...at(breath, 1, [0.7, -0.6, 0.75, -0.65, 0.6, -0.4])];
    const presses = before.concat(after).filter(x => x.t < 16);
    return { breath, circle, presses, score: scoreBlock({ cue: 0, end: 16, presses, turns: breath, other: circle }) };
  }

  const api = { rng, shuffle, mean, median, wrap, defaultCycles, cyclesFromPresses, makeSequence, buildPlan, phaseAt, stateAt, sizeAt, pressPhase, usualLag, scoreBlock, example };
  root.Core = api;
})(globalThis);
