// v1 — condition assignment draws via the shared draw_assignment primitive.
// The server owns arms, balance, idempotency, and the audit write; these hooks
// are thin RPC wrappers. See randomizer_spec.md.
import { useQuery, useQueries } from '@tanstack/react-query'
import { supabase as globalSupabase } from '../lib/supabase'
import { expandAssignments } from '../lib/assignmentSlots'

// participantId is part of the key: on a shared computer two participants of one
// study can follow each other in the same tab, and the second must not be given
// the first one's arm from the cache.
function assignmentQuery(db, studyId, slotKey, enabled, participantId) {
  return {
    queryKey: ['assignment', studyId, slotKey, participantId ?? null],
    enabled:  enabled && !!studyId && !!slotKey,
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await db.rpc('draw_assignment', {
        p_study_id: studyId,
        p_slot_key: slotKey,
      })
      if (error) throw error
      return data // { value, draw_index }
    },
  }
}

/** Draw (or return the existing) assignment for one slot. */
export function useAssignment(studyId, slotKey, { enabled = true, client, participantId } = {}) {
  const db = client ?? globalSupabase
  return useQuery(assignmentQuery(db, studyId, slotKey, enabled, participantId))
}

/**
 * Draw all slots for a study. Returns:
 *   { assignments: { [slotKey]: value }, isLoading, isError }
 * assignments is only populated once every draw has resolved. A crossed slot
 * (object arms) also supplies each of its parts by name; see assignmentSlots.js.
 */
export function useAssignments(studyId, slotKeys, { enabled = true, client, participantId } = {}) {
  const db   = client ?? globalSupabase
  const keys = slotKeys ?? []

  const results = useQueries({
    queries: keys.map(slotKey => assignmentQuery(db, studyId, slotKey, enabled, participantId)),
  })

  const isLoading = results.some(r => r.isLoading && r.fetchStatus !== 'idle')
  const isError   = results.some(r => r.isError)

  const assignments = {}
  if (!isLoading && !isError) {
    keys.forEach((k, i) => { assignments[k] = results[i].data?.value })
  }

  return { assignments: expandAssignments(assignments), isLoading, isError }
}
