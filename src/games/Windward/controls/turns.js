// Turns and stillness, read from a position that goes up as the breath comes in and
// down as it goes out. Used for a thumb on a track and for a phone on a belly.
//
// Nothing is known until it has happened: a turn is sure once the position has come
// back by `turn`, and stillness once it has stayed `near` its furthest point for
// `still` ms. Both are then told with the time they began, worked back along the slope.
// Blind spot: a breath that slows to nothing at its end has no exact end. The slower
// it fades, the more of it is read as stillness.

export function createTurns({ turn, near, still }, emit) {
  let dir = 0                                          // 1 in, -1 out, 0 not known yet
  let top = 0                                          // furthest so far, along dir
  let moving = false
  let stillTop = 0
  let buf = []                                         // since the last turn

  const padOf = (d) => (d > 0 ? 'in' : 'out')
  const firstAt = (level) => buf.find((p) => dir * p.x >= level)?.t
  const lastAt = (level) => buf.findLast((p) => dir * p.x >= level)?.t
  // How long the last `near` of the way took, going by the stretch just before it.
  const run = (a, b) => Math.min(250, Math.max(0, (b - a) / 2))

  const arrival = () => {
    const at = firstAt(top - near)
    return at + run(firstAt(top - 3 * near), at)
  }
  const departure = () => {
    const at = lastAt(top - near)
    return at - run(at, lastAt(top - 3 * near))
  }

  function add(t, x) {
    const n = buf.length
    if (n && t <= buf[n - 1].t) return
    if (n > 1 && buf[n - 1].x === x && buf[n - 2].x === x) buf[n - 1].t = t
    else buf.push({ t, x })

    if (dir === 0) {
      const xs = buf.map((p) => p.x)
      const up = x - Math.min(...xs)
      const down = Math.max(...xs) - x
      if (Math.max(up, down) < turn) { if (buf.length > 900) buf = buf.slice(-600); return }
      dir = up >= down ? -1 : 1                        // as if it had come from the other way
      top = Math.max(...xs.map((v) => dir * v))
      moving = false
    }
    const s = dir * x
    if (s > top) top = s
    if (top - s >= turn) {
      let from = departure()
      if (moving) {
        const to = arrival()
        if (to > from) from = (to + from) / 2
        emit('release', padOf(dir), Math.round(Math.min(to, from)), t)
      }
      buf = buf.filter((p) => p.t >= from)
      dir = -dir
      top = -s
      moving = true
      emit('press', padOf(dir), Math.round(from), t)
    } else if (moving) {
      if (t - firstAt(top - near) < still) return
      moving = false
      stillTop = top
      emit('release', padOf(dir), Math.round(Math.min(t, arrival())), t)
    } else if (s - stillTop >= turn) {                 // the same way again, after a stop
      const from = buf.findLast((p) => dir * p.x <= stillTop + near)?.t ?? t
      moving = true
      emit('press', padOf(dir), Math.round(from), t)
    }
  }
  return {
    add,
    get moving() { return moving ? padOf(dir) : null },
    clear() { buf = []; dir = 0; moving = false },
  }
}
