// Two clocks. `wall` stamps facts and turns days; the developer drawer may move it on.
// `frame` is performance.now(), which presses carry. The drawer may run it fast, but only
// for the synthetic breather: a finger's own timestamps cannot be sped up.

export function createClock({ wall = Date.now, frame = () => performance.now() } = {}) {
  const real = { from: 0, base: 0, speed: 1 }
  let offset = 0
  let warp = real
  const at = (t) => (warp === real ? t : warp.base + (t - warp.from) * warp.speed)
  return {
    wall: () => wall() + offset,
    frame: () => at(frame()),
    at,                                                // a real frame time on this clock
    get offset() { return offset },
    get speed() { return warp.speed },
    shift(ms) { offset = ms },
    setSpeed(speed) { const t = frame(); warp = { from: t, base: at(t), speed } },
    reset() { warp = real },                           // between rounds only: it may step back
  }
}
