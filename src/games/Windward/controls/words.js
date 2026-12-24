// What the pads say. Stand-ins until words/ supplies them: pass `words` with the same
// names to replace any of these.

export const WORDS = {
  in: 'breathe in',
  out: 'breathe out',
  begin: 'begin',
  beginWhen: 'press as your out-breath ends',
  over: 'begin over',
  overWhen: 'if your breath was not out yet',
  join: 'hold this to join',
  up: 'up: breathe in',
  down: 'down: breathe out',
  track: 'track. slide up as you breathe in, down as you breathe out. with keys: up arrow, down arrow',
  top: 'top of your breath',
  bottom: 'bottom of your breath',
  joinTouch: 'touch this to join',
  sensorAsk: 'use the motion sensor',
  sensorWhat: 'the phone reads how it tilts. nothing it reads is kept.',
  sensorNone: 'this device has no motion sensor the page can use. press stop and choose another way.',
  sensorRefused: 'the motion sensor was not allowed. press stop and choose another way, or allow it in the browser’s settings and reload the page.',
  sensorWait: 'looking for the sensor',
  teach: 'hold while you breathe in',
  teachWhat: (n, of) => `lie back, phone on your belly. ${n} of ${of} in-breaths`,
  teachWhy: {
    still: 'the phone hardly moved. put it lower on your belly, flat, and breathe normally.',
    mixed: 'those breaths did not look alike. lie still, breathe normally, and hold only as you breathe in.',
  },
  ready: 'hands off. your next out-breath joins, and it follows you from there.',
  teachAgain: 'teach it over',
}
