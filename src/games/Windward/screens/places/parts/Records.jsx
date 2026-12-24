import { useId, useState } from 'react'
import { InkButton } from '../../../look'
import { useGame } from '../../shell/useGame'

// The player's records as text: copied out, and put back in on another device or later.
export default function Records({ restore = true }) {
  const { store, say } = useGame()
  const id = useId()
  const [text, setText] = useState(null)               // shown when the clipboard is refused
  const [said, setSaid] = useState(null)
  const [paste, setPaste] = useState('')
  const [open, setOpen] = useState(false)

  async function copy() {
    const all = store.exportAll()
    try { await navigator.clipboard.writeText(all); setText(null); setSaid('profile.exported') } catch { setText(all); setSaid('records.copyByHand') }
  }
  function putBack() {
    const got = store.importAll(paste.trim())
    if (got.why === 'unreadable' || got.why === 'notKites' || got.why === 'newer') { setSaid(`records.${got.why}`); return }
    const sound = got.added + got.already > 0
    setSaid(!sound ? 'records.unreadable' : !got.ok ? 'records.addedNotSaved' : got.added ? 'records.added' : 'records.nothingNew')
    if (sound) { setPaste(''); setOpen(false) }
  }
  return (
    <div className="wwh-stack">
      <div className="wwh-row">
        <InkButton wide={!restore} onClick={copy}>{say('profile.export')}</InkButton>
        {restore && <InkButton aria-expanded={open} onClick={() => setOpen((o) => !o)}>{say('records.restore')}</InkButton>}
      </div>
      {text !== null && <textarea className="wwh-text" readOnly value={text} rows={4} onFocus={(e) => e.target.select()} aria-label={say('profile.records')} />}
      {open && (
        <div className="wwh-stack">
          <label className="ww-body" htmlFor={id}>{say('records.pasteHere')}</label>
          <textarea id={id} className="wwh-text" value={paste} rows={4} spellCheck={false} autoComplete="off" onChange={(e) => setPaste(e.target.value)} />
          <div className="wwh-row"><InkButton disabled={!paste.trim()} onClick={putBack}>{say('records.putBack')}</InkButton></div>
        </div>
      )}
      <p className="ww-body" role="status">{said && say(said)}</p>
    </div>
  )
}
