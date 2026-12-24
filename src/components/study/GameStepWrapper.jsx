import { lazy, Suspense } from 'react'
import AptitudeSuite from '../../games/AptitudeSuite/AptitudeSuite'
import BreathBelt    from '../../games/BreathBelt/BreathBelt'
import ColorMax      from '../../games/ColorMax/ColorMax'
import { FoggyValleysFirst, FoggyValleysSecond } from '../../games/FoggyValleys/FoggyValleysStep'
import FoggyValleysReview from '../../games/FoggyValleys/FoggyValleysReview'
import PondWatch     from '../../games/PondWatch'
import StillWater    from '../../games/StillWater/StillWater'
import WordMax       from '../../games/WordMax/WordMax'
import { usePhysioContext } from './PhysioContext'

// Lazy: the task and its engine load only when a session reaches this step.
const BcatThreshold = lazy(() => import('../../games/BcatThreshold/BcatThreshold'))
// The same step with a study's fixed setting (BcatThreshold/stepSettings.js): a game step has no per-step config
const BcatThresholdAbPool = lazy(() => import('../../games/BcatThreshold/BcatThresholdAbPool'))

// The online rehearsal of the BCAT scanner task, one entry per session (src/games/BcatPilot/)
const BcatPilotSession1 = lazy(() => import('../../games/BcatPilot/BcatPilotSession1'))
const BcatPilotSession2 = lazy(() => import('../../games/BcatPilot/BcatPilotSession2'))

const GAME_COMPONENTS = {
  aptitude_suite: AptitudeSuite,
  bcat_pilot_1: BcatPilotSession1,
  bcat_pilot_2: BcatPilotSession2,
  bcat_threshold: BcatThreshold,
  bcat_threshold_ab_pool: BcatThresholdAbPool,
  breath_belt:    BreathBelt,
  color_max:      ColorMax,
  foggy_valleys_1: FoggyValleysFirst,
  foggy_valleys_2: FoggyValleysSecond,
  foggy_valleys_review: FoggyValleysReview,
  pond_watch:     PondWatch,
  still_water:    StillWater,
  word_max:       WordMax,
}

// Games that should receive the physio context when it is available
const PHYSIO_AWARE_SLUGS = new Set(['breath_belt', 'still_water'])

export default function GameStepWrapper({ slug, enrollment, scheduleId = null, onComplete, supabaseClient, isSimMode = false, assignments = null }) {
  const physio = usePhysioContext()   // null if not inside a PhysioProvider
  const GameComponent = GAME_COMPONENTS[slug]

  if (!GameComponent) {
    return (
      <div style={S.err}>
        Unknown game: <code>{slug}</code>. Check the protocol configuration.
      </div>
    )
  }

  const physioProps = PHYSIO_AWARE_SLUGS.has(slug) ? { physio: physio ?? null } : {}

  return (
    <Suspense fallback={null}>
      <GameComponent
        studyMode
        userId={enrollment.profile_id ?? enrollment.user_id}
        studyId={enrollment.studies?.id ?? enrollment.study_id}
        externalId={enrollment.external_id}
        enrollmentId={enrollment.id ?? null}
        scheduleId={scheduleId}
        onSessionComplete={result => onComplete({ game_slug: slug, ...result })}
        supabaseClient={supabaseClient}
        isSimMode={isSimMode}
        assignments={assignments}
        {...physioProps}
      />
    </Suspense>
  )
}

const S = {
  err: {
    padding: 40,
    textAlign: 'center',
    fontFamily: '"DM Sans",system-ui,sans-serif',
    color: '#e04',
    fontSize: 14,
  },
}
