// The forecaster: a lanky man of about thirty. Watch cap, long waterproof, boots, head always a little to one side.
// His print is the dots on the coat. His things are the wind cups on a stick and the log board.

import { TRACING } from '../paper/index.js'
import { blendHex, box, oval } from './cut.js'
import { ground, hands, limb, shoe } from './parts.js'
import { reach } from './rig.js'

const C = {
  skin: '#ecd2ab', hair: '#7a5236', hat: '#6670b8', cuff: '#4a528f', button: '#f3ead6', coat: '#55a39c', hood: '#3f8780', legs: '#6a6d7c',
  boot: '#3a3f66', wood: '#b9855a', page: '#f6efe0', cup: '#e3ac3f', pencil: '#d9a441',
}
const dark = (c, t = 0.3) => blendHex(c, '#262a3d', t)
const DOTS = { print: 'dots', gap: 7.4, printColour: '#2f6f6a', printWidth: 0.85 }

const dims = {
  hip: 77.5, hipX: 9, stance: 11.5, ankle: 7, thigh: 37, shin: 34,
  waist: [0, -16], shoulder: [25, -45], neck: [0, -57], upper: 31, fore: 29, palm: 6,
  headC: [0, -22], look: [2.6, 2.8], headScale: 0.95,
}

function face(blink) {
  return (g) => {
    g.cut([[-1.4, -21], [2.9, -12.6], [-0.3, -10.6], [-2.8, -13]], dark(C.skin, 0.2), { edge: false, shadow: false })
    for (const x of [-6.8, 6.8]) {
      if (blink) g.line([[x - 1.9, -21.4], [x + 1.9, -21.4]], { width: 1.3 })
      else g.dot(x, -21.6, 1.6)
    }
  }
}

const pieces = {
  ground: ground(30),
  hood: {
    bone: 'torso', z: 12, box: [-27, -66, 27, -38],
    draw(g) { g.cut([[-21, -42, 1], [-23, -54], [-13, -62], [0, -63.5], [13, -62], [23, -54], [21, -42, 1]], C.hood) },
  },
  hairBack: {
    bone: 'head', z: 13, box: [-21, -36, 21, -12],
    draw(g) { g.cut([[-18, -34], [18, -34], [18.8, -22], [16.6, -15], [-16.6, -15], [-18.8, -22]], C.hair) },
  },
  thigh: limb({ bone: 'thigh', z: 20, len: 37, w0: 6.6, w1: 5.8, fill: C.legs, pin: false }),
  shin: limb({ bone: 'shin', z: 21, len: 34, w0: 5.8, w1: 5.2, fill: C.legs, pin: false,
    extra: (g) => g.cut([[-6.6, 16, 1], [6.6, 16, 1], [6.2, 34], [4.6, 38], [-4.6, 38], [-6.2, 34]], C.boot, { shadow: false }) }),
  foot: shoe({ fill: C.boot, len: 16 }),
  skirt: {
    bone: 'pelvis', z: 30, box: [-27, -22, 27, 40],
    draw(g) {
      // the coat hangs straight to the knee
      g.cut([[-20, -19, 1], [20, -19, 1], [21, 8], [22.5, 36, 1], [-22.5, 36, 1], [-21, 8]], C.coat, DOTS)
      g.line([[0, -19], [0, 36]], { width: 1 })
      for (const s of [-1, 1]) g.cut(box(s * 12.5 - 6, 4, s * 12.5 + 6, 8.6), dark(C.coat, 0.16), { shadow: false })
    },
  },
  torso: {
    bone: 'torso', z: 40, box: [-31, -66, 31, 7],
    draw(g) {
      g.cut(box(-5, -64, 5, -47), C.skin, { shadow: false })
      g.cut([[-20, 4, 1], [-20.5, -18], [-26.5, -37], [-23, -47], [-9, -52.5], [0, -46], [9, -52.5], [23, -47], [26.5, -37], [20.5, -18], [20, 4, 1]], C.coat, DOTS)
      // a turned-down collar
      for (const s of [-1, 1]) g.cut([[s * 0.6, -46.5, 1], [s * 9.6, -54, 1], [s * 12.6, -44.5, 1], [s * 5, -39.5, 1]], C.hood, { shadow: false })
      g.line([[0, -40], [0, 4]], { width: 1 })
      for (const y of [-31, -18, -5]) g.dot(2.6, y, 1.2, C.button, { far: true })
    },
  },
  head: {
    bone: 'head', z: 62, box: [-22, -47, 22, 4],
    draw(g) {
      for (const s of [-1, 1]) g.cut(oval(s * 16.8, -19, 2.8, 4.8, 12), C.skin, { raw: true })
      // a long face with a jaw to it
      g.cut([[0, -44], [10.5, -42], [16, -33], [16.6, -20], [14.6, -8.5], [8.6, -0.6, 1], [0, 1.6], [-8.6, -0.6, 1], [-14.6, -8.5], [-16.6, -20], [-16, -33], [-10.5, -42]], C.skin)
    },
  },
  fringe: {
    bone: 'head', z: 64, box: [-8, -37, 22, -24],
    draw(g) { g.cut([[-4, -34, 1], [8, -35], [17, -33.5], [19, -28, 1], [12, -28.6], [6, -30.6], [0, -30, 1]], C.hair, { shadow: false }) },
  },
  face: { bone: 'face', z: 66, box: [-12, -27, 12, -7], shadow: false, when: (p) => !p.blink, draw: face(false) },
  faceBlink: { bone: 'face', z: 66, box: [-12, -27, 12, -7], shadow: false, when: (p) => !!p.blink, draw: face(true) },
  hat: {
    bone: 'head', z: 68, box: [-22, -55, 22, -30],
    draw(g) {
      // a plain watch cap, the cuff turned up once
      g.cut([[-17.6, -36, 1], [-17, -44], [-10, -50.5], [0, -52], [10, -50.5], [17, -44], [17.6, -36, 1]], C.hat)
      g.cut([[-18.6, -33, 1], [18.6, -33, 1], [18.8, -40, 1], [-18.8, -40, 1]], C.cuff)
      for (let x = -15; x <= 15; x += 5) g.line([[x, -34.2], [x, -38.8]], { colour: dark(C.cuff, 0.35), width: 0.8 })
    },
  },
  upper: limb({ bone: 'upper', z: 80, len: 31, w0: 8, w1: 7, fill: C.coat, ...DOTS }),
  fore: limb({ bone: 'fore', z: 82, len: 29, w0: 7, w1: 6.2, fill: C.coat, ...DOTS,
    extra: (g) => g.cut([[-6.8, 24], [6.8, 24], [6.6, 30.5], [-6.6, 30.5]], C.hood, { shadow: false, n: 2 }) }),
  ...hands(C.skin, { size: 1.04 }),
}

// wind cups on a stick. origin: the grip. `turn` is how far round the cups have gone.
const cups = (turn) => ({
  z: 84, box: [-22, -48, 22, 14],
  draw(g) {
    g.cut(box(-1.5, -38, 1.5, 12), C.wood)
    const xs = turn ? [-8.5, 8.5] : [-15, 15]
    g.cut(box(xs[0], -40.7, xs[1], -39.3), C.wood, { shadow: false })
    // each cup is half a ball, open to one side
    for (const x of xs) {
      const s = Math.sign(x) * (turn ? -1 : 1)
      g.cut(Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + (i / 8) * Math.PI; return [x + s * Math.cos(a) * (turn ? 3.4 : 5), -40 + Math.sin(a) * 5] }), C.cup, { raw: true })
    }
    g.cut(oval(0, -40, turn ? 4.6 : 2.4, turn ? 4.8 : 2.4, 12), turn ? C.cup : C.wood, { raw: true })
  },
})

const sheetOf = (w, hgt, fill, lines) => ({
  z: 84, box: [-w / 2 - 2, -hgt / 2 - 2, w / 2 + 2, hgt / 2 + 2],
  draw(g) {
    g.cut(box(-w / 2, -hgt / 2, w / 2, hgt / 2), fill, { edge: 0.45 })
    lines?.(g)
  },
})

const props = {
  cups: cups(0),
  cups2: cups(1),
  // the log board: a page clipped to a board. origin: its middle
  board: {
    z: 84, box: [-13, -17, 13, 17],
    draw(g) {
      g.cut(box(-11, -14.5, 11, 14.5), C.wood)
      g.cut(box(-8.6, -10.5, 8.6, 12), C.page, { shadow: false, edge: 0.4 })
      for (const y of [-6, -2, 2, 6]) g.line([[-6, y], [6, y]], { colour: '#5d6070', width: 0.75 })
      g.cut(box(-4, -15.6, 4, -11.4), '#5d6070', { shadow: false })
    },
  },
  // one page of the log, torn out down its left side. origin: its middle
  page: sheetOf(20, 26, C.page, (g) => {
    g.line([[-3, -10], [-3, 10]], { colour: '#93285c', width: 0.7 })
    for (const y of [-8, -4, 0, 4, 8]) g.line([[-8, y], [8, y]], { colour: '#5d6070', width: 0.7 })
  }),
  // the tracing sheet that covers a kite
  sheet: sheetOf(46, 34, TRACING),
}

const L = (t, bend = 1, turn = 0) => reach(dims, 'L', t, bend, turn)
const R = (t, bend = 1, turn = 0) => reach(dims, 'R', t, bend, turn)
const BOARD = { id: 'board', bone: 'handL', at: [3, 0], upright: true, rot: -8, z: 83 }
const HUG = { armL: L([-13, -18]), hands: { L: 'grip' }, props: [BOARD] }                    // the board held to his chest
const CUPS = (id = 'cups') => ({ id, bone: 'handR', at: [0, 5], upright: true, z: 85 })

// His head is never quite straight: he is always half looking at the weather.
const poses = {
  wait: { ...HUG, armR: [6, 8, 0], hands: { L: 'grip', R: 'grip' }, props: [BOARD, CUPS()], look: [0.7, -0.55], head: 7, root: [1, 0] },
  notice: { ...HUG, armR: [6, 8, 0], hands: { L: 'grip', R: 'grip' }, props: [BOARD, CUPS()], look: [0, -0.1], head: 8 },
  speak: { ...HUG, armR: R([42, -18], -1, 8), hands: { L: 'grip', R: 'open' }, look: [0, 0], head: 6 },
  show: { armL: [6, 8, 0], armR: R([52, -24], -1), hands: { R: 'grip' }, props: [{ id: 'board', bone: 'handR', at: [2, -4], upright: true, rot: 6, z: 85, scale: 1.25 }], look: [0.2, 0], head: 6, torso: 1 },
  sky: { ...HUG, armR: [6, 8, 0], hands: { L: 'grip', R: 'grip' }, props: [BOARD, CUPS()], look: [0.3, -1], head: -10, torso: -3.6, root: [2, 0] },
  fly: { ...HUG, armR: R([50, -20], -1), hands: { L: 'grip', R: 'grip' }, look: [0.55, -1], head: -6, torso: -1.5 },
  point: { ...HUG, head: 6 },
  hand: { armL: L([-14, -20]), armR: R([14, -20]), head: 5 },
  down: { armL: [6, 8, 0], armR: [6, 8, 0], look: [0.4, 0.3], head: 5, props: [{ id: 'board', bone: 'ground', at: [36, -14], rot: 14, z: 23 }, { id: 'cups', bone: 'ground', at: [-34, -12], z: 23 }] },
  // holding the tracing sheet, before it goes over a kite or after it comes off
  sheet: { armL: L([-26, -24]), armR: R([26, -24]), hands: { L: 'grip', R: 'grip' }, props: [{ id: 'sheet', bone: 'torso', at: [0, -24], upright: true, z: 84 }], look: [0, 0.3], head: 5 },
}

// At work he holds the cups up to the wind and watches them go round, then looks at his board.
const loops = {
  work: {
    base: { ...HUG, armR: R([48, -50], -1), hands: { L: 'grip', R: 'grip' }, look: [0.8, -0.75], head: 8 },
    frames: [{ props: [BOARD, CUPS('cups')] }, { props: [BOARD, CUPS('cups2')] }],
    hold: 2, rest: { props: [BOARD, CUPS('cups')], look: [-0.6, 0.9], head: 3 },
  },
}

export default {
  id: 'forecaster', dims, pieces, props, poses, loops, gift: 'page',
  giftAt: { bone: 'torso', at: [0, -25], scale: 1.25 },
  bust: { cx: 0, top: -203, h: 76 },
}
