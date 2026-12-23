// Lecture Lounge — sends the utoronto email verification link.
//
// Verification is account-level (profiles.utoronto_verified_at), not
// per-class-membership: proving ownership once covers every class the
// account joins afterward. class_id is still required so this can only be
// triggered from a class you're actually a member of, and so the email can
// link back to that class — it does not scope the verification itself.
//
// The token must never be visible to the calling browser: if it were
// returned in the HTTP response, an already-authenticated client could
// self-verify without ever receiving mail at the claimed address. The same
// goes for anything the browser can READ: the pending state lives in
// utoronto_email_verifications, a table no browser role can reach, and holds
// only a hash of the token. profiles.utoronto_email is written by
// verify_utoronto_email() once the token comes back, never here, so the column
// always means a proven address (20261223_verification_and_staff_guards.sql).
//
// POST body: { class_id: string, email: string }

import { createClient } from 'npm:@supabase/supabase-js@2'
import { Resend } from 'npm:resend'
import { renderClassVerifyEmail } from '../_shared/classVerifyEmail.ts'
import { courseReplyTo } from '../_shared/replyTo.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// `radlab.zone` is accepted alongside the student domains: it is a Workspace
// domain restricted to lab staff, and without it the verification flow cannot be
// exercised end to end without a real student account (Norm, 2026-07-30). This
// list is the REAL gate — the copy in src/academic/lecture-lounge/ClassRoom.jsx
// is a convenience check only, and the two must stay in sync.
const UTORONTO_DOMAINS = ['utoronto.ca', 'mail.utoronto.ca', 'radlab.zone']
const EXPIRES_HOURS = 24

// Sending limits. A signed-in account can otherwise mail any U of T address as
// often as it likes from the lab's domain.
const RESEND_COOLDOWN_S = 60
const MAX_PER_ACCOUNT_PER_DAY = 8
const MAX_PER_ADDRESS_PER_DAY = 5

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function isUtorontoEmail(email: string): boolean {
  const at = email.lastIndexOf('@')
  if (at === -1) return false
  const domain = email.slice(at + 1).toLowerCase()
  return UTORONTO_DOMAINS.includes(domain)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Unauthorized' }, 401)

  // Caller JWT path. Deliberately does NOT use SUPABASE_ANON_KEY: that var is
  // deprecated in favour of publishable keys, and the legacy JWT pair it used to
  // hold was revoked 2026-07-30 — when it eventually stops being injected, this
  // path would 401 in a way indistinguishable from an expired session.
  // getUser(jwt) validates the token server-side; the service key is only the
  // apikey for that call. The class-membership check below already runs on the
  // service-role client, so nothing else changes here.
  const callerAuth = createClient(supabaseUrl, serviceKey)
  // `callerToken`, not `token` — the verification token is declared further down
  // in this same scope.
  const callerToken = authHeader.replace(/^Bearer\s+/i, '')
  const { data: { user }, error: authErr } = await callerAuth.auth.getUser(callerToken)
  if (authErr || !user) return json({ error: 'Unauthorized' }, 401)

  const body = await req.json().catch(() => ({}))
  const { class_id } = body
  const email = String(body.email ?? '').trim().toLowerCase()
  if (!class_id || !email) return json({ error: 'class_id and email are required' }, 400)

  if (!isUtorontoEmail(email)) {
    return json({ error: 'Please use a utoronto.ca or mail.utoronto.ca email address.' }, 400)
  }

  const db = createClient(supabaseUrl, serviceKey)

  // Confirm caller actually belongs to this class before writing anything —
  // the service-role client below bypasses RLS, so this check is load-bearing.
  // Verification itself is account-level (profiles), not per class-membership.
  const { data: member } = await db
    .from('class_members')
    .select('id')
    .eq('class_id', class_id)
    .eq('user_id', user.id)
    .maybeSingle()

  if (!member) return json({ error: 'Not a member of this class' }, 403)

  const { data: profile } = await db.from('profiles').select('utoronto_verified_at').eq('id', user.id).single()
  if (profile?.utoronto_verified_at) return json({ error: 'Already verified' }, 400)

  const { data: cls } = await db.from('classes').select('name, slug').eq('id', class_id).single()
  if (!cls) return json({ error: 'Class not found' }, 404)

  // Limits first; a count that fails to read refuses, since the alternative is
  // an unlimited mailer.
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const [mine, theirs] = await Promise.all([
    db.from('utoronto_email_verifications').select('created_at')
      .eq('user_id', user.id).gte('created_at', dayAgo).order('created_at', { ascending: false }),
    db.from('utoronto_email_verifications').select('id', { count: 'exact', head: true })
      .eq('email', email).gte('created_at', dayAgo),
  ])
  if (mine.error || theirs.error) {
    console.error('verification limit check failed:', mine.error?.message ?? theirs.error?.message)
    return json({ error: 'Something went wrong. Please try again in a moment.' }, 500)
  }
  const last = mine.data?.[0]?.created_at
  if (last && Date.now() - new Date(last).getTime() < RESEND_COOLDOWN_S * 1000) {
    return json({ error: 'We just sent you an email. Please check your inbox, or try again in a minute.' }, 429)
  }
  if ((mine.data?.length ?? 0) >= MAX_PER_ACCOUNT_PER_DAY || (theirs.count ?? 0) >= MAX_PER_ADDRESS_PER_DAY) {
    return json({ error: 'That is the limit of verification emails for today. Please use the latest one, or try again tomorrow.' }, 429)
  }

  // A new email retires the earlier ones, so only the latest link works.
  const nowIso = new Date().toISOString()
  await db.from('utoronto_email_verifications').update({ expires_at: nowIso })
    .eq('user_id', user.id).is('used_at', null).gt('expires_at', nowIso)

  const token = crypto.randomUUID()
  const expiresAt = new Date(Date.now() + EXPIRES_HOURS * 60 * 60 * 1000).toISOString()

  const { error: insertErr } = await db
    .from('utoronto_email_verifications')
    .insert({ user_id: user.id, email, token_hash: await sha256Hex(token), expires_at: expiresAt })

  if (insertErr) {
    console.error('verification insert failed:', insertErr.message)
    return json({ error: 'Something went wrong. Please try again in a moment.' }, 500)
  }

  const siteUrl = Deno.env.get('SITE_URL') ?? 'https://radlab.zone'
  const verifyUrl = `${siteUrl}/class/verify?token=${token}&slug=${encodeURIComponent(cls.slug)}`

  const { subject, html, text } = renderClassVerifyEmail({
    class_name: cls.name,
    verify_url: verifyUrl,
    expires_hours: EXPIRES_HOURS,
  })

  const resend    = new Resend(Deno.env.get('RESEND_API_KEY'))
  const fromEmail = Deno.env.get('FROM_EMAIL') ?? 'research@radlab.zone'

  const { error: sendErr } = await resend.emails.send({
    from: fromEmail, replyTo: courseReplyTo(cls.slug), to: email, subject, html, text,
  })

  if (sendErr) {
    console.error('Resend error:', sendErr)
    return json({ error: 'Failed to send verification email' }, 500)
  }

  return json({ ok: true })
})
