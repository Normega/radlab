// The round counts in event time (performance.now()). The sound card counts in its own.
// These two functions are the whole bridge between them.

// Where the two clocks meet: at `perf` ms the player hears what the card calls `ctx` s.
// getOutputTimestamp already includes the delay to the ear, Bluetooth and all. Some
// browsers leave it at zero or let it go stale, so it is checked before it is believed.
export function readAnchor(ctx, now) {
  const at = ctx.currentTime
  const late = ctx.outputLatency || ctx.baseLatency || 0
  try {
    const s = ctx.getOutputTimestamp()
    if (s.contextTime > 0 && s.performanceTime > 0 && Math.abs(now - s.performanceTime) < 1000) {
      const heard = s.contextTime + (now - s.performanceTime) / 1000
      if (at - heard > -0.02 && at - heard < 0.6) return { ctx: heard, perf: now }
    }
  } catch { /* not there */ }
  return { ctx: at - Math.min(late, 0.6), perf: now }
}

// The card time at which a sound must start to be heard at `ms`.
export const cardTime = (anchor, ms) => anchor.ctx + (ms - anchor.perf) / 1000
