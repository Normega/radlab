// Re-entry keys: how a browser shows it has been used for a study before.
//
// SessionEntry gets one from remember_reentry_browser() once a multi-day SONA
// participant has consented and given an address; StudyJoin sends them with the
// next join. A key opens nothing by itself: auto-enroll still needs the SONA id
// it was issued for (supabase/functions/_shared/sonaReentry.ts).
//
// Up to five per study, newest first, so participants sharing a computer do not
// push each other out. Storage that is blocked reads as "no keys".
const MAX = 5
const storageKey = (studyId) => `radlab_reentry_${studyId}`

export function readReentryKeys(studyId, storage) {
  if (!studyId) return []
  try {
    const list = JSON.parse((storage ?? window.localStorage).getItem(storageKey(studyId)) || '[]')
    return Array.isArray(list) ? list.filter(k => typeof k === 'string').slice(0, MAX) : []
  } catch { return [] }
}

export function addReentryKey(studyId, key, storage) {
  if (!studyId || !key) return
  try {
    const list = [key, ...readReentryKeys(studyId, storage).filter(k => k !== key)].slice(0, MAX)
    ;(storage ?? window.localStorage).setItem(storageKey(studyId), JSON.stringify(list))
  } catch { /* blocked or full: the next visit is by email */ }
}
