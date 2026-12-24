// Everything fingers and keys do in a round, turned into calls on the engine. The
// page passes on what happened and when; what counts is decided here and in core/,
// so the page has no rule of its own to get wrong.
//
// A pad can be held by more than one thing at once: two fingers, or a finger and a
// key. The engine hears of the first press and the last release. The ones between are
// written down as notes, because two thumbs taking turns look like one long hold.

// An event's own time, on performance.now()'s clock. Some older browsers use another
// clock, or none; then the time it reached us has to do.
export function timeOf(event) {
  const now = performance.now()
  const t = event?.timeStamp
  return t > 0 && Math.abs(now - t) < 10000 ? t : now
}

export function createPads(round, onChange = () => {}) {
  const on = new Map()                                 // finger or key -> the pad it is on
  const by = new Set()                                 // touch, mouse, pen, keys
  let live = true
  const isHeld = (pad) => [...on.values()].includes(pad)

  const pads = {
    by: () => [...by].sort().join('+'),
    isHeld,
    // Only a key can be lost when the window loses focus.
    heldByKey: () => [...on.keys()].some((source) => String(source).startsWith('key')),
    // While the bead is only being watched, presses do nothing but are written down.
    setLive(yes) { live = yes },

    begin(t) { if (live) round.begin(t); else round.note('ignored', t) },
    press(pad, source, kind, t, how) {
      if (on.has(source)) return
      if (kind) by.add(kind)
      if (!live) { round.note('ignored', t, { pad }); return }
      const second = isHeld(pad)
      on.set(source, pad)
      if (second) { round.note('second', t, { pad, how }); return }
      round.press(pad, t, { how })
      onChange(pad, true)
    },
    release(source, t, how) {
      const pad = on.get(source)
      if (pad === undefined) return
      on.delete(source)
      if (isHeld(pad)) { round.note('secondUp', t, { pad, how }); return }
      round.release(pad, t, { how })
      onChange(pad, false)
    },
    // A thumb that slides onto the other pad has let go of the first one.
    // True if it did.
    slide(source, pad, t) {
      if (!on.has(source) || on.get(source) === pad) return false
      pads.release(source, t, 'slide')
      pads.press(pad, source, null, t, 'slide')
      return true
    },
    // The page lets go for the person: stop, or a hidden page.
    releaseAll(t) { for (const source of [...on.keys()]) pads.release(source, t, 'forced') },
  }
  return pads
}
