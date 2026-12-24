// The radio operator: a heavy man past seventy, at home in his chair. Headphones, cardigan, no hurry.
// His print is the check on the cardigan. His things are the headphones, the pencil and the pad of message slips.

import { blendHex, box, oval } from './cut.js'
import { ground, hands, limb, shoe } from './parts.js'
import { reach } from './rig.js'

const C = {
  skin: '#b9835a', hair: '#dcd7cb', band: '#3a3f55', cup: '#b4533f', cardi: '#8ba65b', shirt: '#f3ead6',
  legs: '#6b5148', shoe: '#40332f', wood: '#a9774c', page: '#f6efe0', mug: '#f3ead6', book: '#5d66a8', pencil: '#d9a441',
}
const dark = (c, t = 0.3) => blendHex(c, '#262a3d', t)
const CHECK = { print: 'check', gap: 7.5, printColour: '#5f7a3c', printWidth: 1 }

const dims = {
  hip: 63.5, hipX: 12, stance: 15, ankle: 6, thigh: 31, shin: 27,
  waist: [0, -18], shoulder: [26, -39], neck: [0, -44], upper: 27, fore: 25, palm: 6.5,
  headC: [0, -20], look: [3, 3], headScale: 1.1,
}

function face(blink) {
  return (g) => {
    g.cut([[-2.6, -19], [3.8, -11.4], [0, -8.2], [-4.2, -11.2]], dark(C.skin, 0.2), { edge: false, shadow: false })
    const crease = dark(C.skin, 0.34)
    for (const x of [-8, 8]) {
      const s = Math.sign(x)
      if (blink) g.line([[x - 2, -19], [x + 2, -19]], { width: 1.3, colour: '#1b1a22', alpha: 1 })
      else g.dot(x, -19, 1.75, '#1b1a22')
      // creases at the corner of each eye
      g.line([[x + s * 4.4, -19.6], [x + s * 7, -21]], { colour: crease, width: 0.75 })
      g.line([[x + s * 4.4, -18.4], [x + s * 7.2, -17.6]], { colour: crease, width: 0.75 })
    }
  }
}

const pieces = {
  ground: ground(44),
  hairBack: {
    bone: 'head', z: 10, box: [-27, -42, 27, -8],
    draw(g) { g.cut([[-23.5, -12], [-25, -24], [-20, -35], [-14, -30], [14, -30], [20, -35], [25, -24], [23.5, -12]], C.hair) },
  },
  chair: {
    bone: 'ground', z: 5, box: [-44, -134, 44, 2], when: (p) => !!p.seat,
    draw(g) {
      for (const s of [-1, 1]) g.cut(box(s * 36 - 2.8, -124, s * 36 + 2.8, 0), C.wood)
      g.cut([[-40, -116, 1], [-38, -127], [0, -131], [38, -127], [40, -116, 1]], C.wood)
      for (const x of [-18, 0, 18]) g.cut(box(x - 2, -117, x + 2, -48), dark(C.wood, 0.1), { shadow: false })
      g.cut(box(-41, -48, 41, -41), C.wood)
      for (const s of [-1, 1]) g.cut(box(s * 37 - 2.6, -41, s * 37 + 2.6, 0), dark(C.wood, 0.12), { shadow: false })
    },
  },
  thigh: limb({ bone: 'thigh', z: 46, len: 31, w0: 9.4, w1: 8, fill: C.legs, pin: false }),
  shin: limb({ bone: 'shin', z: 21, len: 27, w0: 8, w1: 6.8, fill: C.legs, pin: false }),
  foot: shoe({ fill: C.shoe, len: 15 }),
  lap: {
    bone: 'pelvis', z: 30, box: [-32, -24, 32, 16],
    draw(g) { g.cut([[-27, -21, 1], [27, -21, 1], [29, 0], [26, 12], [-26, 12], [-29, 0]], C.legs) },
  },
  torso: {
    bone: 'torso', z: 40, box: [-37, -52, 37, 9],
    draw(g) {
      g.cut(box(-6, -50, 6, -40), C.skin, { shadow: false })
      g.cut([[-30, 6, 1], [-34, -10], [-31, -28], [-22, -41], [-8, -45.5], [8, -45.5], [22, -41], [31, -28], [34, -10], [30, 6, 1]], C.cardi, CHECK)
      g.cut([[-7.5, -46, 1], [7.5, -46, 1], [5, 6, 1], [-5, 6, 1]], C.shirt, { shadow: false })
      g.cut([[-7.5, -46, 1], [0, -36, 1], [-11, -40, 1]], C.shirt, { shadow: false })
      g.cut([[7.5, -46, 1], [0, -36, 1], [11, -40, 1]], C.shirt, { shadow: false })
      for (const y of [-26, -14, -2]) g.dot(0, y, 1.1, dark(C.shirt, 0.45), { far: true })
    },
  },
  head: {
    bone: 'head', z: 62, box: [-27, -44, 27, 6],
    draw(g) {
      for (const s of [-1, 1]) g.cut(oval(s * 20.6, -17, 3.6, 5.6, 12), C.skin, { raw: true })
      // a soft jaw, wider at the jowl than at the temple
      g.cut([[0, -41], [12, -38.5], [18.6, -29], [20, -17], [21, -7], [14.5, 1.4], [0, 3.4], [-14.5, 1.4], [-21, -7], [-20, -17], [-18.6, -29], [-12, -38.5]], C.skin)
      // thin white hair at the sides and over the ears, and a few strands across the top
      for (const s of [-1, 1]) g.cut([[s * 20.6, -33, 1], [s * 13.4, -34.5], [s * 14.6, -26], [s * 15.6, -15], [s * 20.6, -9, 1]], C.hair, { shadow: false })
      for (const x of [-6, 0, 6]) g.line([[x - 1.5, -40], [x + 1.5, -35.5]], { colour: C.hair, width: 0.9, alpha: 1 })
    },
  },
  face: { bone: 'face', z: 66, box: [-17, -26, 17, -6], shadow: false, when: (p) => !p.blink, draw: face(false) },
  faceBlink: { bone: 'face', z: 66, box: [-17, -26, 17, -6], shadow: false, when: (p) => !!p.blink, draw: face(true) },
  phones: {
    bone: 'head', z: 68, box: [-30, -49, 30, -6],
    draw(g) {
      const arc = (r) => Array.from({ length: 13 }, (_, i) => { const a = Math.PI + (i / 12) * Math.PI; return [Math.cos(a) * r, -19 + Math.sin(a) * (r + 2.6)] })
      g.cut([...arc(24.4), ...arc(20.6).reverse()], C.band, { raw: true })
      for (const s of [-1, 1]) {
        g.cut(oval(s * 23, -17, 5.8, 8.8, 16), C.cup, { raw: true })
        g.line(oval(s * 23, -17, 2.9, 5.4, 12), { colour: C.shirt, width: 1, closed: true, far: true })
      }
    },
  },
  upper: limb({ bone: 'upper', z: 80, len: 27, w0: 9.6, w1: 8.4, fill: C.cardi, ...CHECK }),
  fore: limb({ bone: 'fore', z: 82, len: 25, w0: 8.4, w1: 7.2, fill: C.cardi, ...CHECK,
    extra: (g) => g.cut([[-7.4, 21], [7.4, 21], [7.2, 27.5], [-7.2, 27.5]], dark(C.cardi, 0.18), { shadow: false, n: 2 }) }),
  ...hands(C.skin, { size: 1.16 }),
}

const props = {
  // a pad of message slips. origin: its middle
  slips: {
    z: 84, box: [-12, -15, 12, 15],
    draw(g) {
      g.cut(box(-8.4, -10.4, 10.4, 13.4), dark(C.page, 0.12), { edge: 0.4 })
      g.cut(box(-9.6, -12, 9.6, 12), C.page, { edge: 0.45, shadow: false })
      g.cut(box(-9.6, -12, 9.6, -7.4), C.cup, { shadow: false })
      for (const y of [-3, 1, 5]) g.line([[-6.4, y], [6.4, y]], { colour: '#5d6070', width: 0.7 })
    },
  },
  // the log book
  book: {
    z: 84, box: [-14, -18, 14, 18],
    draw(g) {
      g.cut(box(-10.6, -13.6, 12.6, 15.6), C.page, { edge: 0.4 })
      g.cut(box(-12, -15, 11, 14), C.book, { shadow: false })
      g.cut(box(-12, -15, -8, 14), dark(C.book, 0.25), { shadow: false, edge: false })
      g.cut(box(-4.5, -9, 7.5, -1), C.page, { shadow: false, edge: 0.4 })
      g.line([[-2.4, -5], [5.4, -5]], { colour: '#5d6070', width: 0.7 })
    },
  },
  pencil: {
    z: 87, box: [-3, -16, 3, 12],
    draw(g) {
      g.cut(box(-1.5, -14, 1.5, 6), C.pencil, { edge: 0.5 })
      g.cut([[-1.5, 6, 1], [1.5, 6, 1], [0, 10, 1]], '#3a3340', { edge: false, shadow: false })
    },
  },
  mug: {
    z: 85, box: [-11, -9, 13, 10],
    draw(g) {
      g.line(oval(8.4, 0.6, 3.4, 4.2, 12), { colour: C.mug, width: 2, closed: true, far: true, alpha: 1 })
      g.cut(box(-7.4, -6.6, 7.4, 7.6), C.mug)
      g.line([[-7.2, -5.2], [7.2, -5.2]], { colour: C.book, width: 1.5, far: true })
    },
  },
}

const L = (t, bend = 1, turn = 0) => reach(dims, 'L', t, bend, turn)
const R = (t, bend = 1, turn = 0) => reach(dims, 'R', t, bend, turn)
const EAR = L([-33, -50], -1)                                          // a hand on the left earpiece
const KNEE_L = L([-20, 8], 1), KNEE_R = R([20, 8], 1)
const PAD = { id: 'slips', bone: 'pelvis', at: [10, -1], rot: 10, z: 60 }
const PENCIL = { id: 'pencil', bone: 'handR', at: [0, 6], rot: -20, z: 87 }

// He sits. The chair is drawn with him; the desk and the set belong to the hut.
// He is bent a little toward the set, as a man is who has sat at it for forty years.
const base = { root: [0, 22], thigh: 0.5, footL: [-6, 0], footR: [6, 0], seat: true, torso: 3.6, head: 3 }

const poses = {
  wait: { armL: KNEE_L, armR: R([19, -16], 1), hands: { R: 'grip' }, props: [{ id: 'mug', bone: 'handR', at: [0, 5], upright: true, z: 85 }], look: [0.7, 0.2], head: 5 },
  notice: { armL: KNEE_L, armR: R([15, -5], 1), hands: { R: 'grip' }, props: [PAD, PENCIL], look: [0, -0.1], head: -4 },
  speak: { armL: KNEE_L, armR: R([44, -12], -1, 8), hands: { R: 'open' }, props: [PAD], look: [0, 0], head: 4 },
  show: { armL: KNEE_L, armR: R([60, -34], -1), hands: { R: 'open' }, props: [PAD], look: [0.9, 0], head: 4 },
  sky: { root: [0, 22], armL: EAR, armR: KNEE_R, props: [PAD], look: [0.3, -1], head: -10, torso: -3.2 },
  point: { armL: KNEE_L, props: [PAD] },
  hand: { armL: L([-16, -5]), armR: R([16, -5]), head: 2 },
  down: { armL: KNEE_L, armR: KNEE_R, props: [PAD], look: [0.4, 0.3], head: 2 },
  fly: { root: [0, 0], thigh: 1, footL: [0, 0], footR: [0, 0], seat: false, torso: 2.5, armL: [8, 10, 0], armR: R([50, -24], -1), hands: { R: 'grip' }, look: [0.55, -1], head: -5 },
}

// At work he listens with a hand to one ear and takes it down on the pad, a few words at a time.
const loops = {
  work: {
    base: { armL: EAR, hands: { R: 'grip' }, look: [0.25, 0.9], head: 3 },
    frames: [[13, -6], [15, -5], [17, -6], [19, -5]].map((t) => ({ armR: R(t, 1), props: [PAD, PENCIL] })),
    hold: 3, rest: { armR: R([20, -9], 1), props: [PAD, PENCIL], look: [0.5, -0.3] },
  },
}

export default {
  id: 'operator', dims, pieces, props, poses, loops, base, gift: 'slips', empty: { armL: KNEE_L, armR: KNEE_R },
  giftAt: { slips: { bone: 'torso', at: [0, -7], scale: 1.4 }, book: { bone: 'torso', at: [0, -8], scale: 1.25 } },
  bust: { cx: 0, top: -160, h: 88 },
}
