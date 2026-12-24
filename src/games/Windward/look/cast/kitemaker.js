// The kite-maker: a broad woman near sixty. Cloth cap, spectacles, apron, pink scarf.
// Her print is the hatch on the cap. Her things are the spool and the kite.

import { blendHex, box, oval } from './cut.js'
import { ground, hands, limb, shoe } from './parts.js'
import { reach } from './rig.js'

const C = {
  skin: '#d3a274', hair: '#d9d4c8', cap: '#cf9b3f', coat: '#44608f', apron: '#efe3c6', pocket: '#e2d2ab',
  scarf: '#e77fa3', legs: '#2f3554', shoe: '#2b2832', wood: '#c58d4e', thread: '#f4bccd', kite: '#e3ac3f',
}
const dark = (c, t = 0.3) => blendHex(c, '#262a3d', t)

const dims = {
  hip: 61, hipX: 11, stance: 14, ankle: 6, thigh: 30, shin: 26,
  waist: [0, -20], shoulder: [27, -40], neck: [0, -46], upper: 27, fore: 25, palm: 6,
  apron: [0, -35], tail: [-9, -41], headC: [0, -21], look: [3.2, 3.2], headScale: 1.14,
}

function face(blink) {
  return (g) => {
    g.cut([[-1.6, -19.5], [2.8, -13.6], [-0.4, -11.6], [-3, -14]], dark(C.skin, 0.16), { edge: false, shadow: false })
    g.dot(-13, -10.5, 3.9, '#e77fa3', { alpha: 0.42 })
    g.dot(13, -10.5, 3.9, '#e77fa3', { alpha: 0.42 })
    for (const x of [-8.7, 8.7]) {
      g.cut(oval(x, -21, 6.5, 6.5, 20), '#fbf6ea', { raw: true, edge: false, shadow: false, alpha: 0.32 })
      g.line(oval(x, -21, 6.5, 6.5, 20), { width: 1.35, closed: true, alpha: 1 })
      if (blink) g.line([[x - 2, -20.4], [x + 2, -20.4]], { width: 1.2 })
      else g.dot(x, -20.6, 1.65)
    }
    g.line([[-2.3, -21.6], [0, -22.6], [2.3, -21.6]], { width: 1.2 })
    g.line([[-15.1, -21.8], [-19.6, -22.8]], { width: 1.1 })
    g.line([[15.1, -21.8], [19.6, -22.8]], { width: 1.1 })
  }
}

const pieces = {
  ground: ground(40),
  hairBack: {
    bone: 'head', z: 10, box: [-30, -46, 30, 2],
    draw(g) {
      // grey curls to the jaw, either side
      g.cut([[0, -44], [16, -42], [24, -34], [28, -24], [26, -17], [28, -10], [24, -3], [17, -2], [14, -8],
        [-14, -8], [-17, -2], [-24, -3], [-28, -10], [-26, -17], [-28, -24], [-24, -34], [-16, -42]], C.hair)
    },
  },
  thigh: limb({ bone: 'thigh', z: 20, len: 30, w0: 8, w1: 7, fill: C.legs, pin: false }),
  shin: limb({ bone: 'shin', z: 21, len: 26, w0: 7, w1: 6.2, fill: C.legs, pin: false }),
  foot: shoe({ fill: C.shoe, len: 15 }),
  coat: {
    bone: 'pelvis', z: 30, box: [-47, -27, 47, 28],
    draw(g) {
      g.cut([[-32, -23, 1], [32, -23, 1], [37, -6], [42, 12], [45, 24, 1], [-45, 24, 1], [-42, 12], [-37, -6]], C.coat)
      g.line([[-43.5, 20.5], [43.5, 20.5]], { colour: dark(C.coat, 0.35), width: 1 })
    },
  },
  torso: {
    bone: 'torso', z: 40, box: [-36, -50, 36, 8],
    draw(g) {
      g.cut([[-33, 5, 1], [-33.5, -16], [-31, -33], [-23, -43], [-9, -47], [9, -47], [23, -43], [31, -33], [33.5, -16], [33, 5, 1]], C.coat)
    },
  },
  apron: {
    bone: 'apron', z: 50, box: [-31, -14, 31, 80],
    draw(g) {
      g.line([[-11, 0], [-8, -11]], { colour: C.apron, width: 3, far: true, alpha: 1 })
      g.line([[11, 0], [8, -11]], { colour: C.apron, width: 3, far: true, alpha: 1 })
      g.cut([[-12.5, -1, 1], [12.5, -1, 1], [14, 22], [25, 30], [27, 52], [28.5, 76, 1], [-28.5, 76, 1], [-27, 52], [-25, 30], [-14, 22]], C.apron)
      g.line([[-22, 31.5], [22, 31.5]], { colour: dark(C.apron, 0.4), width: 0.9, dash: [2.4, 2.2] })
      // pencil and scissors stand in the pocket
      g.cut(box(1.5, 29, 4.3, 46), '#d9a441', { edge: 0.5, shadow: false })
      g.cut([[1.5, 29, 1], [4.3, 29, 1], [2.9, 25.4, 1]], '#3a3340', { edge: false, shadow: false })
      g.line(oval(10, 37.4, 2.3, 2.9, 12), { colour: '#93285c', width: 1.3, closed: true, far: true, alpha: 1 })
      g.line(oval(14.2, 38.6, 2.3, 2.9, 12), { colour: '#93285c', width: 1.3, closed: true, far: true, alpha: 1 })
      g.cut(box(-3, 41, 18, 59), C.pocket, { shadow: false })
      g.line([[-0.8, 43.2], [15.8, 43.2], [15.8, 56.8], [-0.8, 56.8]], { colour: dark(C.pocket, 0.5), width: 0.9, dash: [2.2, 2], closed: true })
    },
  },
  tail: {
    bone: 'tail', z: 55, box: [-9, -4, 9, 36],
    draw(g) {
      g.cut([[-5.2, -2, 1], [5.2, -2, 1], [6.6, 27, 1], [4.4, 31.5, 1], [2.2, 27.5, 1], [0, 31.5, 1], [-2.2, 27.5, 1], [-4.4, 31.5, 1], [-6.6, 27, 1]], C.scarf)
      g.line([[-6, 22.5], [6, 22.5]], { colour: C.thread, width: 1.4 })
    },
  },
  scarf: {
    bone: 'torso', z: 58, box: [-21, -57, 21, -31],
    draw(g) {
      g.cut([[-18.5, -44], [-14, -51.5], [0, -54], [14, -51.5], [18.5, -44], [14, -37.5], [0, -35.5], [-14, -37.5]], C.scarf)
      g.line([[-12, -42], [-3, -39.6], [7, -40.4]], { colour: dark(C.scarf, 0.28), width: 0.9 })
      g.cut(oval(-9, -41.5, 5.4, 4.6, 14), C.scarf, { raw: true })
    },
  },
  head: {
    bone: 'head', z: 62, box: [-26, -46, 26, 3],
    draw(g) {
      g.cut(oval(-20.8, -18.5, 3.2, 4.8, 12), C.skin, { raw: true })
      g.cut(oval(20.8, -18.5, 3.2, 4.8, 12), C.skin, { raw: true })
      g.cut([[0, -42.5], [13, -40], [19.6, -30], [20.6, -18], [17.5, -7.5], [9, -1], [0, 0.6], [-9, -1], [-17.5, -7.5], [-20.6, -18], [-19.6, -30], [-13, -40]], C.skin)
    },
  },
  hair: {
    bone: 'head', z: 64, box: [-26, -40, 26, -18],
    draw(g) {
      for (const s of [-1, 1]) g.cut([[s * 21.5, -35, 1], [s * 11, -36.5], [s * 14.5, -29], [s * 20, -23.5], [s * 22.6, -27]], C.hair, { shadow: false })
    },
  },
  face: { bone: 'face', z: 66, box: [-23, -31, 23, -4], shadow: false, when: (p) => !p.blink, draw: face(false) },
  faceBlink: { bone: 'face', z: 66, box: [-23, -31, 23, -4], shadow: false, when: (p) => !!p.blink, draw: face(true) },
  cap: {
    bone: 'head', z: 68, box: [-30, -57, 35, -24],
    draw(g) {
      // the crown sits wide and soft; the peak points the way she faces
      g.cut([[-25, -32.5, 1], [-27, -41], [-19, -50], [-2, -53.5], [15, -51], [26, -43.5], [26.5, -34, 1], [12, -31], [-10, -30.6]], C.cap, { print: 'hatch', gap: 4.2, printColour: dark(C.cap, 0.3), printWidth: 0.9 })
      g.cut([[-6, -33.6], [10, -36], [26, -35], [32.5, -31.4], [29, -28.2], [14, -27.6], [-2, -29.4]], dark(C.cap, 0.2))
      g.cut(oval(0, -53, 2.3, 1.7, 10), dark(C.cap, 0.2), { raw: true, shadow: false })
    },
  },
  upper: limb({ bone: 'upper', z: 80, len: 27, w0: 9.8, w1: 8.6, fill: C.coat }),
  fore: limb({ bone: 'fore', z: 82, len: 25, w0: 8.6, w1: 7.4, fill: C.coat,
    extra: (g) => g.line([[-7.2, 23.5], [7.2, 23.5]], { colour: dark(C.coat, 0.4), width: 1 }) }),
  ...hands(C.skin, { size: 1.12 }),
}

const props = {
  // a reel of kite line. origin: its middle
  spool: {
    z: 84, box: [-13, -14, 13, 14],
    draw(g) {
      g.cut(box(-7.6, -8, 7.6, 8), C.thread, { shadow: false })
      for (const y of [-4.6, -1.5, 1.6, 4.7]) g.line([[-7.4, y - 0.8], [7.4, y + 0.8]], { colour: dark(C.scarf, 0.1), width: 0.9 })
      g.cut([[-11.5, -12.5], [11.5, -12.5], [11.5, -8.4], [-11.5, -8.4]], C.wood, { n: 2 })
      g.cut([[-11.5, 8.4], [11.5, 8.4], [11.5, 12.5], [-11.5, 12.5]], C.wood, { n: 2 })
    },
  },
  // a small kite held by its foot. origin: the foot
  kite: {
    z: 84, box: [-13, -36, 13, 16],
    draw(g) {
      g.line([[0, 0], [2.6, 5], [-0.6, 9], [1.6, 13.4]], { colour: '#93285c', width: 0.9, far: true })
      g.cut([[0, 7, 1], [-3.6, 5, 1], [-3.6, 9.4, 1]], C.scarf, { shadow: false })
      g.cut([[0, 7, 1], [3.6, 5, 1], [3.6, 9.4, 1]], C.scarf, { shadow: false })
      g.cut([[0, 0, 1], [10.5, -19, 1], [0, -33, 1], [-10.5, -19, 1]], C.kite)
      g.cut([[0, 0, 1], [10.5, -19, 1], [0, -19, 1]], dark(C.kite, 0.12), { edge: false, shadow: false })
      g.line([[0, 0], [0, -33]], { width: 0.9 })
      g.line([[-10.5, -19], [10.5, -19]], { width: 0.9 })
    },
  },
}

const L = (t, bend = 1, turn = 0) => reach(dims, 'L', t, bend, turn)
const R = (t, bend = 1, turn = 0) => reach(dims, 'R', t, bend, turn)
const SPOOL_L = { id: 'spool', bone: 'handL', at: [0, 7], upright: true, z: 85, scale: 1.1 }
const HOLD = { armL: L([-15, -9]), hands: { L: 'grip' }, props: [SPOOL_L] }       // the spool held at her middle
const SIDE = { armL: [10, 14, 0], hands: { L: 'grip' }, props: [SPOOL_L] }        // the spool down at her side

// What she does differently from the shared poses. Her hands are never empty for long.
const poses = {
  wait: { ...SIDE, armR: [9, 14, 0], look: [0.75, 0.45], head: 3, root: [-1.5, 0] },
  notice: { ...HOLD, armR: R([13, -9]), look: [0, -0.1], head: -3 },
  speak: { ...SIDE, armR: R([45, -24], -1, 8), hands: { L: 'grip', R: 'open' }, look: [0, 0], head: 2 },
  show: { armL: [9, 12, 0], armR: R([57, -48], -1), hands: { R: 'grip' }, props: [{ id: 'kite', bone: 'handR', at: [0, 4], upright: true, z: 85 }], look: [0.55, -0.35], head: 3 },
  sky: { ...SIDE, armR: [9, 14, 0], look: [0.35, -1], head: -10, torso: -3.6, root: [2, 0] },
  fly: { ...HOLD, armR: R([53, -27], -1), hands: { L: 'grip', R: 'grip' }, look: [0.55, -1], head: -5, torso: -1.5 },
  point: { ...SIDE },
  hand: { armL: L([-17, -8]), armR: R([17, -8]) },
  down: { armL: [8, 10, 0], armR: [8, 10, 0], props: [{ id: 'spool', bone: 'ground', at: [46, -13.5], z: 23, scale: 1.1 }] },
}

// At work she winds line onto the spool: one hand holds it, the other goes round.
const loops = {
  work: {
    base: { ...HOLD, hands: { L: 'grip', R: 'grip' }, look: [-0.35, 0.9], head: -2, torso: -1 },
    frames: [[11, -17], [17, -12], [11, -6], [5, -12]].map((t) => ({ armR: R(t) })),
    hold: 2, rest: { armR: R([14, -8]) },
  },
}

export default {
  id: 'kitemaker', dims, pieces, props, poses, loops, gift: 'spool',
  giftAt: { bone: 'torso', at: [0, -9], scale: 1.45 },
  bust: { cx: 2, top: -186, h: 88 },
}
