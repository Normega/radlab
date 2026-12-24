// The poses, and the small life in them. Pure: the same teacher, pose and step always give the same picture.
//
// Two rules hold for every pose here, and poses.test.mjs checks them:
// - no pose is a verdict: no raised arms, clapping, thumbs, hands on hips, folded arms, hand to the face,
//   bowed head. A teacher never looks pleased or let down by a breath.
// - nothing repeats at the pace of a breath. Idle movement is quick and uneven, so it cannot pace one.

import { rng } from '../paper/rng.js'
import { REST } from './rig.js'

export const POSES = ['work', 'notice', 'speak', 'show', 'point', 'sky', 'wait', 'hand', 'fly', 'down']
// poses in which the facing-side arm is doing something even when the hands are empty
const GESTURES = new Set(['speak', 'show', 'point', 'fly'])

// The shared poses. A teacher changes any of them in their own file.
export const COMMON = {
  work: {},
  wait: { armL: [7, 10, 0], armR: [7, 10, 0], look: [0.6, 0.35], head: 2 },
  notice: { look: [0, -0.1], head: -3 },
  speak: { armR: [16, 96, 6], hands: { R: 'open' }, look: [0, 0], head: 2 },
  show: { armR: [60, 50, 0], hands: { R: 'open' }, look: [0.9, 0], head: 4, torso: 1.5 },
  // pointing up the hill: an open hand at shoulder height, and a look the same way
  point: { armR: [76, 16, 0], hands: { R: 'open' }, look: [1, -0.35], head: 3, torso: 1.5 },
  sky: { look: [0.3, -1], head: -10, torso: -3.6, root: [2, 0] },
  hand: { armL: [26, -112, 0], armR: [26, -112, 0], hands: { L: 'grip', R: 'grip' }, look: [0, 0.2], head: 0 },
  fly: { armR: [150, 16, 0], hands: { R: 'grip' }, look: [0.55, -1], head: -5, torso: -1.5 },
  down: { look: [0.5, 0.4], head: 2 },
}

const h = (id, tag, i) => rng(`${id}:${tag}:${i}`)()

// The pose a teacher holds at a step. idle: false gives the plain pose, for a still picture.
export function poseAt(person, name, step = 0, { object = null, idle = true, empty = false } = {}) {
  const loop = person.loops?.[name]
  let p = { ...REST, ...person.base, ...COMMON[name], ...person.poses?.[name], ...loop?.base }
  if (loop) {
    // work comes in bouts of uneven length with a pause between
    const span = loop.span ?? 53
    const n = Math.floor(step / span), t = step - n * span
    const bout = idle ? Math.floor(span * (0.45 + 0.4 * h(person.id, 'bout', n))) : span
    const frame = !idle ? loop.frames[loop.still ?? 0]
      : t < bout ? loop.frames[Math.floor(t / (loop.hold ?? 2)) % loop.frames.length] : loop.rest ?? loop.frames[0]
    p = { ...p, ...frame }
  }
  if (empty && name !== 'hand') {
    // the tool has been put down for good: nothing in the hands, and no arm held as if there were
    const keep = GESTURES.has(name)
    const still = person.base?.seat && p.seat ? person.empty : null
    p = { ...p, props: [], armL: still?.armL ?? REST.armL, armR: keep ? p.armR : still?.armR ?? REST.armR, hands: keep && p.hands?.R ? { R: name === 'fly' ? 'grip' : p.hands.R } : {} }
    if (name === 'show') p = { ...p, armR: COMMON.show.armR, hands: { R: 'open' } }
  }
  if (name === 'hand') {
    const id = object ?? person.gift
    const hold = person.giftAt?.[id] ?? person.giftAt
    p = { ...p, props: [...(p.props ?? []), { id, bone: hold.bone, at: hold.at, rot: hold.rot, scale: hold.scale, upright: true, z: hold.z ?? 84 }] }
  }
  if (!idle) return p

  const id = person.id
  // a blink: two steps, at uneven times
  const bw = Math.floor(step / 47), bt = step - bw * 47
  const b0 = Math.floor(h(id, 'blink', bw) * 40)
  if (bt === b0 || bt === b0 + 1) p.blink = true
  // the breeze on loose paper: a new place every few steps, now and then a gust
  const gust = h(id, 'gust', Math.floor(step / 61)) < 0.3 && step % 61 < 9 ? 2.2 : 1
  const wind = person.dims.wind ?? {}
  p.tail = (p.tail ?? 0) + (h(id, 'tail', Math.floor(step / 3)) - 0.42) * 9 * gust * (wind.tail ?? 1)
  p.apron = (p.apron ?? 0) + (h(id, 'apron', Math.floor(step / 5)) - 0.5) * 2.4 * gust * (wind.apron ?? 1)
  p.tuft = (p.tuft ?? 0) + (h(id, 'tuft', Math.floor(step / 3)) - 0.5) * 12 * gust * (wind.tuft ?? 1)
  // weight moves from foot to foot
  const lean = h(id, 'lean', Math.floor(step / 71))
  if (!p.seat) p.root = [p.root[0] + (lean < 0.3 ? -1.3 : lean > 0.7 ? 1.3 : 0), p.root[1]]
  return p
}

// A short name for a pose's picture, so a step that changes nothing is not redrawn.
export const poseKey = (p) => JSON.stringify(p, (k, v) => (typeof v === 'number' ? Math.round(v * 20) / 20 : v))
