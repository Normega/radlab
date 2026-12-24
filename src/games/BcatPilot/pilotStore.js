// ── BCAT scanner pilot: saving and reading back ─────────────────────────────
//
// Three append-only tables (supabase/migrations/..._bcat_pilot_tables.sql): bcat_pilot_runs, bcat_pilot_trials,
// bcat_pilot_results. The rules are the live task's (BcatThreshold/dbStore.js): a run that is not stored never starts,
// a trial is sent at once and retried in the background, a permanent failure stops the session, and the participant
// is never told they are done while anything is unsaved. Each insert is built from an explicit column list.
// The study id, schedule and account are added here; is_test and received_at are set by the database.

export const TABLES = Object.freeze({ runs: 'bcat_pilot_runs', trials: 'bcat_pilot_trials', results: 'bcat_pilot_results' })
export const COLUMNS = Object.freeze({
  bcat_pilot_runs: ['id', 'root_run_id', 'resumed_from', 'started_at', 'kind', 'session_number', 'instruction', 'circle_position', 'seed', 'version',
    'engine_version', 'config_hash', 'config', 'session1_result_id', 'frame_period_ms', 'client', 'fullscreen'],
  bcat_pilot_trials: ['run_id', 'seq', 'phase', 'arm', 'trial_kind', 'run_number', 'item', 'repeat_of', 'cell', 'is_change', 'magnitude', 'log_ratio',
    'changed_pulse_s', 'response', 'response_key', 'rt_ms', 'question_onset_ms', 'outcome', 'confidence', 'confidence_rt_ms', 'interrupted',
    'interruption_reasons', 'used_for_size', 'after_reload', 'compliant', 'compliance_coverage', 'compliance_skip', 'noncompliant_streak', 'reminder_shown',
    'reminder_page_shown', 'practice_gate', 'fixed_sizes', 'engine', 'timing', 'key_events', 'focus_events', 'wallclock_start'],
  bcat_pilot_results: ['run_id', 'root_run_id', 'session_number', 'completed_at', 'status', 'n_rows', 'n_interrupted', 'n_no_change', 'n_false_alarms',
    'size_speeding', 'size_slowing', 'sizes', 'readout', 'practice', 'elapsed_ms', 'fullscreen'],
})
const SAVED_ON = {
  bcat_pilot_runs: 'bcat_pilot_runs_pkey', bcat_pilot_trials: 'bcat_pilot_trials_run_id_seq_key', bcat_pilot_results: 'bcat_pilot_results_run_id_key',
}

export class StoreError extends Error { constructor(kind, message) { super(message); this.name = 'StoreError'; this.kind = kind } }

export function toRow(table, record, ctx) {
  const cols = COLUMNS[table]
  const unknown = Object.keys(record).filter(k => !cols.includes(k))
  if (unknown.length) throw new Error(`${table}: no column for ${unknown.join(', ')}`)
  const row = Object.fromEntries(cols.map(c => [c, record[c] === undefined ? null : record[c]]))
  return { ...row, user_id: ctx.userId, study_id: ctx.studyId, schedule_id: ctx.scheduleId }
}

/** 'saved' | 'conflict' | 'transient' | 'permanent' */
export function classify(table, error) {
  if (!error) return 'saved'
  const code = String(error.code ?? '')
  if (code === '23505') return String(error.message).includes(`"${SAVED_ON[table]}"`) ? 'saved' : 'conflict'
  if (!code || /^(08|53)/.test(code) || ['40001', '40P01', '57014', 'PGRST000', 'PGRST001', 'PGRST002', 'PGRST003'].includes(code)) return 'transient'
  return 'permanent'
}

async function insertInto(db, table, row) {
  if (table === 'bcat_pilot_runs') { const { error } = await db.from('bcat_pilot_runs').insert(row); return error }
  if (table === 'bcat_pilot_trials') { const { error } = await db.from('bcat_pilot_trials').insert(row); return error }
  const { error } = await db.from('bcat_pilot_results').insert(row)
  return error
}

export function createPilotStore({ db, userId, studyId, scheduleId, retry = {}, sleep = ms => new Promise(r => setTimeout(r, ms)) }) {
  if (!db || typeof db.from !== 'function') throw new StoreError('no_client', 'a database client is required')
  for (const [k, v] of Object.entries({ userId, studyId, scheduleId })) if (typeof v !== 'string' || !v) throw new StoreError('no_context', `${k} is required`)
  const ctx = { userId, studyId, scheduleId }, R = { attempts: 6, baseMs: 500, maxMs: 8000, ...retry }, jobs = []
  let problem = null
  async function send(job) {
    for (let n = 0; n < R.attempts; n++) {
      let error
      try { error = await insertInto(db, job.table, job.row) } catch (e) { error = { message: String(e?.message || e) } }
      const kind = classify(job.table, error)
      if (kind === 'saved') { job.state = 'saved'; return }
      if (kind !== 'transient') {
        job.state = 'failed'
        problem ||= new StoreError(kind, `${job.table} insert failed (${kind}): ${error.message}`)
        console.warn(`${job.table} insert failed`, error)
        return
      }
      if (n + 1 < R.attempts) await sleep(Math.min(R.maxMs, R.baseMs * 2 ** n))
    }
    job.state = 'unsaved'
  }
  const queue = (table, record) => { const job = { table, row: toRow(table, record, ctx), state: 'sending' }; job.promise = send(job); jobs.push(job); return job }
  return {
    kind: 'database',
    get problem() { return problem },
    get stalled() { return jobs.some(j => j.state === 'unsaved') },
    async saveRun(run) {
      const job = queue(TABLES.runs, run)
      await job.promise
      if (job.state !== 'saved') throw problem || new StoreError('unsaved', 'the run could not be saved')
    },
    async saveTrial(row) { queue(TABLES.trials, row) },
    async saveResult(result) { queue(TABLES.results, result) },
    /** Waits for every row, sending again what is not stored. */
    async flush() {
      await Promise.all(jobs.map(j => j.promise))
      const again = jobs.filter(j => j.state === 'unsaved')
      for (const j of again) { j.state = 'sending'; j.promise = send(j) }
      await Promise.all(again.map(j => j.promise))
      return { unsaved: jobs.filter(j => j.state !== 'saved').length, problem }
    },
  }
}

export function createMemoryStore() {
  const data = { runs: [], trials: [], results: [] }
  const check = (table, r) => toRow(table, r, { userId: 'preview', studyId: 'preview', scheduleId: 'preview' })
  return {
    kind: 'memory', problem: null, stalled: false, data,
    async saveRun(r) { check(TABLES.runs, r); data.runs.push(structuredClone(r)) },
    async saveTrial(r) { check(TABLES.trials, r); data.trials.push(structuredClone(r)) },
    async saveResult(r) { check(TABLES.results, r); data.results.push(structuredClone(r)) },
    async flush() { return { unsaved: 0, problem: null } },
  }
}

const read = async q => { const { data, error } = await q; if (error) throw new StoreError('lookup', error.message); return data || [] }

// PostgREST returns at most 1,000 rows a request; a session has under 100 trials.
const trialsOf = (db, ids) => read(db.from('bcat_pilot_trials').select('*').in('run_id', ids).order('seq').limit(1000))

/** What this participant already saved for this session: { runs, rows, result }. */
export async function loadSession(db, { userId, studyId, scheduleId }) {
  const runs = await read(db.from('bcat_pilot_runs').select('*').eq('user_id', userId).eq('study_id', studyId).eq('schedule_id', scheduleId).order('started_at'))
  if (!runs.length) return { runs, rows: [], result: null }
  const results = await read(db.from('bcat_pilot_results').select('*').eq('user_id', userId).eq('study_id', studyId).eq('schedule_id', scheduleId))
  return { runs, rows: await trialsOf(db, runs.map(r => r.id)), result: results[0] || null }
}

/** Session 1's completed result and its trials, for session 2; null when there is none. */
export async function loadSession1(db, { userId, studyId }) {
  const results = await read(db.from('bcat_pilot_results').select('*').eq('user_id', userId).eq('study_id', studyId).eq('session_number', 1).eq('status', 'completed').order('completed_at'))
  if (!results.length) return null
  const result = results[0]
  const runs = await read(db.from('bcat_pilot_runs').select('id, instruction').eq('user_id', userId).eq('root_run_id', result.root_run_id))
  return { result, instruction: runs[0]?.instruction ?? null, rows: (await trialsOf(db, runs.map(r => r.id))).filter(r => r.phase === 'main') }
}
