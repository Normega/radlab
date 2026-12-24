import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'

// Any address the site does not know. It used to send people to the homepage
// with no explanation (until 2026-12-23).
export default function NotFoundPage() {
  const { pathname } = useLocation()

  // The server answers every app path with 200 (vercel.json), so tell search
  // engines here that there is nothing at this address.
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  return (
    <main style={S.page}>
      <Card style={S.card}>
        <p style={S.eyebrow}>RADlab</p>
        <h1 style={S.title}>We can’t find that page</h1>
        <p style={S.body}>
          There is nothing at <span style={S.path}>{pathname}</span>. The address may be mistyped,
          or the page may have moved.
        </p>
        <p style={S.body}>
          Looking for a study session? Use the link in your most recent email from us.
        </p>
        <Button to="/">Go to the homepage</Button>
      </Card>
    </main>
  )
}

const S = {
  page:    { minHeight: '100vh', background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, boxSizing: 'border-box' },
  card:    { padding: 32, maxWidth: 480, textAlign: 'center' },
  eyebrow: { fontFamily: '"Space Mono", monospace', fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', color: 'var(--pkd)', margin: 0 },
  title:   { fontFamily: '"DM Serif Display", Georgia, serif', fontSize: 28, fontWeight: 400, color: 'var(--tx)', margin: '8px 0 16px' },
  body:    { fontSize: 16, lineHeight: 1.6, color: 'var(--tx2)', margin: '0 0 16px' },
  path:    { fontFamily: '"Space Mono", monospace', fontSize: 14, wordBreak: 'break-all', color: 'var(--tx)' },
}
