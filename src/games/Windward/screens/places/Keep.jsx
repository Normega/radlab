import { useGame } from '../shell/useGame'
import Wall from './parts/Wall'
import KeepCard from './parts/KeepCard'
import { Ways, useHeading } from './parts/Place'

export default function Keep() {
  const { go } = useGame()
  const title = useHeading('keep')
  return (
    <Wall kind="bench" data-screen="keep">
      <Ways back={() => go('profile')} backWord="list.profile" />
      <KeepCard titleRef={title} doneWord="app.home" onDone={() => go('home')} />
    </Wall>
  )
}
