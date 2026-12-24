// Where people and paper things stand, in CSS px, read from the scenery's own layout, so
// they stand on the ground at any size. Pure.
//
// People: { who, spot }
//   'teacher'      near, beside the card. In a scene that shows something, a step to the side
//   'over'         the other side of the yard, turned to the hill they point up
//   0, 1, 2        one of three together, left to right (the ridge)
//   'far'          small, up the hill
// Things: { spot }
//   'beside'       the open ground next to the teacher
//   'mine'         on the ground, on the player's side
//   'hand'         in the teacher's hands
//   'foot0' 'foot1' 'foot2'   put down in front of one of the three
//   'wall0' ...    pinned up behind them
//   'middle'       in the sky over the three
//   'back'         the wall behind them.  'line' the string of kites.  'all' the whole picture

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// roomy: something is shown beside the teacher in this scene
export function spotFor(item, L, { roomy = false } = {}) {
  const { w, h, wide } = L
  const main = L.teacher ?? { x: w * (wide ? 0.3 : 0.32), y: h * (wide ? 0.88 : 0.66), height: h * (wide ? 0.53 : 0.36), face: 'r' }
  const left = main.x < w / 2                                  // which half the teacher has
  const card = wide && L.talk.x > w * 0.4 ? 1 : -1              // which side the card is on, on a wide screen
  const teacher = !roomy ? main
    : wide ? { ...main, x: card > 0 ? w * 0.17 : w * 0.85 }
      : { ...main, x: left ? w * 0.24 : w * 0.76 }
  const three = L.teachers?.length === 3 ? L.teachers.map((t, i) => (wide ? { ...t, x: w * [0.11, 0.285, 0.46][i], face: 'r' } : t)) : [0.2, 0.5, 0.8].map((x) => ({ ...main, x: w * x, height: main.height * 0.85 }))

  switch (item.spot) {
    case 'far': {
      // The scenery's own spot, unless the near teacher or the card stands in front of it.
      const f = L.figures?.[item.who]
      if (!f) return null
      const x = wide ? w * 0.5 : item.clear ? f.x : w * (left ? 0.62 : 0.43)
      return { x, y: x === f.x ? f.y : (L.ground.terrace ?? L.ground.ground)(x) + 2, h: f.height * 1.3 }
    }
    case 0: case 1: case 2: { const t = three[item.spot]; return { x: t.x, y: t.y, h: t.height, face: t.face } }
    case 'teacher': return { x: teacher.x, y: teacher.y, h: teacher.height, face: teacher.face }
    case 'over': return wide ? { x: main.x, y: main.y, h: main.height, face: main.face } : { x: w - main.x * 1.06, y: main.y, h: main.height, face: main.face === 'l' ? 'r' : 'l' }
    case 'path': return { x: w * (wide ? 0.62 : 0.5), y: h * (wide ? 0.75 : 0.6), h: teacher.height * 0.3 }
    case 'beside': return {
      x: wide ? (card > 0 ? w * 0.4 : w * 0.645) : left ? w * 0.7 : w * 0.3,
      y: teacher.y + h * 0.004,
      h: Math.min(h * (wide ? 0.5 : 0.36), w * (wide ? 0.26 : 0.56) * (item.name === 'cutting' ? 1.9 : 1.1)) }
    case 'hand': if (item.over && !wide) return { x: w - main.x * 1.06, y: main.y - main.height * 0.36, h: main.height * 0.16 }
      return { x: teacher.x, y: teacher.y - teacher.height * 0.36, h: teacher.height * 0.16 }
    case 'mine': if (item.over && !wide) return { x: w * (left ? 0.28 : 0.72), y: main.y + h * 0.004, h: h * 0.1 }
      return { x: wide ? teacher.x + card * w * 0.13 : left ? w * 0.8 : w * 0.2, y: teacher.y + h * (wide ? 0.02 : 0.004), h: h * (wide ? 0.15 : 0.1) }
    case 'middle': return { x: w * (wide ? 0.2 : 0.32), y: h * (wide ? 0.44 : 0.345), h: h * (wide ? 0.34 : 0.25) }
    case 'line': return { x: 0, y: h * (wide ? 0.4 : 0.33), h: h * (wide ? 0.32 : 0.27) }
    case 'back': return { x: 0, y: h * (wide ? 0.72 : 0.6), h: h * (wide ? 0.66 : 0.55) }
    case 'all': return { x: 0, y: h, h }
    default: break
  }
  const [, kind, n] = /^(foot|wall)(\d)$/.exec(item.spot) ?? []
  if (kind === 'foot') { const t = three[+n]; return { x: clamp(t.x + t.height * (n === '2' ? -0.24 : 0.3), 0, w), y: t.y + h * 0.012, h: t.height * (item.tall ?? 0.24) } }
  if (kind === 'wall') { const size = h * (wide ? 0.2 : 0.15); const one = size * 0.78 + 6; return { x: w * (wide ? 0.54 : 0.95) - one / 2 - (2 - n) * one, y: h * (wide ? 0.38 : 0.31), h: size } }
  return null
}

// Where the card goes on a wide picture, as shares of it: where the scenery leaves room. On
// the ridge that is low on the right, under the mast, with the three moved up to the left.
export function talkFor(L) {
  if (L.place === 'ridge') return { x: 0.57, w: 0.39, y: 0.7 }
  return { x: L.talk.x / L.w, w: L.talk.w / L.w, y: (L.talk.y + L.talk.h / 2) / L.h }
}
