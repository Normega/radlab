import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import { AcademicEyebrow } from '../AcademicChrome'
import AvatarMenu from './AvatarMenu'
import Onboarding from './Onboarding'
import ReportsPanel from './ReportsPanel'
import { useCoursePaths, useWikiBase } from './wiki/useWikiBase'

const MONO  = '"Space Mono", "Courier New", monospace'
const SERIF = '"DM Serif Display", Georgia, serif'

// Student submission review (WP6). Deliberately a separate route and chunk from
// ReviewQueue: that one is the staff *authoring* path (ingest proposals), this
// is the student *contribution* path. Different reviewers — TAs live here and
// should never need the ingest portal — and different failure modes.
//
// Everything shown comes from the submission_review_queue view, which joins a
// claim to its gap and runs the stored precheck. The view is security_invoker,
// so a TA sees exactly what RLS permits and nothing is fetched client-side that
// the database would not already release.
//
// `route` is the whole point of the layout below. A TA's scarce resource is
// attention, not clicks:
//   BLOCKED     — precheck found a hard fault. Needs no reading at all.
//   warnings    — read, but the specific thing to look at is named.
//   light check — a green gap that passed. Confirm the number matches the source.
//   full read   — everything else: does the source actually say this?
// That last question is the only one precheck cannot answer, and it is the job.
// Submissions not yet compared with their source are held in their own group
// ABOVE the triage routes rather than hidden: a submission that vanishes from
// the queue because a check failed is far worse than one that shows up
// unchecked.
const UNCHECKED = 'awaiting source check'

const ROUTES = [
  ['BLOCKED',     'Blocked by precheck',  'No reading needed — send back with the findings.', '#c0392b'],
  ['warnings',    'Warnings',             'Read, focusing on what precheck flagged.',         '#b8860b'],
  ['full read',   'Full read',            'Does the source actually say this?',               'var(--pk)'],
  ['light check', 'Light check',          'Green gap, clean precheck — confirm the figure.',  '#2e7d32'],
  ['not checked', 'Not yet prechecked',   'Run precheck before reading.',                     'var(--tx2)'],
]

const SEV = { block: '#c0392b', warn: '#b8860b' }

const shortDate = iso => new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })

// An unrecorded verdict reads as unknown, never as agreement.
const VERDICT = {
  agrees:   { label: 'summary matches',  colour: '#2e7d32' },
  minor:    { label: 'minor issues',     colour: '#b8860b' },
  diverges: { label: 'summary diverges', colour: '#c0392b' },
  unclear:  { label: 'unclear',          colour: '#b8860b' },
}

export default function SubmissionsQueue() {
  // No staffEnrollments here on purpose: this queue spans courses and takes
  // each decision's course from its own row. See notify() below.
  const { courseClient, session, course: urlCourse } = useOutletContext()
  const courseId = urlCourse?.course_id

  // TA review sections (2026-09-08): surname ranges per TA, stored in
  // review_sections. The queue defaults a TA to their own third with an
  // Everyone tab one tap away — a soft division of labour, never a wall.
  const [sections, setSections] = useState([])
  const [sectionSummary, setSectionSummary] = useState([])
  const [sectionTab, setSectionTab] = useState('mine') // 'mine' | 'all'

  // Submissions and reports are one queue (2026-09-09): both are "a student
  // sent you something, judge it and answer", for the same TAs. They were two
  // routes and two buttons, so a TA had two inboxes to remember. ?tab=reports
  // keeps the retired /reports URL working as a redirect.
  const [params] = useSearchParams()
  const [topTab, setTopTab] = useState(params.get('tab') === 'reports' ? 'reports' : 'submissions')
  const [openReports, setOpenReports] = useState(null)
  useEffect(() => {
    if (!courseId) return
    let live = true
    courseClient.from('page_reports')
      .select('id', { count: 'exact', head: true })
      .eq('course_id', courseId).eq('status', 'open')
      .then(({ count }) => { if (live) setOpenReports(count ?? 0) })
    return () => { live = false }
  }, [courseClient, courseId])
  const WIKI_BASE = useWikiBase()
  const paths = useCoursePaths()
  const { courseCode } = useParams()
  const [tourOpen, setTourOpen] = useState(false)
  const [rows, setRows] = useState(null)      // null = loading
  const [openId, setOpenId] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [untold, setUntold] = useState([])
  const [notice, setNotice] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await courseClient
      .from('submission_review_queue')
      .select('*')
      .order('submitted_at', { ascending: true })
    if (error) { setNotice(error.message); setRows([]); return }
    setRows(data ?? [])
  }, [courseClient])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!session || !courseCode) return
    let cancelled = false
    ;(async () => {
      const { data: course } = await courseClient.from('courses')
        .select('id').ilike('code', courseCode).maybeSingle()
      if (!course) return
      const { data } = await courseClient.from('review_sections')
        .select('ta_email, label, surname_from, surname_to').eq('course_id', course.id)
      if (!cancelled) setSections(data ?? [])
      // Who owes what, for whoever is NOT one of the sectioned TAs — the
      // instructor, whose own email is in no band, previously saw the queue
      // undifferentiated with no way to tell whose third was backing up
      // (Norm, 2026-09-21). Counts only; the banding needs student names,
      // which live in a schema the browser cannot reach.
      const { data: sum } = await courseClient
        .rpc('submission_sections_summary', { p_course_id: course.id })
      if (!cancelled) setSectionSummary(sum ?? [])
    })()
    return () => { cancelled = true }
  }, [session, courseCode, courseClient])

  // Decisions the student was never told about — a failed send leaves the
  // decision standing and the student waiting, with nothing on screen to say
  // so. This strip is the only place that surfaces it.
  const loadUntold = useCallback(() => {
    courseClient.from('unnotified_decisions').select('*')
      .then(({ data }) => setUntold(data ?? []))
  }, [courseClient])
  useEffect(() => { loadUntold() }, [loadUntold])

  // Send (or re-send) the decision email for one claim. Returns a suffix for
  // the notice line.
  //
  // The course comes from the ROW, not from the caller's enrollments. This
  // queue is deliberately not course-filtered — it selects the view with no
  // course predicate and lets RLS scope it — so someone staffing PSY240 and
  // PSY309 sees both courses interleaved in one list. The old
  // `staffEnrollments[0]?.course_id` therefore stamped every notification with
  // whichever course happened to sort first, which with course-routed Reply-To
  // could address a PSY309 student's reply to psy240@radlab.zone. A picker
  // would not fix it either: the reviewer would have to keep it in sync with
  // whichever row they were acting on. Both views feeding this now carry
  // course_id (20260831_submission_queue_course_id).
  // Accepting is the trigger for drafting the page section FROM THE SOURCE
  // (api/integrate-claim). It lands as a pending proposal in the review queue,
  // never on the page — and it reports back whether the student's summary
  // actually matches the paper, which is a misreading check a TA would
  // otherwise have to do by reading the paper themselves.
  // The review-time comparison: read the paper, judge the student's summary
  // against it, and keep the drafted section. Nothing is filed and nothing is
  // decided — this exists so the TA sees the comparison BEFORE choosing.
  const compare = useCallback(async (claimId) => {
    setBusyId(claimId); setNotice(null)
    try {
      const rsp = await fetch('/api/integrate-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ claim_id: claimId, file: false }),
      })
      const out = await rsp.json().catch(() => ({}))
      setBusyId(null)
      if (!rsp.ok) return setNotice(out.error ?? `Comparison failed (${rsp.status})`)
      if (!out.ok) return setNotice(out.note ?? 'The source does not cover this gap.')
      load()
    } catch (err) {
      setBusyId(null); setNotice(err.message)
    }
  }, [session, load])

  // Staff source capture (2026-12-03). Over half the queue had no source text,
  // because the student never ran the capture on the gap board, so "Compare
  // with source" had nothing to read and the TA had to read the paper cold.
  // Most of those DOIs have a free copy; the TA can now fetch it, or upload
  // the PDF they found, and the comparison runs straight after. The same
  // endpoint the student uses (api/claim-source), asked as staff; it also
  // refuses a free copy that turns out to be a different paper.
  const captureSource = useCallback(async (claimId, body) => {
    const rsp = await fetch('/api/claim-source', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ claim_id: claimId, as_staff: true, ...body }),
    })
    const out = await rsp.json().catch(() => ({}))
    return rsp.ok && out.ok ? { ok: true, out } : { ok: false, error: out.error ?? `Could not get the paper (${rsp.status})` }
  }, [session])

  const runCompare = useCallback(async (claimId) => {
    const rsp = await fetch('/api/integrate-claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ claim_id: claimId, file: false }),
    })
    const out = await rsp.json().catch(() => ({}))
    if (!rsp.ok) return out.error ?? `comparison failed (${rsp.status})`
    if (!out.ok) return out.note ?? 'the source does not cover this gap'
    return null
  }, [session])

  const fetchSource = async (row, file) => {
    setBusyId(row.claim_id); setNotice(null)
    let body = { doi: row.source_doi }
    if (file) {
      const path = `claims/staff/${row.claim_id}/${Date.now()}.pdf`
      const { error: upErr } = await courseClient.storage.from('ingest-pdfs')
        .upload(path, file, { contentType: 'application/pdf' })
      if (upErr) { setBusyId(null); return setNotice(`Upload failed: ${upErr.message}`) }
      body = { pdf_path: path }
    }
    const got = await captureSource(row.claim_id, body)
    if (!got.ok) { setBusyId(null); return setNotice(`${row.page_slug}: ${got.error}`) }
    const what = got.out.title ? `“${got.out.title}”` : 'the paper'
    const err = await runCompare(row.claim_id)
    setBusyId(null)
    setNotice(err
      ? `${row.page_slug}: got ${what}, but the comparison did not run (${err}). Press Compare with source.`
      : `${row.page_slug}: got ${what} and compared it with the summary.`)
    load()
  }

  // Every card in view with a DOI and no source, one at a time: fetch, then
  // compare. Sequential on purpose (each is up to a minute of server work) and
  // stoppable; a failure is counted and the run moves on.
  const [batch, setBatch] = useState(null)   // { done, total, got, failed } while running
  const stopBatch = useRef(false)
  const fetchAllMissing = async (targets) => {
    stopBatch.current = false
    let got = 0, failed = 0
    setNotice(null)
    for (let i = 0; i < targets.length; i++) {
      if (stopBatch.current) break
      setBatch({ done: i, total: targets.length, got, failed })
      const r = await captureSource(targets[i].claim_id, { doi: targets[i].source_doi })
      if (r.ok) { got++; await runCompare(targets[i].claim_id) } else failed++
    }
    setBatch(null)
    setNotice(`Fetched and compared ${got}; ${failed} had no readable free copy (upload the PDF, or read the paper).`)
    load()
  }

  const draft = useCallback(async (claimId) => {
    try {
      const rsp = await fetch('/api/integrate-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ claim_id: claimId }),
      })
      const out = await rsp.json().catch(() => ({}))
      if (!rsp.ok) return ` · NOT DRAFTED (${out.error ?? rsp.status}) — add it to the page by hand`
      if (!out.ok) return ` · not drafted: ${out.note ?? 'the source does not cover this gap'}`
      const flag = out.divergence === 'diverges'
        ? ' · ⚠ the student’s summary DIVERGES from the paper — read the note'
        : ''
      return ` · drafted into the review queue${flag}`
    } catch (err) {
      return ` · NOT DRAFTED (${err.message})`
    }
  }, [session])

  const notify = useCallback(async (claimId, courseId) => {
    if (!courseId) return ' · EMAIL NOT SENT (row has no course — reload the page)'
    try {
      const rsp = await fetch('/api/claim-notify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ claim_id: claimId, course_id: courseId }),
      })
      const out = await rsp.json().catch(() => ({}))
      if (rsp.ok && out.sent && out.stamped === false) {
        // Mail delivered but the record did not stick — do NOT invite a resend,
        // that would mail the student a second time.
        return ` · emailed, but NOT RECORDED (${out.warning ?? 'unknown'})`
      }
      return rsp.ok && out.sent
        ? ' · student emailed'
        : ` · EMAIL FAILED (${out.error ?? rsp.status}) — retry from "Not yet told" below`
    } catch (e) {
      return ` · EMAIL FAILED (${e.message}) — retry from "Not yet told" below`
    }
  }, [session])

  const recheck = async (row) => {
    setBusyId(row.claim_id); setNotice(null)
    const { error } = await courseClient.rpc('run_precheck', { p_claim_id: row.claim_id })
    setBusyId(null)
    if (error) return setNotice(error.message)
    load()
  }

  // Accept and send-back both write only to gap_claims.status. Nothing here
  // touches wiki_pages — accepting a submission marks the student's work done;
  // landing the prose on the page is still a review_proposal() step, because a
  // page write must carry provenance and this table does not supply one.
  const decide = async (row, status) => {
    let note = null
    if (status === 'claimed') {
      // Seed the box with the source comparison when it found a divergence.
      // The reviewer has just read a precise account of where the summary
      // departs from the paper; making them retype it is how specific feedback
      // decays into "please revise". Editable and never automatic — it is a
      // starting point, and the TA owns what the student actually receives.
      const seed = row.integration_verdict === 'diverges' && row.integration_note
        ? `Checked against the source you cited:\n\n${row.integration_note}\n\nPlease revise and resubmit.`
        : ''
      note = window.prompt(
        `Send "${row.page_slug}" back to ${row.student}?\n\nWhat should they fix? (shown to the student)`,
        seed
      )
      if (note == null) return
      if (!note.trim()) return setNotice('Send-back cancelled — a reason is required.')
    }
    setBusyId(row.claim_id); setNotice(null)
    const patch = { status, note, resolved_at: status === 'accepted' ? new Date().toISOString() : null }
    const { error } = await courseClient.from('gap_claims').update(patch).eq('id', row.claim_id)
    if (error) { setBusyId(null); return setNotice(error.message) }

    // Tell the student. The decision is already written, so a mail failure
    // must not read as the decision failing — it is reported as its own line.
    // Without this the send-back note reaches nobody: it lands on the gap
    // board, and no student refreshes a board on the off-chance.
    const mail = await notify(row.claim_id, row.course_id)
    const drafted = status === 'accepted' ? await draft(row.claim_id) : ''
    setBusyId(null)
    setNotice((status === 'accepted' ? `Accepted — ${row.page_slug}` : `Sent back — ${row.page_slug}`) + mail + drafted)
    load(); loadUntold()
  }

  const resend = async (row) => {
    setBusyId(row.claim_id); setNotice(null)
    const mail = await notify(row.claim_id, row.course_id)
    setBusyId(null)
    setNotice(`${row.page_slug} → ${row.student_email}${mail}`)
    loadUntold()
  }

  // Not yet compared with its source: shown FIRST and separately, so a
  // reviewer never reads a submission believing it was checked when it was
  // not. Held out of the triage routes rather than hidden — a submission that
  // disappears because a check failed is worse than one that arrives
  // unchecked.
  const myEmail = (session?.user?.email ?? '').toLowerCase()
  const mySection = sections.find(x => x.ta_email.toLowerCase() === myEmail) ?? null

  // Which section does a row belong to? By the LAST word of the student's
  // name. Rows we cannot classify (no name — the view falls back to the
  // email) belong to EVERYONE's "mine": a submission must never be
  // invisible to its reviewer.
  const rowInSection = (row, sec) => {
    const name = String(row.student ?? '').trim()
    if (!name || name.includes('@') || !name.includes(' ')) return true
    const surname = name.split(/\s+/).pop().toUpperCase()
    const ch = surname.charAt(0)
    return ch >= sec.surname_from.toUpperCase() && ch <= sec.surname_to.toUpperCase()
  }

  const sectionRows = (mySection && sectionTab === 'mine')
    ? (rows ?? []).filter(r => rowInSection(r, mySection))
    : (rows ?? [])

  const unchecked = sectionRows.filter(r => r.integration_status !== 'reviewed' && r.has_source)
  const uncheckedIds = new Set(unchecked.map(r => r.claim_id))
  const grouped = [
    ...(unchecked.length ? [{
      key: UNCHECKED, colour: 'var(--tx2)', label: 'Awaiting source check',
      hint: 'Compare with the cited source before deciding — it usually runs on submission.',
      items: unchecked,
    }] : []),
    ...ROUTES.map(([key, label, hint, colour]) => ({
      key, label, hint, colour,
      items: sectionRows.filter(r => r.route === key && !uncheckedIds.has(r.claim_id)),
    })).filter(g => g.items.length > 0),
  ]

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', padding: '32px 20px 80px' }}>
      <div style={{ maxWidth: 940, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <AcademicEyebrow to={paths.home} />
          {session && (
            <AvatarMenu client={courseClient} fgEmail={session.user.email}
                        courseCode={courseCode} isStaff onTour={() => setTourOpen(true)} />
          )}
        </div>
        {session && (
          <Onboarding client={courseClient} courseCode={courseCode} isStaff
                      tourOpen={tourOpen} onTourClose={() => setTourOpen(false)} />
        )}
        <h1 style={S.title}>Student queue</h1>
        <div style={S.sectionTabs}>
          <button style={S.sectionTab(topTab === 'submissions')} onClick={() => setTopTab('submissions')}>
            Submissions{rows ? ` · ${rows.length}` : ''}
          </button>
          <button style={S.sectionTab(topTab === 'reports')} onClick={() => setTopTab('reports')}>
            Reports{openReports != null ? ` · ${openReports}` : ''}
          </button>
        </div>

        {topTab === 'reports' ? (
          <ReportsPanel courseClient={courseClient} courseId={courseId}
                        wikiBase={WIKI_BASE} onCountChange={setOpenReports} />
        ) : (
        <>
        <p style={S.sub}>
          Mechanical faults are caught before you read anything. What is left is the one question
          precheck cannot answer: <strong>does the source actually say this?</strong>{' '}
          <Link to={paths.sub('review')} style={S.link}>Ingest proposals are reviewed separately →</Link>
        </p>
        {/* The oversight view: shown to staff who are in no section — the
            instructor — since a TA already has their own tabs below. A section
            that is quietly backing up is the thing worth seeing first, so
            "waiting over 48h" sits beside the pending count rather than
            behind it. */}
        {!mySection && sectionSummary.length > 0 && topTab === 'submissions' && (
          <div style={S.summaryStrip}>
            {sectionSummary.map((s) => (
              <div key={s.ta_email} style={S.summaryCard}>
                <p style={S.summaryWho}>
                  {s.label} · {s.ta_email.split('@')[0].split('.')[0]}
                </p>
                <p style={S.summaryNums}>
                  <span style={S.summaryPending}>{s.pending}</span> waiting
                  {s.over_48h > 0 && <span style={S.summaryStale}> · {s.over_48h} over 48h</span>}
                </p>
                <p style={S.summaryDone}>{s.addressed} addressed</p>
              </div>
            ))}
            <div style={S.summaryCard}>
              <p style={S.summaryWho}>Queue total</p>
              <p style={S.summaryNums}><span style={S.summaryPending}>{(rows ?? []).length}</span> waiting</p>
              <p style={S.summaryDone}>a submission in no band shows to everyone</p>
            </div>
          </div>
        )}

        {mySection && (
          <div style={S.sectionTabs}>
            <button style={S.sectionTab(sectionTab === 'mine')} onClick={() => setSectionTab('mine')}>
              My section · {mySection.label} · {(rows ?? []).filter(r => rowInSection(r, mySection)).length}
            </button>
            <button style={S.sectionTab(sectionTab === 'all')} onClick={() => setSectionTab('all')}>
              Everyone · {(rows ?? []).length}
            </button>
            <span style={S.sectionHint}>
              {sections.map(x => `${x.label} ${x.ta_email.split('@')[0].split('.')[0]}`).join(' · ')}
            </span>
          </div>
        )}

        {rows === null && <p style={{ ...S.sub, marginTop: 20 }}>Loading…</p>}

        {rows !== null && rows.length === 0 && (
          <p style={{ ...S.sub, marginTop: 24 }}>
            Nothing awaiting review. Submissions appear here once a student marks a claimed gap as
            submitted.
          </p>
        )}

        {untold.length > 0 && (
          <section style={S.untoldBox}>
            <h2 style={{ ...S.h2, color: '#c0392b', marginTop: 0 }}>
              Not yet told <span style={S.dim}>· {untold.length}</span>
            </h2>
            <p style={{ ...S.sub, fontSize: 14 }}>
              These decisions are recorded, but the notification email did not send — so the student
              is still waiting. Resend, or tell them directly.
            </p>
            {untold.map(u => (
              <div key={u.claim_id} style={S.untoldRow}>
                <span style={{ fontFamily: MONO, fontSize: 12.5 }}>
                  {u.status === 'accepted' ? 'accepted' : 'sent back'} · {u.page_title ?? u.page_slug}
                </span>
                <span style={S.dim}>{u.student_email}</span>
                <button style={S.resendBtn} disabled={busyId === u.claim_id}
                        onClick={() => resend(u)}>
                  {busyId === u.claim_id ? 'sending…' : 'resend'}
                </button>
              </div>
            ))}
          </section>
        )}

        {(() => {
          const missing = sectionRows.filter(r => !r.has_source && r.source_doi)
          if (!missing.length && !batch) return null
          return (
            <div style={S.batchBox}>
              <span style={{ ...S.sub, margin: 0 }}>
                {batch
                  ? `Getting papers: ${batch.done} of ${batch.total} · ${batch.got} found · ${batch.failed} not found`
                  : `${missing.length} submission${missing.length === 1 ? ' has' : 's have'} a DOI but no source text yet.`}
              </span>
              {batch
                ? <button style={S.compareBtn} onClick={() => { stopBatch.current = true }}>Stop</button>
                : <button style={S.compareBtn} disabled={busyId != null} onClick={() => fetchAllMissing(missing)}>
                    Fetch and compare them all
                  </button>}
            </div>
          )
        })()}

        {grouped.map(g => (
          <section key={g.key}>
            <h2 style={{ ...S.h2, color: g.colour }}>
              {g.label} <span style={S.dim}>· {g.items.length}</span>
            </h2>
            <p style={{ ...S.sub, fontSize: 14 }}>{g.hint}</p>

            {g.items.map(row => {
              const open = openId === row.claim_id
              // Read the stored verdict. This used to regex the note for the word
              // "diverge", so a note that correctly described three contradictions
              // without using that word rendered as "summary matches" — a check
              // that fails towards reassurance is worse than no check.
              const verdict = row.integration_verdict ?? null
              return (
                <article key={row.claim_id} style={S.card}>
                  <button style={S.cardHead} onClick={() => setOpenId(open ? null : row.claim_id)}>
                    <span style={{ textAlign: 'left', minWidth: 0 }}>
                      <span style={S.slug}>
                        {row.page_slug}{row.section ? ` › ${row.section}` : ''}
                        {row.previously_sent_back && <span style={S.resubTag}>resubmission</span>}
                      </span>
                      <span style={S.metaLine}>
                        {row.student} · {row.difficulty}
                        {row.tier ? ` · tier ${row.tier}` : ''}
                        {row.finding_count > 0 ? ` · ${row.finding_count} finding${row.finding_count === 1 ? '' : 's'}` : ''}
                      </span>
                    </span>
                    <span style={S.chev}>{open ? '▾' : '▸'}</span>
                  </button>

                  {open && (
                    <div style={{ padding: '0 14px 14px' }}>
                      {/* Opens the exact section the gap sits in, so the ask can be read in
                          context while judging the submission. New tab on purpose — losing
                          the queue mid-review is how a reviewer loses their place. */}
                      <p style={{ margin: '0 0 12px' }}>
                        <a href={row.review_url} target="_blank" rel="noopener noreferrer" style={S.link}>
                          Open {row.page_slug}{row.section ? ` › ${row.section}` : ''} in the wiki ↗
                        </a>
                      </p>

                      {/* A resubmission, with the one note the student was given. The
                          send-back's note and date stay on the claim when the student
                          resubmits (20260925_resubmission_clears_stale_check), so the
                          reviewer can check the revision against what was asked for.
                          Sends-back before 2026-09-21 have a note but no date. */}
                      {row.previously_sent_back && (
                        <div style={S.resubBox}>
                          <p style={{ ...S.colLabel, margin: 0 }}>
                            Resubmission · sent back
                            {row.previous_decided_at ? ` ${shortDate(row.previous_decided_at)}` : ''}
                            {row.previous_reviewer ? ` by ${row.previous_reviewer}` : ''}
                          </p>
                          <p style={{ ...S.sub, fontSize: 14, margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>
                            {row.previous_note ?? 'No note was recorded with the send-back.'}
                          </p>
                        </div>
                      )}

                      <p style={S.colLabel}>The ask</p>
                      <p style={{ ...S.sub, marginTop: 0 }}>{row.ask}</p>

                      {row.findings?.length > 0 && (
                        <>
                          <p style={{ ...S.colLabel, marginTop: 14 }}>Precheck</p>
                          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                            {row.findings.map((f, i) => (
                              <li key={i} style={{ ...S.finding, borderColor: SEV[f.severity] ?? 'var(--bd)' }}>
                                <span style={{ ...S.badge, color: SEV[f.severity], border: `1px solid ${SEV[f.severity]}` }}>
                                  {f.severity}
                                </span>{' '}
                                <code style={{ fontFamily: MONO, fontSize: 12 }}>{f.code}</code>
                                <span style={{ display: 'block', fontSize: 14, marginTop: 3 }}>{f.detail}</span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}

                      <div style={{ ...S.split, marginTop: 14 }}>
                        <div>
                          <p style={S.colLabel}>Submission</p>
                          <p style={S.pre}>{row.submitted_text || '—'}</p>
                        </div>
                        <div>
                          <p style={S.colLabel}>What this source cannot tell us</p>
                          <p style={S.pre}>{row.limitation || '—'}</p>
                        </div>
                      </div>

                      {/* Against the source. The one question precheck cannot answer,
                          answered BEFORE the decision rather than after it: does the
                          summary say what the paper says? The drafted section is what
                          would enter the Guide on accept, shown here so it is judged,
                          not discovered afterwards. */}
                      <div style={S.compareBox}>
                        <div style={S.compareHead}>
                          <p style={{ ...S.colLabel, margin: 0 }}>Against the source</p>
                          {row.integration_status === 'reviewed' && (
                            <span style={{ ...S.verdict,
                              color: VERDICT[verdict]?.colour ?? 'var(--tx2)',
                              borderColor: VERDICT[verdict]?.colour ?? 'var(--bd)' }}>
                              {VERDICT[verdict]?.label ?? 'verdict not recorded'}
                            </span>
                          )}
                          <button style={S.compareBtn}
                                  disabled={busyId === row.claim_id || !row.has_source}
                                  onClick={() => compare(row.claim_id)}>
                            {busyId === row.claim_id ? 'reading the paper…'
                              : row.integration_status === 'reviewed' ? 'Check again' : 'Compare with source'}
                          </button>
                        </div>

                        {!row.has_source && (
                          <p style={{ ...S.sub, fontSize: 14, margin: '8px 0 0' }}>
                            No source text was captured for this submission.{' '}
                            {row.source_doi ? 'Fetch the paper from its DOI, or upload' : 'Upload'} the PDF
                            if you have it, and the comparison runs straight after. Otherwise read the
                            cited paper yourself.
                          </p>
                        )}

                        {/* Also offered when a source exists: the captured text can be the
                            wrong paper, and the note above is the only place that shows. */}
                        <div style={{ ...S.compareHead, marginTop: 8 }}>
                          {row.source_doi && (
                            <button style={{ ...S.compareBtn, marginLeft: 0 }}
                                    disabled={busyId === row.claim_id || batch != null}
                                    onClick={() => fetchSource(row)}>
                              {row.has_source ? 'Fetch the paper again' : 'Fetch the paper from its DOI'}
                            </button>
                          )}
                          <label style={{ ...S.compareBtn, marginLeft: 0,
                                          opacity: busyId === row.claim_id || batch != null ? 0.5 : 1 }}>
                            {row.has_source ? 'Replace with a PDF' : 'Upload the PDF'}
                            <input type="file" accept="application/pdf" style={{ display: 'none' }}
                                   disabled={busyId === row.claim_id || batch != null}
                                   onChange={(e) => {
                                     const f = e.target.files?.[0]
                                     e.target.value = ''
                                     if (f) fetchSource(row, f)
                                   }} />
                          </label>
                        </div>

                        {row.integration_note && (
                          <p style={{ ...S.sub, fontSize: 14, margin: '10px 0 0',
                                      color: verdict === 'diverges' ? SEV.block : 'var(--tx)' }}>
                            {row.integration_note}
                          </p>
                        )}

                        {row.integration_draft && (
                          <>
                            <p style={{ ...S.colLabel, marginTop: 12 }}>
                              Drafted from the paper — this is what accepting files for review
                            </p>
                            <p style={S.pre}>{row.integration_draft}</p>
                          </>
                        )}
                      </div>

                      <p style={{ ...S.metaLine, marginTop: 10 }}>
                        {row.source_doi
                          ? <a href={`https://doi.org/${row.source_doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, '')}`}
                               target="_blank" rel="noopener noreferrer" style={S.link}>{row.source_doi} ↗</a>
                          : row.source_url
                            ? <a href={row.source_url} target="_blank" rel="noopener noreferrer" style={S.link}>{row.source_url} ↗</a>
                            : 'no identifier supplied'}
                      </p>

                      <div style={S.actions}>
                        <button style={S.primary} disabled={busyId === row.claim_id}
                                onClick={() => decide(row, 'accepted')}>
                          {busyId === row.claim_id ? 'Working…' : 'Accept'}
                        </button>
                        <button style={S.danger} disabled={busyId === row.claim_id}
                                onClick={() => decide(row, 'claimed')}>
                          Send back
                        </button>
                        <button style={S.secondary} disabled={busyId === row.claim_id}
                                onClick={() => recheck(row)}>
                          Re-run precheck
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              )
            })}
          </section>
        ))}

        {notice && <p style={S.notice}>{notice}</p>}
        </>
        )}
      </div>
    </div>
  )
}

const S = {
  untoldBox: { border: '1px solid #c0392b', borderRadius: 12, padding: '12px 16px', margin: '18px 0' },
  untoldRow: { display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', padding: '5px 0', borderBottom: '1px dotted var(--bd)' },
  resendBtn: { marginLeft: 'auto', fontFamily: MONO, fontSize: 12, padding: '4px 12px', borderRadius: 14, border: '1px solid #c0392b', background: 'none', color: '#c0392b', cursor: 'pointer' },
  eyebrow: { fontFamily: MONO, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', color: 'var(--pkd)' },
  eyebrowLink: { color: 'inherit', textDecoration: 'none' },
  title: { fontFamily: SERIF, fontSize: 28, color: 'var(--tx)', margin: '2px 0 4px' },
  sub: { fontSize: 14, color: 'var(--tx2)', lineHeight: 1.5 },
  dim: { color: 'var(--tx2)', fontWeight: 400 },
  link: { fontSize: 14, color: 'var(--pkd)' },
  notice: { color: 'var(--pkd)', marginTop: 14, fontFamily: MONO, fontSize: 14, lineHeight: 1.5 },

  h2: { fontFamily: SERIF, fontSize: 28, margin: '30px 0 2px' },

  card: { background: 'var(--bgc)', border: '1px solid var(--bd)', borderRadius: 12, marginTop: 10 },
  cardHead: { width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '12px 14px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--tx)' },
  slug: { display: 'block', fontFamily: MONO, fontSize: 14, color: 'var(--tx)', overflowWrap: 'anywhere' },
  metaLine: { display: 'block', fontSize: 12, color: 'var(--tx2)', marginTop: 2 },
  resubTag: {
    marginLeft: 8, fontFamily: MONO, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase',
    padding: '1px 7px', borderRadius: 20, border: '1px solid var(--pk)', color: 'var(--pkd)', verticalAlign: 'middle',
  },
  resubBox: { margin: '0 0 14px', padding: '10px 12px', borderRadius: 10, background: 'var(--bg)', borderLeft: '3px solid var(--pk)' },
  chev: { color: 'var(--tx2)', fontSize: 14 },
  badge: { fontFamily: MONO, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', padding: '2px 6px', borderRadius: 20 },

  compareBox: { marginTop: 14, padding: '12px 14px', borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--bd)' },
  compareHead: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  batchBox: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 16, padding: '8px 16px', borderRadius: 12, border: '1px solid var(--bd)', background: 'var(--bgc)' },
  compareBtn: {
    marginLeft: 'auto', fontFamily: MONO, fontSize: 12, padding: '6px 13px', borderRadius: 16,
    border: '1px solid var(--bd)', background: 'var(--bgc)', color: 'var(--tx)', cursor: 'pointer',
  },
  verdict: {
    fontFamily: MONO, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase',
    padding: '3px 9px', borderRadius: 12, border: '1px solid',
  },
  finding: { border: '1px solid', borderRadius: 8, padding: '7px 10px', marginBottom: 6, color: 'var(--tx)' },

  split: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 },
  colLabel: { fontFamily: MONO, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--tx2)', margin: '0 0 6px' },
  pre: { fontFamily: MONO, fontSize: 12, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: 'var(--bg)', border: '1px solid var(--bd)', borderRadius: 8, padding: 12, maxHeight: 340, overflowY: 'auto', color: 'var(--tx)', margin: 0 },

  actions: { display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' },
  primary: { fontSize: 14, fontWeight: 600, padding: '9px 16px', borderRadius: 24, border: 'none', background: 'var(--pkd)', color: '#fff', cursor: 'pointer' },
  secondary: { fontSize: 14, fontWeight: 600, padding: '9px 16px', borderRadius: 24, border: '1px solid var(--bd)', background: 'var(--bgc)', color: 'var(--tx)', cursor: 'pointer' },
  danger: { fontSize: 14, fontWeight: 600, padding: '9px 16px', borderRadius: 24, border: '1px solid rgba(192,57,43,.35)', background: 'none', color: '#c0392b', cursor: 'pointer' },
  sectionTabs: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '14px 0 4px' },
  sectionTab: (active) => ({
    fontFamily: MONO, fontSize: 12, letterSpacing: 0.5, padding: '7px 14px', borderRadius: 18,
    border: '1px solid ' + (active ? 'var(--pk)' : 'var(--bd)'), cursor: 'pointer',
    background: active ? 'var(--pkd)' : 'var(--bgc)', color: active ? '#fff' : 'var(--tx2)',
  }),
  sectionHint: { fontFamily: MONO, fontSize: 11, color: 'var(--tx3)' },
  summaryStrip: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: 10, margin: '16px 0 4px' },
  summaryCard: { background: 'var(--bgc)', border: '1px solid var(--bd)', borderRadius: 10, padding: '10px 12px' },
  summaryWho: { fontFamily: MONO, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--tx3)', margin: 0 },
  summaryNums: { fontSize: 14, color: 'var(--tx)', margin: '5px 0 0' },
  summaryPending: { fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' },
  summaryStale: { color: '#c0392b', fontSize: 13 },
  summaryDone: { fontSize: 12.5, color: 'var(--tx2)', margin: '3px 0 0' },
}
