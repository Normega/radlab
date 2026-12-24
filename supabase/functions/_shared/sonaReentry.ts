// Coming back to a multi-day study from SONA (20261223_sona_reentry.sql).
//
// The SONA id on the join URL says who someone claims to be, not who they are.
// Once a participant has given an address, auto-enroll hands their link back only
// to a browser holding one of the enrollment's re-entry keys. Any other browser
// is told the link has been emailed, and it goes to the address on file.
//
// Fails closed: if the enrollment, the keys, the gate or the send cannot be
// read or done, no link is shown.

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { renderReentryEmail } from './reentryEmail.ts'

/** The join page shows its "check your email" view for this code. */
export const LINK_EMAILED = 'link_emailed'

// One email per link per window, however often the page is reloaded, and a daily
// ceiling per person so that typing someone's id cannot fill their inbox.
const REPEAT_WINDOW_MIN = 10
const PER_PERSON_DAY    = 6
const PER_CALLER_HOUR   = 60
const TOTAL_DAY         = 1000

export interface Answer { body: Record<string, unknown>; status: number }

/** n•••@mail.utoronto.ca: enough for its owner to know which inbox to open. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  if (at < 1) return 'the address you gave us'
  return `${[...email][0]}•••${email.slice(at)}`
}

/** The keys a browser may present: at most five, of the shape the database issues. */
export function presentedKeys(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((k): k is string => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k)).slice(0, 5)
}

async function sha256Hex(s: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export interface ReentryArgs {
  studyId: string
  participantId: string
  /** The session link auto-enroll would have returned. */
  token: string
  hasDesignGraph: boolean
  keys: string[]
  callerHash: string | null
  siteUrl: string
  supportEmail: string
  now?: Date
  send: (mail: { to: string; subject: string; html: string; text: string }) => Promise<{ error: string | null }>
}

/** What auto-enroll answers in place of `{ token }`. */
export async function answerWithLink(db: SupabaseClient, a: ReentryArgs): Promise<Answer> {
  const open: Answer = { body: { token: a.token }, status: 200 }
  if (!a.hasDesignGraph) return open

  // Read here, not passed in: the enrollment's own source decides. The request's
  // `source` is whatever the caller typed.
  const { data: enrollment, error: enrErr } = await db
    .from('study_enrollments')
    .select('id, external_source, contact_email')
    .eq('study_id', a.studyId)
    .eq('profile_id', a.participantId)
    .maybeSingle()
  if (enrErr || !enrollment) {
    console.error('sonaReentry: enrollment lookup failed:', enrErr?.message ?? 'no row')
    return { body: { error: 'Something went wrong. Please try again in a moment.' }, status: 500 }
  }
  if (enrollment.external_source !== 'sona' || !enrollment.contact_email) return open

  if (a.keys.length) {
    const hashes = await Promise.all(a.keys.map(sha256Hex))
    const { data: known, error: keyErr } = await db
      .from('study_reentry_keys')
      .select('id')
      .eq('enrollment_id', enrollment.id)
      .in('key_hash', hashes)
      .limit(1)
    // An unreadable key list is not a match; the email below still gets them in.
    if (keyErr) console.error('sonaReentry: key lookup failed:', keyErr.message)
    if (known?.length) return open
  }

  const couldNotSend: Answer = {
    body: { error: `We couldn't email your link. Please write to ${a.supportEmail} with your SONA ID.` },
    status: 502,
  }

  const { data: link, error: linkErr } = await db
    .from('participant_links')
    .select('schedule_id, created_at, expires_at')
    .eq('token', a.token)
    .maybeSingle()
  if (linkErr || !link?.schedule_id) {
    console.error('sonaReentry: link lookup failed:', linkErr?.message ?? 'no row')
    return couldNotSend
  }

  // Hard gate (CLAUDE.md "Hard gates"): asked before any link is emailed.
  const { data: blockReason, error: gateErr } = await db.rpc('schedule_row_block_reason', {
    p_schedule_id: link.schedule_id,
  })
  if (gateErr) {
    console.error('sonaReentry: gate check failed:', gateErr.message)
    return couldNotSend
  }
  if (blockReason) {
    return {
      body: { error: `There is no session open for you right now. Questions: ${a.supportEmail}` },
      status: 409,
    }
  }

  const now = a.now ?? new Date()
  const emailed: Answer = {
    body: {
      code: LINK_EMAILED,
      email_hint: maskEmail(enrollment.contact_email),
      // For a join page loaded before this shipped, which knows only `error`.
      error: 'We have emailed your study link to the address you gave us. Please open it from there.',
    },
    status: 409,
  }

  // Already sent this link in the last few minutes: say so again, send nothing.
  const windowStart = Math.max(now.getTime() - REPEAT_WINDOW_MIN * 60_000, Date.parse(link.created_at))
  const { count: recent } = await db
    .from('message_log')
    .select('id', { count: 'exact', head: true })
    .eq('participant_id', a.participantId)
    .eq('kind', 'reentry_link')
    .eq('status', 'sent')
    .gte('sent_at', new Date(windowStart).toISOString())
  if ((recent ?? 0) > 0) return emailed

  const { data: claim, error: claimErr } = await db.rpc('email_send_claim', {
    p_kind:         'reentry_link',
    p_address_hash: enrollment.id,
    p_caller_hash:  a.callerHash ?? 'unknown',
    p_address_day:  PER_PERSON_DAY,
    p_caller_hour:  PER_CALLER_HOUR,
    p_total_day:    TOTAL_DAY,
  })
  if (claimErr) {
    console.error('sonaReentry: email_send_claim failed:', claimErr.message)
    return couldNotSend
  }
  if (!claim?.ok) {
    console.warn(`sonaReentry: email limited (${claim?.reason}) for study ${a.studyId}`)
    // Their own daily ceiling: the emails already sent are in their inbox.
    if (claim?.reason === 'address') return emailed
    return {
      body: { error: `Too many people are asking for links right now. Please try again in an hour, or write to ${a.supportEmail}.` },
      status: 429,
    }
  }

  const { data: study } = await db.from('studies').select('public_title').eq('id', a.studyId).maybeSingle()
  const mail = renderReentryEmail({
    study_title:   study?.public_title ?? null,
    link_url:      `${a.siteUrl}/s/${a.token}`,
    expires_at:    link.expires_at,
    contact_email: a.supportEmail,
  })
  const { error: sendErr } = await a.send({ to: enrollment.contact_email, ...mail })

  const { error: logErr } = await db.from('message_log').insert({
    participant_id: a.participantId,
    sent_at:        now.toISOString(),
    channel:        'email',
    status:         sendErr ? 'failed' : 'sent',
    kind:           'reentry_link',
    is_test:        false,
  })
  if (logErr) console.error('sonaReentry: message_log insert failed:', logErr.message)

  if (sendErr) {
    console.error('sonaReentry: send failed:', sendErr)
    return couldNotSend
  }
  return emailed
}
