// Keeping people who took part in an earlier study out of a later one
// (studies.excludes_study_ids, 20261217_study4_prelaunch.sql). Sandy Study 4
// leaves out everyone who consented to Study 3, because it uses the same tasks.
//
// Asked with the platform id itself, not the surrogate: the earlier study may
// have stored the id, or may keep it in external_identities, and the database
// function checks both. An RPC, so the id travels in the body and never in a
// logged URL. Fails closed: "could not check" is its own answer, and the caller
// refuses the join on it.

interface Db {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>
}

export const PRIOR_STUDY_MESSAGE =
  'You took part in an earlier study that used the same tasks, so you can\'t take part in this one. ' +
  'Thank you for your interest. If you came from Prolific, please return your submission.'

export async function tookPriorStudy(
  db: Db,
  excludesStudyIds: string[] | null | undefined,
  studyId: string,
  platformId: string,
): Promise<'no' | 'yes' | 'unknown'> {
  if (!excludesStudyIds?.length) return 'no'
  const { data, error } = await db.rpc('took_excluded_study', { p_study_id: studyId, p_external_id: platformId })
  if (error || typeof data !== 'boolean') {
    console.error('prior study check failed:', error?.code ?? error?.message ?? 'no answer')
    return 'unknown'
  }
  return data ? 'yes' : 'no'
}
