import { useEffect, useRef } from 'react'
import { InkButton, Marks, Paper } from '../../look'
import { levelsView } from '../../career'
import { useGame } from '../shell/useGame'
import Unwell from '../shell/Unwell'
import { Baked, drawSky, drawStrip } from './parts/Land'
import { Ways, useBed, useHeading } from './parts/Place'
import { hillOf, levelWhy } from './parts/model'

// The levels as the hill they are on: the shed yard at the foot, the relay hut on top, each
// strip in the paper of its hour. Read from the foot up, which is the order they open in.
export default function Levels() {
  const { state, go, add, say } = useGame()
  useBed('home')
  const hill = hillOf(state, levelsView(state))
  const title = useHeading('levels')
  const here = useRef(null)
  const now = hill.findLast((l) => l.state === 'open') ?? hill.findLast((l) => l.state === 'complete')
  useEffect(() => { here.current?.scrollIntoView({ block: 'center' }) }, [])

  return (
    <Paper as="main" hour="night" className="wwh-page wwh-hill" data-screen="levels">
      <div className="wwh-hill-top">
        <Baked draw={drawSky('night')} className="wwh-back" />
        <Ways unwell={false}><InkButton onClick={() => go('list')}>{say('home.list')}</InkButton></Ways>
        <h1 className="ww-title" ref={title} tabIndex={-1}>{say('name.place.home')}</h1>
      </div>
      <Unwell inline />
      <ol className="wwh-strips" aria-label={say('list.levels')}>
        {hill.map((l, i) => (
          <li key={l.id} style={{ zIndex: hill.length - i }} ref={l === now ? here : undefined} className="wwh-strip" data-level={l.id} aria-current={l === now ? 'step' : undefined}>
            <Baked draw={drawStrip(l.hour, String(l.id))} className="wwh-back" />
            <Post l={l} now={l === now} onOpen={() => { add('open', { level: l.id }); go('list', { level: l.id }) }} onGo={() => go(...l.to)} />
          </li>
        ))}
      </ol>
    </Paper>
  )
}

function Post({ l, now, onOpen, onGo }) {
  const { say, state } = useGame()
  const shut = l.state === 'locked'
  const Tag = shut ? 'div' : 'button'
  return (
    <div className="wwh-post-wrap">
      <Tag type={shut ? undefined : 'button'} className={`wwh-post ${shut ? 'is-shut' : 'ww-btn'} ${now ? 'is-now' : ''}`} onClick={shut ? undefined : onGo}>
        <span className="wwh-post-name"><span className="ww-name">{say(`name.level.${l.id}`)}</span> <span className="ww-small ww-quiet">{say(`name.place.${l.place}`)}</span></span>
        <span className="ww-small wwh-post-new">{say(`level.new.${l.id}`)}</span>
        {shut ? !l.may && <span className="ww-small ww-quiet">{say(...levelWhy(l.id))}</span>
          : l.state === 'complete' ? <span className="ww-label ww-label--plum">{say('level.complete')}</span>
            : l.id !== 'nine' && <Marks count={l.of} marks={state.levels[l.id].left.length ? [...Array(l.of - l.left).fill('hit'), ...Array(l.left).fill('todo')] : []} label={say('offer.left', { rows: state.levels[l.id].left.map((k) => k.split('.')[1]) })} />}
      </Tag>
      {l.may && <InkButton onClick={onOpen}>{say('level.openIt', { level: l.id })}</InkButton>}
    </div>
  )
}
