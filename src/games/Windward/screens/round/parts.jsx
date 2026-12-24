import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { breakLeft, restLeft } from '../../career'
import { PARTS } from '../../core'
import { Dialog, InkButton, KiteStill, Marks } from '../../look'
import { useGame } from '../shell/useGame'
import { colourAt } from './model'

// Answers the touch itself: a phone makes no click for a second finger while the first is
// still down on a pad.
export function NowButton({ onNow, ...rest }) {
  const quiet = useCallback((el) => {
    if (!el) return undefined
    const button = el.querySelector('button')
    const no = (e) => e.preventDefault()
    button.addEventListener('touchstart', no, { passive: false })
    return () => button.removeEventListener('touchstart', no)
  }, [])
  return (
    <span className="wwr-now" ref={quiet}>
      <InkButton {...rest} onPointerDown={(e) => { if (e.pointerType !== 'mouse' || e.button === 0) onNow() }} onClick={(e) => { if (e.detail === 0) onNow() }} />
    </span>
  )
}

// Words set large, with nothing like "out-breath" broken over two lines.
export function Whole({ children }) {
  return String(children).split(/(\S+-\S+)/).map((w, i) => (i % 2 ? <span key={i} className="wwr-whole">{w}</span> : <Fragment key={i}>{w}</Fragment>))
}

// The two ways out, in the same place on every screen of a round.
export function Exits({ onStop, onDizzy }) {
  const { say } = useGame()
  return (
    <div className="wwr-exits">
      <NowButton data-exit="dizzy" aria-label={say('play.dizzy.aria')} onNow={onDizzy}>{say('play.dizzy')}</NowButton>
      {onStop && <NowButton data-exit="stop" onNow={onStop}><i className="wwr-square" aria-hidden="true" />{say('play.stop')}</NowButton>}
    </div>
  )
}

const KIND = { yes: 'hit', no: 'miss', dash: 'free', held: 'hit', first: 'miss' }
// The six marks (R68), in words as well. slots: view.slots, twelve in a double flight.
export function SixMarks({ slots, spec, animate }) {
  const { say } = useGame()
  const from = slots.length > 6 && slots[5] ? 6 : 0
  const six = slots.slice(from, from + 6)
  const what = spec.kind === 'rule' ? 'rule' : 'plan'
  const words = six.map((m, i) => {
    const n = i + 1
    if (m === null) return say('mark.dot', { n })
    if (m === 'dash') return say('mark.dash', { n })
    if (m === 'held') return say('relay.held.aria', { n })
    if (m === 'first' || spec.kind === 'own') return say('mark.flown', { n })
    return say(m === 'yes' ? 'mark.filled' : 'mark.outline', { n, what })
  })
  return <Marks marks={six.map((m) => KIND[m] ?? 'todo')} held={six.flatMap((m, i) => (m === 'held' ? [i] : []))} animate={animate} label={words.join('. ')} />
}

// Six small kites side by side: what was flown, stitches and all.
// Under a kite that was called: what was said, and what it was (Y12).
export function SixKites({ kites, spec, plans, stitches, size = 44 }) {
  const { say } = useGame()
  const called = kites.some((k) => k.call)
  return (
    <div className={`wwr-six ${called ? 'is-called' : ''}`}>
      {kites.map((k, i) => (
        <span key={i}><span aria-hidden="true">{k.in > 0 ? <KiteStill parts={k} plan={plans?.[i]} stitched={spec.kind === 'own' ? undefined : stitches?.[i]} colour={colourAt(i)} size={size} /> : <i className="wwr-dash" />}</span>{k.call && <small className="ww-small" data-under>{say('call.under', { r: k.call, sides: PARTS.filter((p) => !k.failed.includes(p)).length }).split(' · ').map((part, n) => <Fragment key={part}>{n > 0 && <> · <br /></>}{part}</Fragment>)}</small>}</span>
      ))}
    </div>
  )
}

// Milliseconds until begin may be pressed, counted down on screen (R50).
export function useBreak() {
  const { look, now } = useGame()
  const [left, setLeft] = useState(() => breakLeft(look(), now()))
  useEffect(() => {
    if (left <= 0) return undefined
    const wait = setTimeout(() => setLeft(breakLeft(look(), now())), Math.min(250, left))
    return () => clearTimeout(wait)
  }, [left, look, now])
  return left
}

// ── panels ──────────────────────────────────────────────────────────────────

// Nothing here says what stopping costs: that is on the card, before the round (S11).
export function StopPanel({ words, away, canShrink, onGoOn, onSmaller, onEnd, onDizzy, children }) {
  const { say } = useGame()
  return (
    <Dialog open onClose={onGoOn} title={say('stop.1')}
      actions={(
        <>
          <NowButton wide data-main data-stop="on" onNow={onGoOn}>{say('stop.goOn')}</NowButton>
          {canShrink && <p className="ww-body wwr-air-line">{say('stop.air')}</p>}
          {canShrink && <NowButton wide data-stop="smaller" onNow={onSmaller}>{say('stop.smaller')}</NowButton>}
          <NowButton wide data-stop="end" onNow={onEnd}>{say('stop.end')}</NowButton>
          <NowButton wide quiet data-exit="dizzy" onNow={onDizzy}>{say('play.dizzy')}</NowButton>
        </>
      )}>
      <div className="wwr-lines">
        <p className="ww-body">{away ? say('away.back') : say('stop.2')}</p>
        {words && <blockquote className="ww-body wwr-lost"><span className="ww-small">{say('relay.lost')}</span>{words}</blockquote>}
        {children}
      </div>
    </Dialog>
  )
}

// What someone dizzy needs, in the order they need it, and one line on when flying opens (Y4).
// Everything else is under one fold. The same words on the panel and on the page to rest on.
//   opens   the time nothing flies until, in ms on the game's clock
export function Dizzy({ first, quicker, opens }) {
  const { say } = useGame()
  const line = (id, data) => <p key={id} className="ww-body" data-line={id}>{say(id, data)}</p>
  const clock = new Date(opens).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase()
  return (
    <>
      {line('dizzy.now')}
      <div className="wwr-help">{line('dizzy.emergency')}</div>
      {line('dizzy.3')}
      {line('dizzy.opens', { clock, first })}
      <details className="wwr-more">
        <summary className="ww-btn ww-btn--quiet">{say('dizzy.more')}</summary>
        <div className="wwr-lines">{['dizzy.drive', 'safe.1', 'safe.2', 'safe.3', 'dizzy.2', 'dizzy.4', ...(quicker ? ['dizzy.quicker'] : [])].map((id) => line(id))}</div>
      </details>
    </>
  )
}

// A second tap in the place of the first lands on the button here: it closes nothing.
const READ_MS = 700
export function DizzyPanel({ first, quicker, onDone: close }) {
  const { say, look, now } = useGame()
  const [opens] = useState(() => { return now() + restLeft(look()) })
  // It opens at its first line, however short the phone: not at the button.
  const top = useRef(null)
  const since = useRef(Infinity)
  const onDone = () => { if (performance.now() - since.current >= READ_MS) close() }
  useEffect(() => {
    since.current = performance.now()
    top.current.closest('dialog').scrollTop = 0
    top.current.focus({ preventScroll: true })
  }, [])
  return (
    <Dialog open onClose={onDone} dismissable={false} title={say('dizzy.1')}
      actions={<InkButton wide data-main onClick={onDone}>{say('dizzy.done')}</InkButton>}>
      <div className="wwr-lines wwr-dizzy" ref={top} tabIndex={-1}><Dizzy first={first} quicker={quicker} opens={opens} /></div>
    </Dialog>
  )
}
