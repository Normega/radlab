import TaskPreviewPlayer from '../../components/tasks/TaskPreviewPlayer'
import { taskInfo } from '../../components/tasks/taskRegistry'
import { STEP_SLUGS } from '../../games/BcatThreshold/stepSettings.js'

// Local test drive of the BCAT threshold task without signing in: /dev/bcat-threshold
//   ?arm=vision|touch|breath|vision_hold   &demo=1 (about 9 trials)   &simulate=1 (simulated observer)   &practice=0
//   &limit_s=N (time limit in seconds)   &sim=fail_practice|fail_practice_once|timeout (with simulate=1)
//   &step=bcat_threshold_ab_pool   a study step's fixed setting (BcatThreshold/stepSettings.js), exactly as the
//                                  session step runs it; the chooser then offers that setting's arms
//   &step=bcat_pilot_1 or bcat_pilot_2   the scanner pilot (src/games/BcatPilot/), ?instruction=guess|strict&circle=1|2|3
// It is the Task Library's no-save preview (TaskPreviewPlayer, stub client), so nothing is saved. Only in
// `npm run dev`: a built site (dev.radlab.zone, radlab.zone) shows nothing here; there, use the lab's
// preview /admin/tasks/preview/<step slug> with the same parameters.

export default function BcatThresholdPreview() {
  if (!import.meta.env.DEV) return null
  const asked = new URLSearchParams(window.location.search).get('step')
  const slug = [...STEP_SLUGS, 'bcat_pilot_1', 'bcat_pilot_2'].includes(asked) ? asked : 'bcat_threshold'
  return <TaskPreviewPlayer slug={slug} name={taskInfo(slug).name} />
}
