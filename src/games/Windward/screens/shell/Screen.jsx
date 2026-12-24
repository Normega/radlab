import { Component, Suspense, createElement } from 'react'
import { InkButton, Paper } from '../../look'
import { say } from '../../words'
import { stepScreen, viewScreen } from './registry'
import { useGame } from './useGame'

// The step or the view on screen now.
export default function Screen() {
  const { view, step, run } = useGame()
  const playing = view === 'play'
  if (playing && !step) return <Paper className="wwg-page" />
  const here = playing ? stepScreen(step.type) : viewScreen(view)
  const key = playing ? `play:${run}` : view
  return (
    <Trouble key={key}>
      <Suspense fallback={<Paper className="wwg-page" />}>{createElement(here, { key })}</Suspense>
    </Trouble>
  )
}

// A screen that fails says so and offers the page again. Everything flown is already saved.
class Trouble extends Component {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  componentDidCatch(e) { console.error('windward: a screen failed', e) }
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <Paper className="wwg-page" as="main">
        <div className="wwg-middle" role="alert">
          <p className="ww-body">{say('app.broken')}</p>
          <InkButton onClick={() => window.location.reload()}>{say('app.reload')}</InkButton>
        </div>
      </Paper>
    )
  }
}
