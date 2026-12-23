// Fingers and keys to presses. A pad can be held by more than one thing at once
// (a thumb and a key); it is let go when the last of them lets go.

// An event's own time, on performance.now()'s clock. Some older browsers use another
// clock, or none; then the time it reached us has to do.
export function timeOf(event) {
  const now = performance.now()
  const t = event?.timeStamp
  return t > 0 && Math.abs(now - t) < 10000 ? t : now
}

export function createPads(round, onChange) {
  const held = new Map()                               // pad -> what is holding it
  const by = new Set()                                 // touch, mouse, pen, keys
  const change = (pad, kind) => {
    if (kind) by.add(kind)
    onChange(pad, held.has(pad))
  }
  return {
    by: () => [...by].sort().join('+'),
    // Is something other than a finger holding a pad?
    heldByKey: () => [...held.values()].some((s) => [...s].some((x) => String(x).startsWith('key'))),
    press(pad, source, kind, t) {
      const holders = held.get(pad) ?? new Set()
      if (holders.has(source)) return
      holders.add(source)
      held.set(pad, holders)
      if (holders.size === 1) { round.press(pad, t); change(pad, kind) }
    },
    release(pad, source, t, how) {
      const holders = held.get(pad)
      if (!holders?.delete(source) || holders.size) return
      held.delete(pad)
      round.release(pad, t, how)
      change(pad)
    },
    releaseAll(t) {
      for (const pad of [...held.keys()]) {
        held.delete(pad)
        round.release(pad, t, { cancelled: true })
        change(pad)
      }
    },
  }
}
