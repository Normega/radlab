// The bell-keeper: a tall, spare woman of about forty. Hair tied up in a knot, a work shirt with the sleeves rolled.
// Her print is the fine stripe in the shirt. Her things are the hand bell and the cloth she keeps it bright with.

import { blendHex, box, oval } from './cut.js'
import { ground, hands, limb, shoe } from './parts.js'
import { reach } from './rig.js'

const C = {
  skin: '#8f6040', hair: '#2f2826', shirt: '#c9725c', stripe: '#a9543f', belt: '#3b302d', legs: '#5d7148',
  boot: '#3b302d', brass: '#dcab45', wood: '#8a5a3c', cloth: '#f3d894',
}
const dark = (c, t = 0.3) => blendHex(c, '#262a3d', t)

const SHIRT = { print: 'pin', gap: 3.6, printColour: C.stripe, printWidth: 0.7 }

const dims = {
  hip: 81.5, hipX: 8, stance: 10, ankle: 7, thigh: 39, shin: 36,
  waist: [0, -14], shoulder: [19, -47], neck: [0, -59], upper: 31, fore: 29, palm: 6,
  tuft: [0, -40], headC: [0, -21], look: [2.6, 2.8], headScale: 1.04,
  wind: { tuft: 0.25 },
}

function face(blink) {
  return (g) => {
    g.cut([[-1.2, -18.5], [2.4, -12.4], [-0.3, -10.8], [-2.4, -13]], dark(C.skin, 0.2), { edge: false, shadow: false })
    for (const x of [-7.2, 7.2]) {
      if (blink) g.line([[x - 2, -19.6], [x + 2, -19.6]], { width: 1.3, colour: '#1b1a22', alpha: 1 })
      else g.dot(x, -19.8, 1.85, '#1b1a22')
    }
  }
}

const pieces = {
  ground: ground(27),
  hairBack: {
    bone: 'head', z: 10, box: [-21, -46, 21, -4],
    draw(g) { g.cut(oval(0, -24, 18.6, 20, 22), C.hair, { raw: true }) },
  },
  thigh: limb({ bone: 'thigh', z: 20, len: 39, w0: 7, w1: 6.2, fill: C.legs, pin: false }),
  shin: limb({ bone: 'shin', z: 21, len: 36, w0: 6.2, w1: 5.4, fill: C.legs, pin: false,
    extra: (g) => g.cut([[-6.4, 15, 1], [6.4, 15, 1], [5.8, 36], [4, 40], [-4, 40], [-5.8, 36]], C.boot, { shadow: false }) }),
  foot: shoe({ fill: C.boot, len: 15 }),
  torso: {
    bone: 'torso', z: 40, box: [-22, -66, 22, 6],
    draw(g) {
      g.cut(box(-4.6, -64, 4.6, -50), C.skin, { shadow: false })
      g.cut([[-14, 3, 1], [-14.5, -18], [-18, -38], [-16, -49], [-7, -54.5], [0, -50], [7, -54.5], [16, -49], [18, -38], [14.5, -18], [14, 3, 1]], C.shirt, SHIRT)
      // an open collar and a row of buttons
      for (const s of [-1, 1]) g.cut([[s * 1, -50.5, 1], [s * 8.4, -55.5, 1], [s * 9.4, -47, 1], [s * 4, -43.5, 1]], dark(C.shirt, 0.14), { shadow: false })
      g.line([[0, -44], [0, 3]], { colour: dark(C.shirt, 0.4), width: 0.9 })
      for (const y of [-38, -27, -16, -5]) g.dot(1.9, y, 0.95, '#f1e9d6', { far: true })
      g.cut(box(5.4, -36, 12.4, -27.5), dark(C.shirt, 0.1), { shadow: false })
    },
  },
  hips: {
    bone: 'pelvis', z: 44, box: [-18, -22, 18, 14],
    draw(g) {
      g.cut([[-14, -19, 1], [14, -19, 1], [15.5, 0], [14.5, 11, 1], [-14.5, 11, 1], [-15.5, 0]], C.legs)
      g.cut(box(-14.2, -19, 14.2, -14.6), C.belt, { shadow: false })
      g.cut(box(-2.6, -19.6, 2.6, -14), C.brass, { shadow: false })
      g.line([[0, -14], [0, 2]], { colour: dark(C.legs, 0.4), width: 0.9 })
    },
  },
  head: {
    bone: 'head', z: 62, box: [-22, -45, 22, 3],
    draw(g) {
      for (const s of [-1, 1]) {
        g.cut(oval(s * 16.8, -17.5, 2.8, 4.4, 12), C.skin, { raw: true })
        g.dot(s * 17.4, -13.6, 1.25, C.brass, { far: true })
      }
      g.cut([[0, -41], [10.5, -39], [16, -30], [16.8, -18], [14, -7.5], [7, -1], [0, 0.6], [-7, -1], [-14, -7.5], [-16.8, -18], [-16, -30], [-10.5, -39]], C.skin)
    },
  },
  hair: {
    bone: 'head', z: 64, box: [-20, -46, 20, -24],
    draw(g) {
      g.cut([[-17.2, -26, 1], [-16, -37], [-8, -43], [0, -44.5], [8, -43], [16, -37], [17.2, -26, 1], [12, -33], [0, -35.5], [-12, -33]], C.hair, { shadow: false })
    },
  },
  knot: {
    bone: 'tuft', z: 9, box: [-12, -20, 12, 4],
    draw(g) { g.cut(oval(0, -8.5, 9, 8.6, 18), C.hair, { raw: true }) },
  },
  face: { bone: 'face', z: 66, box: [-12, -26, 12, -7], shadow: false, when: (p) => !p.blink, draw: face(false) },
  faceBlink: { bone: 'face', z: 66, box: [-12, -26, 12, -7], shadow: false, when: (p) => !!p.blink, draw: face(true) },
  upper: limb({ bone: 'upper', z: 80, len: 31, w0: 6.8, w1: 6, fill: C.shirt, ...SHIRT }),
  fore: limb({ bone: 'fore', z: 82, len: 29, w0: 5.6, w1: 4.7, fill: C.skin,
    extra: (g) => g.cut([[-6.8, -5.5], [6.8, -5.5], [6.6, 4.5], [-6.6, 4.5]], dark(C.shirt, 0.16), { shadow: false, n: 2 }) }),
  ...hands(C.skin, { size: 1.0 }),
}

const props = {
  // the low hand bell, held by its handle. origin: the middle of the handle
  bell: {
    z: 84, box: [-14, -10, 14, 28],
    draw(g) {
      g.cut(oval(0, 23.4, 2.4, 2.4, 10), dark(C.brass, 0.45), { raw: true, shadow: false })
      g.cut(box(-2.4, -8, 2.4, 6), C.wood)
      g.cut([[-3.2, 4, 1], [3.2, 4, 1], [6.2, 11], [9, 18], [12.5, 22.5, 1], [-12.5, 22.5, 1], [-9, 18], [-6.2, 11]], C.brass)
      g.line([[-9.6, 18.6], [9.6, 18.6]], { colour: dark(C.brass, 0.4), width: 0.9 })
    },
  },
  cloth: {
    z: 87, box: [-9, -7, 9, 11],
    draw(g) { g.cut([[-6, -4], [1, -5.5], [6.5, -2], [5.5, 4], [7, 8.5, 1], [0, 6], [-4.5, 9, 1], [-6.5, 3]], C.cloth) },
  },
}

const L = (t, bend = 1, turn = 0) => reach(dims, 'L', t, bend, turn)
const R = (t, bend = 1, turn = 0) => reach(dims, 'R', t, bend, turn)
const BELL_L = { id: 'bell', bone: 'handL', at: [0, 6], upright: true, z: 85, scale: 1.12 }
const SIDE = { armL: [5, 6, 0], hands: { L: 'grip' }, props: [BELL_L] }
const CLOTH = { id: 'cloth', bone: 'handR', at: [0, 7], z: 87 }

// She stands straight and moves little. Nothing she does is a flourish.
const poses = {
  wait: { ...SIDE, armR: [5, 6, 0], look: [0.8, 0.1], head: 1 },
  notice: { ...SIDE, armR: [8, 12, 0], hands: { L: 'grip', R: 'grip' }, props: [BELL_L, CLOTH], look: [0, -0.1], head: -2 },
  speak: { ...SIDE, armR: R([30, -8], -1, 6), hands: { L: 'grip', R: 'open' }, look: [0, 0], head: 1 },
  show: { ...SIDE, armR: R([68, -40], -1), hands: { L: 'grip', R: 'open' }, look: [0.9, 0], head: 2, torso: 1 },
  sky: { ...SIDE, armR: [9, 8, 0], look: [0.35, -1], head: -10, torso: -3.6, root: [2, 0] },
  fly: { ...SIDE, armR: R([42, -30], -1), hands: { L: 'grip', R: 'grip' }, look: [0.55, -1], head: -5, torso: -1.5 },
  point: { ...SIDE },
  hand: { armL: L([-13, -16]), armR: R([13, -16]) },
  down: { armL: [5, 6, 0], armR: [5, 6, 0], look: [0.4, 0.3], props: [{ id: 'bell', bone: 'ground', at: [31, -25.4], z: 23, scale: 1.12 }] },
  // one stroke of the bell, for a screen to fire when the plan rings. It is never on a clock of its own.
  ring: { armL: L([-30, -22], -1), hands: { L: 'grip' }, props: [{ ...BELL_L, upright: false, rot: 16 }], armR: [5, 6, 0], look: [0.3, 0], head: 0 },
}

// At work she rubs the bell bright: short strokes, a look, more strokes.
const loops = {
  work: {
    base: { armL: L([-9, -14]), hands: { L: 'grip', R: 'grip' }, props: [BELL_L, CLOTH], look: [-0.4, 0.9], head: -1 },
    frames: [[-4, -3], [3, -1], [-2, 1], [4, -4]].map((t) => ({ armR: R(t) })),
    hold: 2, rest: { armR: R([12, -2]) },
  },
}

export default {
  id: 'bellkeeper', dims, pieces, props, poses, loops, gift: 'bell',
  giftAt: { bone: 'torso', at: [0, -22], scale: 1.3 },
  bust: { cx: 0, top: -213, h: 76 },
}
