import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'

// A warning on every admin page when the study scheduler has stopped finishing its
// runs. It sends the session emails every 15 minutes, and a run that is cut off
// part-way reports nothing: in December 2026 every run was cut off for at least a
// week before anyone noticed. check_schedule writes its row to job_heartbeats last
// thing, so an old row is the sign (website.md §28).
const STALE_MIN = 60

export function minutesSince(iso, now = Date.now()) {
  const t = Date.parse(iso ?? '')
  return Number.isNaN(t) ? null : Math.floor((now - t) / 60_000)
}

export default function SchedulerHealth() {
  const { data } = useQuery({
    queryKey: ['scheduler-heartbeat'],
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from('job_heartbeats').select('finished_at').eq('job', 'check_schedule').maybeSingle()
      if (error) throw error
      return { minutes: minutesSince(row?.finished_at) }
    },
  })

  // Unreadable is not a scheduler fault, so it says nothing.
  if (data?.minutes == null || data.minutes < STALE_MIN) return null
  const ago = data.minutes < 120 ? `${data.minutes} minutes` : `${Math.floor(data.minutes / 60)} hours`
  return (
    <div role="alert" style={S.box}>
      <strong>The study scheduler hasn’t finished a run in {ago}.</strong> It normally finishes every
      15 minutes. Session emails and reminders may be late. Please tell Norm.
    </div>
  )
}

const S = {
  box: {
    background: 'var(--err-bg)', border: '1px solid var(--err-bd)', color: 'var(--err-tx)', borderRadius: 12,
    padding: '8px 16px', marginBottom: 24, fontSize: 14, lineHeight: 1.6,
  },
}
