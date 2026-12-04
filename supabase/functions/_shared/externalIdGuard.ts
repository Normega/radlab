// Recruitment-platform placeholders that reach auto-enroll unsubstituted.
//
// SONA and Prolific build each participant's join link by substituting a token
// in the study URL: `%SURVEY_CODE%` and `{{%PROLIFIC_PID%}}`. When the token is
// mistyped (SONA's is case-sensitive) or the link is opened outside the
// platform, the literal placeholder arrives as `external_id`, and auto-enroll
// used to accept it. Every participant who arrives that way then shares ONE
// enrollment, because re-entry is keyed on (study_id, external_id): the second
// student inherits the first one's consent, contact email and schedule, and
// their answers land under the first one's profile.
//
// Not hypothetical: Liliana Study 3 holds an enrollment whose external_id is
// literally `%survey_code%`.
//
// Real ids never contain these characters -- SONA survey codes are numeric,
// Prolific PIDs are 24 hex digits -- so the rule is a character test plus the
// bare token names, rather than a whitelist of id shapes that a future platform
// could quietly break.
const PLACEHOLDER_CHARS = /[%{}<>]/
const PLACEHOLDER_NAMES = /^(survey_code|prolific_pid)$/i

/**
 * The external id as auto-enroll keys on it: leading and trailing whitespace
 * removed, nothing else changed (not case, not inner characters). A SONA link
 * that carries `id=12345%20`, or an id pasted with a stray space, is the same
 * participant as `id=12345`; untrimmed, it was a second enrollment, a second
 * account and a second session (pre-launch review of the BCAT pool study,
 * 2026-12-03). Anything missing becomes '' (refused as a missing field).
 */
export function normalizeExternalId(externalId: unknown): string {
  return externalId === null || externalId === undefined ? '' : String(externalId).trim()
}

export function isPlaceholderExternalId(externalId: unknown): boolean {
  const id = String(externalId ?? '').trim()
  return PLACEHOLDER_CHARS.test(id) || PLACEHOLDER_NAMES.test(id)
}
