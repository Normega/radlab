import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { breakLeft } from '../../career'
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

const KIND = { yes: 'hit', no: 'miss', dash: 'free', held: 'miss', first: 'miss' }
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
export function SixKites({ kites, spec, plans, stitches, size = 44 }) {
  return (
    <div className="wwr-six" aria-hidden="true">
      {kites.map((k, i) => (
        <span key={i}>{k.in > 0 ? <KiteStill parts={k} plan={plans?.[i]} stitched={spec.kind === 'own' ? undefined : stitches?.[i]} colour={colourAt(i)} size={size} /> : <i className="wwr-dash" />}</span>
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

// What to do, and when to get help (S2). The same words wherever they are shown.
export function SafeLines() {
  const { say } = useGame()
  const line = (id) => <p key={id} className="ww-body" data-line={id}>{say(id)}</p>
  return <>{['safe.1', 'safe.2', 'safe.3'].map(line)}<div className="wwr-help">{line('dizzy.emergency')}{line('dizzy.sit')}</div></>
}

// And then what the day still holds (S3).
const AFTER = ['dizzy.2', 'dizzy.3', 'dizzy.wait', 'dizzy.day']
export function DizzyPanel({ first, quicker, onDone }) {
  const { say } = useGame()
  // It opens at its first line, however short the phone: not at the button.
  const top = useRef(null)
  useEffect(() => {
    top.current.closest('dialog').scrollTop = 0
    top.current.focus({ preventScroll: true })
  }, [])
  const line = (id, look = 'ww-body') => <p key={id} className={look} data-line={id}>{say(id)}</p>
  return (
    <Dialog open onClose={onDone} dismissable={false} title={say('dizzy.1')}
      actions={<InkButton wide data-main onClick={onDone}>{say('dizzy.done')}</InkButton>}>
      <div className="wwr-lines wwr-dizzy" ref={top} tabIndex={-1}>
        <SafeLines />
        {AFTER.map((id) => line(id))}
        {first ? line('first.dizzy') : line('dizzy.4')}
        {quicker && line('dizzy.quicker', 'ww-small ww-quiet')}
      </div>
    </Dialog>
  )
}
