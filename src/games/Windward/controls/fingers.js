// What fingers and keys do, turned into one press and one release for each pad. Two
// fingers can be on a pad, or a finger and a key: the first press and the last release
// count, and the ones between go down as notes.

// An event's own time, on performance.now()'s clock, or the time it reached us where a
// browser uses another clock.
export function timeOf(event, now = performance.now()) {
  const t = event?.timeStamp
  return t > 0 && Math.abs(now - t) < 10000 ? t : now
}

// to: { press(pad, t, opt), release(pad, t, opt), note?(what, t, opt) }
export function createFingers(to, onHeld = () => {}) {
  const on = new Map()                                 // finger or key -> its pad
  let live = true
  const isHeld = (pad) => [...on.values()].includes(pad)
  const held = () => onHeld(Object.fromEntries([...on.values()].map((pad) => [pad, true])))

  const fingers = {
    setLive(yes) { live = yes },
    anyKey: () => [...on.keys()].some((source) => String(source).startsWith('key')),
    press(pad, source, t, how) {
      if (!live || on.has(source)) return
      const second = isHeld(pad)
      on.set(source, pad)
      const opt = how ? { how } : undefined
      if (second) to.note?.('second', t, { pad, ...opt })
      else { to.press(pad, t, opt); held() }
    },
    release(source, t, how) {
      const pad = on.get(source)
      if (pad === undefined) return
      on.delete(source)
      const opt = how ? { how } : undefined
      if (isHeld(pad)) to.note?.('secondUp', t, { pad, ...opt })
      else { to.release(pad, t, opt); held() }
    },
    // A finger that slides onto another pad has let go of the first.
    slide(source, pad, t) {
      if (!on.has(source) || on.get(source) === pad) return
      fingers.release(source, t, 'slide')
      fingers.press(pad, source, t, 'slide')
    },
    releaseAll(t) { for (const source of [...on.keys()]) fingers.release(source, t, 'forced') },
  }
  return fingers
}
