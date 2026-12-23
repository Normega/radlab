import { useEffect } from 'react'

// Marks the page as a study session in progress, so index.css keeps the colours
// participants of a running study have been shown (the muted text grey and the
// focus ring changed for the rest of the site on 2026-12-23). A running study's
// screens do not change under it.
export function useStudySessionPalette() {
  useEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-study-session', '')
    return () => root.removeAttribute('data-study-session')
  }, [])
}
