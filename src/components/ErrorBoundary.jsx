import { Component } from 'react'
import Button from './ui/Button'

const MONO  = '"Space Mono", "Courier New", monospace'
const SERIF = '"DM Serif Display", Georgia, serif'

// A page's code file that would not load: the site was updated while the tab was
// open, or the connection dropped. Reloading fetches the current one.
const isMissingChunk = (e) =>
  /dynamically imported module|importing a module script failed|error loading dynamically|unable to preload/i.test(String(e?.message ?? e))

// Class component — React error boundaries have no hook equivalent.
// Catches render errors in its subtree so a crash there can't blank the
// entire app; everything outside this boundary keeps working.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, missingChunk: false }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, missingChunk: isMissingChunk(error) }
  }

  // `resetKey` changing (the app-wide boundary passes the path) clears the error,
  // so the back button or a menu link works after a page has crashed.
  componentDidUpdate(prev) {
    if (this.state.hasError && prev.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, missingChunk: false })
    }
  }

  componentDidCatch(error, info) {
    console.error(`[${this.props.label ?? 'ErrorBoundary'}]`, error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ background: 'var(--bg)', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={S.card} role="alert">
            <p style={S.eyebrow}>{this.props.label ?? 'RADlab'}</p>
            <h1 style={S.title}>{this.state.missingChunk ? 'This page needs a reload' : 'Something went wrong'}</h1>
            <p style={S.sub}>
              {this.state.missingChunk
                ? 'Part of it didn’t load. The site may have just been updated, or your connection dropped.'
                : 'This page hit an error. The rest of the site still works.'}
            </p>
            <Button onClick={() => window.location.reload()}>Reload page</Button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

const S = {
  card: { background: 'var(--bgc)', border: '1px solid var(--bd)', borderRadius: 12, padding: '40px 32px', textAlign: 'center', maxWidth: 400 },
  eyebrow: { fontFamily: MONO, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', color: 'var(--pkd)', marginBottom: 8 },
  title: { fontFamily: SERIF, fontSize: 24, color: 'var(--tx)', marginBottom: 8 },
  sub: { fontSize: 14, color: 'var(--tx2)', lineHeight: 1.5, marginBottom: 24 },
}
