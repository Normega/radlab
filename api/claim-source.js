import { createClient } from '@supabase/supabase-js'
import { extractText, getDocumentProxy } from 'unpdf'

// POST /api/claim-source  { claim_id, doi?, pdf_path? }
//   → { ok, kind: 'oa'|'upload', chars, url?, title?, note? }
//
// Captures the SOURCE behind a student contribution while the student is still
// holding it, so that accepting the claim later can draft the page section from
// the paper rather than from the student's summary (see api/integrate-claim.js).
//
// Two routes to the same cached text:
//   'oa'     — resolve the DOI to open-access full text (OpenAlex, then
//              Unpaywall), download, extract. No file is retained.
//   'upload' — the student uploaded a PDF because no OA copy exists; we extract
//              its text and the PDF itself is never read again.
//
// Only the extracted text is stored (gap_claims.source_fulltext), truncated to
// what one section-drafting call needs, and purged once the claim resolves
// (purge_claim_sources). This is deliberately the narrowest retention that
// makes the feature work.
//
// Writes only to the caller's OWN claim, or, for course staff, to a claim in a
// course they staff: checked with the caller's JWT before the service key
// touches anything. Staff capture exists for the review queue (2026-12-03):
// over half the submissions waiting then had no source text, because the
// student never ran the capture, so the TA could not use "Compare with
// source"; for 25 of one TA's 33, a free copy was there to fetch.
//
// Every open-access copy is checked against the cited paper before it is kept
// (paperMatches below). Until 2026-12-03 nothing was: a repository link that
// OpenAlex listed for one DOI could carry a different paper, and the
// comparison then told the TA, confidently, that an accurate summary
// "describes a different paper". Two submissions in the queue that day had
// been captured that way, and one had already been sent back on it.

export const config = { maxDuration: 60 }

// Enough for the model to draft one section with real detail; well short of
// retaining a redistributable copy of a paper.
const MAX_CHARS = 60_000
const UA = 'radlab-fieldguide/1.0 (mailto:psy240@radlab.zone)'

// Characters that cannot survive the trip into Postgres.
//
// A glyph unpdf cannot map comes out as a NUL, and a NUL cannot exist inside a
// Postgres text value: JSON.stringify sends it as a unicode escape, PostgREST
// hands that to Postgres, and record_claim_source dies with "unsupported
// Unicode escape sequence" -- which the student sees raw, on an upload that
// otherwise looked fine (Nataliya, 2026-09-18: nine of them in a
// ketamine-versus-ECT trial, the first standing in for a symbol in "a
// non-inferiority margin of _ 0.1"). An unpaired surrogate is rejected by the
// same mechanism.
//
// Deliberately codepoint arithmetic rather than a regex character class: a
// class naming control characters is what no-control-regex forbids, and
// unicode escapes bound for a source file have been decoded into real control
// bytes on the way in here before now. for..of yields whole code points, so a
// valid surrogate PAIR arrives as one character above 0xFFFF and survives,
// while a lone surrogate arrives inside 0xD800-0xDFFF and is replaced.
//
// A space, not deletion: the words either side of a dropped glyph have to stay
// separate words, or the text the model reads back quietly gains a wrong one.
function stripUnstorable(s) {
  let out = ''
  for (const ch of s) {
    const c = ch.codePointAt(0)
    const keep = c === 9 || c === 10 || (c >= 32 && (c < 0xD800 || c > 0xDFFF))
    out += keep ? ch : ' '
  }
  return out
}

const clean = (t) => stripUnstorable(String(t ?? '').replace(/\r/g, ''))
  .replace(/\n{3,}/g, '\n\n')
  .trim()

async function fetchJson(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
  if (!r.ok) return null
  return r.json().catch(() => null)
}

// Collect EVERY open-access copy, not just the "best" one, and try them in
// order. This matters in practice: publishers routinely sit behind a bot
// challenge (Elsevier answers a plain fetch with a Cloudflare interstitial and
// HTTP 403), while the PMC or repository mirror of the very same paper serves
// the PDF without complaint. Preferring mirrors first turns a large class of
// "no full text found" into a successful capture.
const BLOCKED_HOSTS = /sciencedirect|elsevier|biologicalpsychiatryjournal|wiley|springer|tandfonline|sagepub/i
const MIRROR_HOSTS  = /ncbi\.nlm\.nih\.gov|europepmc|pmc|arxiv|biorxiv|psyarxiv|osf\.io|doaj|repository|\.edu/i

function rankUrls(urls) {
  const seen = new Set()
  return urls
    .filter(u => u && !seen.has(u) && seen.add(u))
    .sort((a, b) => {
      const score = (u) => (MIRROR_HOSTS.test(u) ? 0 : BLOCKED_HOSTS.test(u) ? 2 : 1)
      return score(a) - score(b)
    })
}

// Accept the DOI however a student pasted it — journals display DOIs as
// https://doi.org/10.x/… links, and asking 200 people to trim a URL prefix is
// a losing battle (the client cleans on paste too; this is the belt for old
// cached bundles and direct API callers).
const cleanDoi = (v) => String(v ?? '')
  .trim()
  .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
  .replace(/^doi:\s*/i, '')
  .trim()

// Is this text the cited paper? Yes if it carries the DOI anywhere, or the
// opening of the title near the top. Both are compared with everything but
// letters and digits removed, which survives PDF line breaks, hyphenation and
// punctuation differences between OpenAlex's title and the paper's own.
// Tested against the 18 open-access captures in the queue on 2026-12-03: the
// 16 right papers all pass both tests, the 2 wrong ones fail both. With no
// title to compare (OpenAlex and Unpaywall both silent), the DOI must appear.
const squash = (t) => String(t ?? '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '')
function paperMatches(text, doi, title) {
  if (squash(text).includes(squash(doi))) return true
  const t = squash(title).slice(0, 40)
  return t.length >= 15 && squash(String(text).slice(0, 20_000)).includes(t)
}

async function findOpenAccess(rawDoi) {
  const doi = cleanDoi(rawDoi)
  const d = encodeURIComponent(doi.toLowerCase())
  const urls = []
  let title = null

  const oa = await fetchJson(`https://api.openalex.org/works/doi:${d}`)
  if (oa) {
    title = oa.title ?? null
    for (const loc of [oa.best_oa_location, ...(oa.locations ?? [])]) {
      if (!loc?.is_oa) continue
      urls.push(loc.pdf_url, loc.landing_page_url)
    }
  }

  const up = await fetchJson(`https://api.unpaywall.org/v2/${d}?email=psy240@radlab.zone`)
  if (up) {
    title = title ?? up.title ?? null
    for (const loc of [up.best_oa_location, ...(up.oa_locations ?? [])]) {
      if (!loc) continue
      urls.push(loc.url_for_pdf, loc.url)
    }
  }

  const ranked = rankUrls(urls)
  return ranked.length ? { urls: ranked, title } : null
}

async function pdfToText(buf) {
  const doc = await getDocumentProxy(new Uint8Array(buf))
  const { text } = await extractText(doc, { mergePages: true })
  return clean(text)
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })

  const url = process.env.COURSE_SUPABASE_URL
  const anonKey = process.env.COURSE_SUPABASE_ANON_KEY
  const serviceKey = process.env.COURSE_SUPABASE_SERVICE_KEY
  if (!url || !anonKey || !serviceKey) {
    return res.status(500).json({ error: 'Server misconfigured: missing COURSE_SUPABASE_* env vars' })
  }

  // Match the tolerant form the other endpoints use, and reject the string
  // "undefined" explicitly: a client that lost its session stringifies to
  // `Bearer undefined`, which is non-empty and would otherwise sail past this
  // check and fail later as an anonymous request.
  const jwt = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  if (!jwt || jwt === 'undefined' || jwt === 'null') {
    return res.status(401).json({ error: 'Your session was not sent — reload the page and sign in again.' })
  }

  const { claim_id, doi, pdf_path, as_staff } = req.body ?? {}
  if (!claim_id || (!doi && !pdf_path)) {
    return res.status(400).json({ error: 'Required: claim_id, and one of doi | pdf_path' })
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false },
  })
  const service = createClient(url, serviceKey, { auth: { persistSession: false } })

  // Ownership, checked explicitly rather than by "did RLS let me see it".
  // Resolving the person first separates the two failures that otherwise look
  // identical: a token the server could not authenticate at all, and a real
  // session asking after somebody else's claim.
  const { data: personId, error: whoErr } = await userClient.rpc('current_person_id')
  if (whoErr || !personId) {
    return res.status(401).json({
      error: 'Your sign-in could not be verified — reload the page and try again.',
      detail: whoErr?.message ?? null,
    })
  }

  const { data: claim, error: claimErr } = await service
    .from('gap_claims').select('id, status, person_id, gap_id').eq('id', claim_id).maybeSingle()
  if (claimErr) return res.status(500).json({ error: claimErr.message })
  if (!claim) return res.status(404).json({ error: 'That claim no longer exists — reload the gap board.' })

  // Staff capture is asked for explicitly, so a TA who is also working on a
  // claim of their own never has their own claim treated as a review.
  let staff = false
  if (as_staff) {
    const { data: gap } = await service.from('page_gaps').select('course_id').eq('id', claim.gap_id).maybeSingle()
    const { data: isStaff, error: staffErr } = gap
      ? await userClient.rpc('is_course_staff', { p_course_id: gap.course_id })
      : { data: false, error: null }
    if (staffErr || !isStaff) return res.status(403).json({ error: 'Only course staff can add a source to someone else\'s submission.' })
    staff = true
  } else if (claim.person_id !== personId) {
    return res.status(403).json({ error: 'Not your claim' })
  }
  if (claim.status === 'accepted') {
    return res.status(409).json({ error: 'This contribution has already been accepted.' })
  }

  try {
    let kind, text, sourceUrl = null, title = null, note = null

    if (pdf_path) {
      kind = 'upload'
      // Read with the service key, so only the one path this claim's upload can
      // have is accepted (GapBrowser writes claims/<person>/<claim>.pdf, and the
      // storage policy confines a student to their own folder). Anything else
      // would let a student have the server read any object in the bucket.
      // Staff uploads go to claims/staff/<claim>/<stamp>.pdf: a fresh name each
      // time, so a replacement never needs the upsert conflict branch.
      const ownPath = `claims/${personId}/${claim_id}.pdf`
      const staffPath = new RegExp(`^claims/staff/${claim_id}/\\d+\\.pdf$`)
      if (staff ? !staffPath.test(pdf_path) : pdf_path !== ownPath) {
        return res.status(403).json({ error: 'That upload does not belong to this claim.' })
      }
      const { data: file, error: dlErr } = await service.storage.from('ingest-pdfs').download(pdf_path)
      if (dlErr) return res.status(400).json({ error: `Could not read the upload: ${dlErr.message}` })
      text = await pdfToText(await file.arrayBuffer()).catch(() => null)
      if (!text) return res.status(422).json({ error: 'That PDF could not be read (is it a scan with no text layer?).' })
    } else {
      kind = 'oa'
      const found = await findOpenAccess(doi)
      if (!found) {
        return res.status(404).json({
          // Named as the NORMAL next step, not a failure: paywalled papers
          // and conference-abstract DOIs (e.g. 10.1093/sleepj/zsx050.645)
          // legitimately have no OA copy, and the student holding the PDF is
          // exactly who this path was built for.
          error: 'No open-access copy found for that DOI — that happens with paywalled and conference-abstract papers. Upload the PDF below instead.',
          hint: 'upload',
        })
      }
      title = found.title

      // Try each open-access copy until one yields real text. A publisher
      // challenge page, a dead mirror, or a landing page that isn't the paper
      // all simply fall through to the next candidate.
      let wrongPaper = 0
      for (const candidate of found.urls.slice(0, 6)) {
        try {
          const r = await fetch(candidate, { headers: { 'User-Agent': UA }, redirect: 'follow' })
          if (!r.ok) continue
          const ctype = r.headers.get('content-type') ?? ''
          const buf = await r.arrayBuffer()
          let got = null
          if (ctype.includes('pdf')) {
            got = await pdfToText(buf).catch(() => null)
          } else if (ctype.includes('html')) {
            const html = Buffer.from(buf).toString('utf8')
            // A bot challenge is short and says so; don't cache it as a paper.
            if (/Just a moment|cf-browser-verification|Enable JavaScript/i.test(html)) continue
            got = clean(html.replace(/<script[\s\S]*?<\/script>/gi, ' ')
                            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
                            .replace(/<[^>]+>/g, ' '))
            if (got && got.length >= 2000) note = 'Captured from the article page rather than a PDF.'
          }
          if (got && got.length >= 2000 && !paperMatches(got, cleanDoi(doi), found.title)) { wrongPaper++; continue }
          if (got && got.length >= 2000) { text = got; sourceUrl = candidate; break }
        } catch { /* next candidate */ }
      }
      if (!text && wrongPaper) {
        return res.status(422).json({
          error: 'The free copies listed for that DOI are a different paper, so none was kept. Upload the PDF instead.',
          hint: 'upload',
        })
      }
    }

    // A few hundred characters is a paywall notice or a cookie banner, not a
    // paper. Better to say so than to cache noise and draft from it later.
    if (!text || text.length < 2000) {
      return res.status(422).json({
        error: 'That link did not yield a readable full text.',
        hint: 'upload',
      })
    }

    const truncated = text.length > MAX_CHARS
    // Through the RPC, not a direct update: gap_claims_guard rejects writes
    // that carry no person identity, and the service key has none. The RPC
    // sets radlab.claim_flow so the write lands in the guard's bookkeeping
    // escape (20260903_claim_bookkeeping).
    const { error: upErr } = await service.rpc('record_claim_source', {
      p_claim_id: claim_id,
      p_kind: kind,
      p_fulltext: text.slice(0, MAX_CHARS),
      p_url: sourceUrl,
    })
    if (upErr) return res.status(500).json({ error: upErr.message })

    // A new source makes any earlier comparison stale: it judged the summary
    // against different text. Clearing the status drops the card back into
    // "Awaiting source check", and integrate-claim reuses a stored draft only
    // while the status is 'reviewed', so the next comparison starts fresh.
    const { error: resetErr } = await service.rpc('record_claim_integration', {
      p_claim_id: claim_id, p_status: null, p_note: null,
    })
    if (resetErr) return res.status(500).json({ error: `Source saved, but the old comparison could not be cleared: ${resetErr.message}` })

    return res.status(200).json({
      ok: true, kind, chars: Math.min(text.length, MAX_CHARS), truncated,
      url: sourceUrl, title, note,
    })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
}
