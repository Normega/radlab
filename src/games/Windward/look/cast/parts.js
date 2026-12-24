// Pieces every teacher has: sleeves, legs, hands, shoes, the patch of shade at the feet.
// s is -1 for the left of the picture and 1 for the right.

import { blendHex, oval } from './cut.js'

// A limb hanging from its pin: w0 wide at the pin, w1 at the far end.
export const limbLine = (len, w0, w1) => [
  [-w0, 0], [-w0 * 0.72, -w0 * 0.78], [0, -w0 * 1.02], [w0 * 0.72, -w0 * 0.78], [w0, 0],
  [w1, len], [w1 * 0.72, len + w1 * 0.75], [0, len + w1], [-w1 * 0.72, len + w1 * 0.75], [-w1, len],
]

export function limb({ bone, z, len, w0, w1, fill, print, printColour, gap, pin = true, extra }) {
  return {
    bone, z, sides: ['L', 'R'],
    box: [-w0 - 2, -w0 - 3, w0 + 2, len + w1 + 3],
    draw(g, s) {
      g.cut(limbLine(len, w0, w1), fill, { print, printColour, gap })
      extra?.(g, s)
      if (pin) g.pin(0, 0)
    },
  }
}

// Three hands. Mittens with a thumb: nothing a hand does here is a sign.
export function hands(skin, { z = 86, size = 1 } = {}) {
  const k = size
  const dark = blendHex(skin, '#5a3a2a', 0.45)
  const mk = (hand, draw) => ({ bone: 'hand', z, sides: ['L', 'R'], hand, box: [-11 * k, -4 * k, 11 * k, 17 * k], draw })
  return {
    handRest: mk('rest', (g, s) => {
      g.cut(oval(-s * 5.2 * k, 4.6 * k, 2.7 * k, 3.6 * k, 10), skin, { raw: true })
      g.cut(oval(0, 6.4 * k, 5.9 * k, 7.4 * k, 18), skin, { raw: true })
    }),
    handOpen: mk('open', (g, s) => {
      g.cut([[-s * 4 * k, 2 * k], [-s * 9.6 * k, 0.5 * k], [-s * 10 * k, 3.6 * k], [-s * 4.5 * k, 7 * k]], skin)
      g.cut([[-5.6 * k, 0], [5.6 * k, 0], [6.6 * k, 8 * k], [5 * k, 14.4 * k], [0, 15.6 * k], [-5 * k, 14.4 * k], [-6.6 * k, 8 * k]], skin)
      g.line([[-2 * k, 10.5 * k], [-2.2 * k, 14.6 * k]], { colour: dark, width: 0.8 })
      g.line([[2 * k, 10.5 * k], [2.2 * k, 14.6 * k]], { colour: dark, width: 0.8 })
    }),
    handGrip: mk('grip', (g, s) => {
      g.cut(oval(0, 5.6 * k, 6.3 * k, 6.1 * k, 18), skin, { raw: true })
      g.cut(oval(-s * 3.4 * k, 6.4 * k, 3 * k, 2.4 * k, 10), skin, { raw: true })
      g.line([[s * 1 * k, 3.2 * k], [s * 4.6 * k, 6 * k]], { colour: dark, width: 0.8 })
    }),
  }
}

export function shoe({ fill, len = 15, z = 22, sole = null }) {
  return {
    bone: 'foot', z, sides: ['L', 'R'],
    box: [-len - 4, -6, len + 4, 9],
    draw(g, s) {
      g.cut([[-6 * s, -2.5], [2 * s, -3.5], [(len - 4) * s, 0.2], [len * s, 4], [(len - 1.5) * s, 6, 1], [-7 * s, 6, 1], [-8 * s, 2]], fill)
      if (sole) g.line([[-7 * s, 5.3], [(len - 1.5) * s, 5.3]], { colour: sole, width: 1.3 })
    },
  }
}

// The shade a standing figure leaves on the grass: one flat piece, no blur.
export function ground(rx = 34) {
  return {
    bone: 'ground', z: 0, box: [-rx - 2, -5, rx + 2, 7], shadow: false,
    draw(g) {
      if (g.mode === 'ink') return
      g.cut(oval(0, 1.5, rx, 4.2, 26), '#262a3d', { raw: true, edge: false, shadow: false, alpha: 0.22 })
    },
  }
}
