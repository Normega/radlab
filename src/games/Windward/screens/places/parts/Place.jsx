import { useEffect, useRef, useSyncExternalStore } from 'react'
import { InkButton } from '../../../look'
import { useGame } from '../../shell/useGame'
import Unwell from '../../shell/Unwell'
import './places.css'

// Wide enough for two sheets side by side. The same number is in places.css.
const WIDE = '(min-width: 900px)'
const onWide = (fn) => { const q = window.matchMedia(WIDE); q.addEventListener('change', fn); return () => q.removeEventListener('change', fn) }
export const useWide = () => useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches)

// What is heard in a place between rounds: its breeze, and never the operator's set, which
// is left behind in the hut.
export function useBed(place) {
  const { sound } = useGame()
  useEffect(() => { sound.bed(place); sound.radio(false) }, [sound, place])
}

// The buttons along the top of a place: the way back, and on the right the way on. For ten
// minutes after a breath, "dizzy or short of air" has a row under them (X13).
//   unwell false when the page places that button itself
//   shut   closes the slip that is open. On a wide page both sheets show, so back is the hill.
export function Ways({ back: other, backWord: word = 'app.home', shut, shutWord = 'app.back', unwell = true, children }) {
  const { go, say } = useGame()
  const wide = useWide()
  const [back, backWord] = shut && !wide ? [shut, shutWord] : [other, word]
  return (
    <div className="wwh-top">
      <nav className="wwh-ways">
        <InkButton onClick={back ?? (() => go('home'))}><Arrow />{say(backWord)}</InkButton>
        {children && <span className="wwh-ways-on">{children}</span>}
      </nav>
      {unwell && <Unwell inline />}
    </div>
  )
}
const Arrow = () => <svg width="9" height="14" viewBox="0 0 9 14" aria-hidden="true"><path d="M7.5 1.5 L2 7 L7.5 12.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>

// Focus goes to a heading when what it heads changes: the screen, or the slip beside it.
// Null leaves focus where it is.
export function useHeading(what) {
  const ref = useRef(null)
  useEffect(() => { if (what !== null) ref.current?.focus({ preventScroll: true }) }, [what])
  return ref
}

// The first of two sheets. Its heading takes focus when it arrives. Coming back from a slip,
// focus goes to what was pressed to open it, and the page is where it was.
//   what     which sheet this is; asked: the slip that is open, or null; find: a selector for it
export function useSheet(what, asked, find) {
  const ref = useRef(null)
  const was = useRef(null)
  useEffect(() => {
    const from = was.current
    was.current = asked === null ? null : find(asked)
    if (asked !== null) { if (!window.matchMedia(WIDE).matches) window.scrollTo(0, 0); return undefined }
    if (!from) { ref.current?.focus({ preventScroll: true }); return undefined }
    // Not at once: a key held a moment longer would press the row it lands on.
    const soon = setTimeout(() => {
      const back = document.querySelector(from) ?? ref.current
      back?.focus({ preventScroll: true }); back?.scrollIntoView({ block: 'center' })
    })
    return () => clearTimeout(soon)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- find only names the row
  }, [what, asked])
  return ref
}

// A choice of a few, as real radio buttons that look like cut paper. The one that is
// chosen is inked in and carries a mark, so it never depends on colour.
export function Choice({ legend, options, value, onChange, name, hideLegend = false, disabled = false }) {
  return (
    <fieldset className="wwh-choice" disabled={disabled}>
      <legend className={hideLegend ? 'ww-sr' : 'wwh-legend'}>{legend}</legend>
      <div className="wwh-choice-row">
        {options.map((o) => (
          <label key={String(o.value)}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span><i aria-hidden="true" />{o.label}{o.note && <small>{o.note}</small>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// Two sheets on one wall. A phone shows one at a time; a wide page shows both.
// `open`: the second sheet was asked for, so on a phone it is the one to show.
export function Two({ first, second, open }) {
  return (
    <div className={`wwh-two ${open ? 'is-open' : ''}`}>
      <div className="wwh-first">{first}</div>
      {second && <div className="wwh-second">{second}</div>}
    </div>
  )
}

// The four numbers of a plan, two and two, so that a part is never cut from its length.
export const Numbers = ({ children }) => <p className="ww-count wwh-numbers">{children.split(' · ').map((n) => <span key={n}>{n}</span>)}</p>

// A choice folded away under what is chosen now, so that a card's button stays near.
export function Fold({ name, now, children }) {
  return (
    <details className="wwh-fold">
      <summary><span className="wwh-fold-says"><span>{name}</span>{now && <b>{now}</b>}</span><svg width="14" height="9" viewBox="0 0 14 9" aria-hidden="true"><path d="M1.5 1.5 L7 7 L12.5 1.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></summary>
      <div className="wwh-folded">{children}</div>
    </details>
  )
}
