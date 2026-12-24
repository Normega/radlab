// Every sound by name, for SoundSheet and for anyone looking one up. The words are for
// the people making the game; no player reads them.

export const SOUNDS = [
  { group: 'paper', items: [
    { name: 'cut', what: 'scissors through a sheet', when: 'a part is cut out' },
    { name: 'fold', what: 'a sheet bent over, then a thumb along the crease', when: 'something is folded' },
    { name: 'tear', what: 'a strip torn off', when: 'a page or a strip comes away' },
    { name: 'slide', what: 'a sheet pushed across the bench', when: 'a card arrives or leaves' },
    { name: 'pin', what: 'a pin through paper into a board', when: 'a kite or a plan goes up on the wall' },
    { name: 'stitch', what: 'thread pulled through paper', when: 'something is sewn that is always sewn. never for a side that fit' },
    { name: 'stamp', what: 'a rubber stamp, and one low bell if bells are on', when: 'a page is stamped' },
    { name: 'pencil', what: 'one pencil line', when: 'a line is drawn or a note is written' },
    { name: 'traceDown', label: 'tracing down', what: 'tracing paper laid down', when: 'a plan is laid over a kite' },
    { name: 'traceUp', label: 'tracing up', what: 'tracing paper lifted off', when: 'the plan is taken away' },
  ] },
  { group: 'kites', items: [
    { name: 'flight', what: 'a kite taking the air', when: 'any finished kite goes up. the same call for every one' },
    { name: 'string', what: 'string running off a reel', when: 'a kite is let out along its line' },
  ] },
  { group: 'bells', items: [
    { name: 'bell.in', label: 'in bell', what: 'breathe in, 294 Hz', when: 'the plan turns to the in-breath' },
    { name: 'bell.pause', label: 'pause bell', what: 'pause, 370 Hz', when: 'the plan turns to the pause' },
    { name: 'bell.out', label: 'out bell', what: 'breathe out, 220 Hz', when: 'the plan turns to the out-breath' },
    { name: 'bell.rest', label: 'rest bell', what: 'rest, 165 Hz', when: 'the plan is over' },
  ] },
  { group: 'radio', items: [
    { name: 'radioSwitch', what: 'the switch on the set', when: 'the operator\'s set goes on or off. it takes about three seconds to warm' },
    { name: 'radioTune', label: 'tuning', what: 'the dial between two stations', when: 'between two voices, never during a kite' },
  ] },
]

export const BED_NOTES = {
  shed: 'morning. soft wind, leaves, a bird a long way off',
  fence: 'noon. dry grass, the wire humming, an insect now and then',
  hut: 'overcast. low wind round a wooden box, a spit of rain',
  relay: 'night. almost nothing, and a cricket down the hill',
  ridge: 'dusk. the widest wind, and a kite tail far off',
}
