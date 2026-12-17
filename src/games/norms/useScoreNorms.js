import { useEffect, useState } from 'react'
import { normsFor } from './scoreNorms'

// The norms a study ranks this game's scores against (studies.score_norms), or
// null for the game's default curve. Read under the participant's own session
// ("studies: enrolled participant read"), like the other study settings;
// unreadable means the default curve, and the session row then records no norms.
// A lab preview passes the key itself.
export function useScoreNorms({ db, studyId, game, enabled, preview }) {
  const [key, setKey] = useState(null)
  useEffect(() => {
    if (preview !== undefined || !enabled || !studyId) return
    let live = true
    db.from('studies').select('score_norms').eq('id', studyId).maybeSingle()
      .then(({ data, error }) => {
        if (error) { console.warn('score_norms unreadable, default ranks:', error.message); return }
        if (live) setKey(data?.score_norms ?? null)
      })
    return () => { live = false }
  }, [db, studyId, enabled, preview])
  return normsFor(preview !== undefined ? preview : key, game)
}
