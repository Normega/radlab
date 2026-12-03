import BcatThreshold from './BcatThreshold'
import { STEP_SETTINGS } from './stepSettings.js'

// Session-builder entry game/bcat_threshold_ab_pool (Stage D): the BCAT threshold step with the participant-pool
// study's fixed setting (stepSettings.js). A game step has no per-step config, so the entry carries it, as Foggy
// Valleys' two entries do. Everything else is the plain step.
export default function BcatThresholdAbPool(props) {
  return <BcatThreshold {...props} stepSetting={STEP_SETTINGS.bcat_threshold_ab_pool} />
}
