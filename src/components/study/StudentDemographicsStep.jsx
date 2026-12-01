// ── RADlab Standard Student Demographic Survey ───────────────────────────────
//
// The lab's shared student demographics instrument: 8 sections, 28 questions.
// Successor to LilianaDemographicsStep, which it leaves running untouched.
//
// WHY A SEPARATE COMPONENT RATHER THAN AN EDIT IN PLACE.
// `liliana_demographics` was in active collection when this was written (25
// completions that week, 57 the week before, 292 enrollments on the Paid arm in
// 14 days). Merging two of its questions and deleting a third would have put a
// before/after discontinuity inside a dataset mid-collection, and the three
// added questions would have needed cover under her protocol rather than ours.
// So Liliana's study keeps pointing at the frozen instrument and adopts this one
// after her wave closes. Two components coexist until then. That is the cost;
// changing an instrument under a running study is the larger one.
//
// WHAT CHANGED, and why each change was made rather than carried over.
//
//   ADDED  Year of study. Not optional for UTMAP: it carries the composition
//          adjustment between waves (41.7% first-year in 2024 against 31.5% in
//          2025), the year-of-study hypothesis, and the fifth-year reversal.
//   ADDED  Household size, which UTMAP 2025 asked and the Liliana instrument
//          has no equivalent of. Gated: someone who has just said they live
//          alone is not asked how many people live with them.
//   ADDED  Therapy in the past 12 months, asked immediately before the existing
//          "currently" item so the two time frames are adjacent and obviously
//          deliberate rather than looking like the same question twice.
//   SPLIT  Faculty separates Humanities from Social Sciences. UTMAP 2025 asked
//          them separately, and merged they cannot be matched back.
//   PNA    Every question can be declined, as the UTMAP 2026 consent form
//          promises: a "Prefer not to answer" option on each, stored as the
//          census code PNA ('prefer_not_to_answer') like the census items.
//          Fourteen single-select questions inherited from the Liliana
//          instrument had none, nor did country of birth. Derived fields carry
//          PNA through rather than inventing an answer (see buildResponses).
//   MULTI  Faculty is select-all-that-apply, as UTMAP 2025's program question
//          was, so a double major is not forced to pick one. `faculty` is
//          stored as an array; liliana_demographics stores a single string.
//   MERGED "Do you live in a UofT residence?" and "What is your current living
//          arrangement?" into one question. They overlapped, and the merged
//          version also reproduces UTMAP 2025's entire three-deep branch
//          (residence -> off-campus with students -> living with family) on a
//          single screen.
//   CUT    "Do you currently have a job?" The paid-work-hours question already
//          has a zero option, so it was asking the same thing twice. The zero
//          option is relabelled to carry the job-status meaning.
//   GATED  "Is your job part or full time?" The threshold is 30 hours and every
//          band below 20+ is necessarily part time, so the question only carries
//          information for the top band. Asked only of that band; derived for
//          everyone else.
//   GATED  "Do you commute to campus?" is not asked of someone who has just said
//          they live in a UofT residence. Known limitation: a student living in
//          residence on one campus and studying at another is recorded as not
//          commuting. The campus question catches most of those.
//
// Net: 27 questions became 28, while absorbing three additions. A typical
// respondent sees about 23 of them, because six are gated.
//
// STORED SHAPE. `uoft_residence`, `has_job` and `job_type` are still written,
// derived from the merged and cut questions, so this table and
// `liliana_demographics` can be pooled on the same keys without a translation
// step. Deriving them here is what makes deleting the questions free.
//
// The identity questions REUSE the census's option sets and controls, exactly as
// the Liliana instrument does, so the two cannot drift and the wording stays the
// U of T published wording.

import { useState, useEffect, useRef } from 'react'
import { supabase as globalSupabase } from '../../lib/supabase'
import {
  PNA, GENDER_OPTIONS, TRANS_OPTIONS, TRANS_DEF, ORIENTATION_OPTIONS,
  DISABILITY_DEF, DISABILITY_TYPE_OPTIONS, RACE_OPTIONS, RELIGION_OPTIONS,
  PARENT_EDU_OPTIONS, toggleMulti, CheckGroup, ButtonRow, RaceGroup,
} from './EquityCensusStep'
// The survey's own page shell, so this step looks like every other page of a
// composable questionnaire rather than an imitation of one. Using the classes,
// not copied values, means a change to the survey's look reaches this step too.
import PreferNotToAnswer from '../questionnaire/composable/PreferNotToAnswer'
import '../questionnaire/composable/composableSurvey.css'
import { useScrollToTopOn } from '../../lib/scrollToTop'

// ── Option sets the census does not carry ────────────────────────────────────

// 17 to 25, then Other. A study whose consent requires an older minimum sets studies.min_age
// (Breath Attention: 18), and the ages below it are not offered; NULL keeps the list as it was.
export function ageOptions(minAge = null) {
  const from = Math.max(17, Number.isInteger(minAge) ? minAge : 17)
  return [
    ...Array.from({ length: 26 - from }, (_, i) => ({ value: String(from + i), label: String(from + i) })),
    { value: 'other', label: 'Other (please specify)', specify: true },
    { value: PNA, label: 'Prefer not to answer' },
  ]
}

// Wording matches UTMAP 2025 exactly so the two waves can be pooled.
const YEAR_OPTIONS = [
  { value: '1', label: 'First-year' },
  { value: '2', label: 'Second-year' },
  { value: '3', label: 'Third-year' },
  { value: '4', label: 'Fourth-year' },
  { value: '5plus', label: 'Fifth-year or higher' },
  { value: PNA, label: 'Prefer not to answer' },
]

const RELIGIOSITY_OPTIONS = [
  { value: 'very',       label: 'Very religious' },
  { value: 'fairly',     label: 'Fairly religious' },
  { value: 'not_too',    label: 'Not too religious' },
  { value: 'not_at_all', label: 'Not at all religious' },
  { value: PNA, label: 'Prefer not to answer' },
]

const DISABILITY_OPTIONS = [
  { value: 'yes', label: 'Yes' },
  { value: 'no',  label: 'No' },
  { value: PNA, label: 'Prefer not to answer' },
]

const STUDENT_STATUS_OPTIONS = [
  { value: 'part_time', label: 'Part-time' },
  { value: 'full_time', label: 'Full-time' },
  { value: PNA, label: 'Prefer not to answer' },
]

const STUDENT_ORIGIN_OPTIONS = [
  { value: 'domestic',      label: 'Domestic' },
  { value: 'international', label: 'International' },
  { value: PNA, label: 'Prefer not to answer' },
]

// Residence and living arrangement, merged. The first option replaces the old
// yes/no residence question; the rest are the old living-arrangement options
// made explicit about being off campus.
const LIVING_OPTIONS = [
  { value: 'uoft_residence', label: 'In a University of Toronto residence' },
  { value: 'alone',          label: 'Off campus, living alone' },
  { value: 'roommates',      label: 'Off campus, with roommates or friends' },
  { value: 'parents',        label: 'Off campus, with parents' },
  { value: 'family',         label: 'Off campus, with other family' },
  { value: 'partner',        label: 'Off campus, with a partner' },
  { value: 'other',          label: 'Other (please specify)', specify: true },
  { value: PNA, label: 'Prefer not to answer' },
]

// Asked only when the respondent does not live alone, so 1 is not an option.
const HOUSEHOLD_SIZE_OPTIONS = [
  ...Array.from({ length: 6 }, (_, i) => ({ value: String(i + 2), label: String(i + 2) })),
  { value: '8plus', label: '8 or more' },
  { value: PNA, label: 'Prefer not to answer' },
]

const CAMPUS_OPTIONS = [
  { value: 'st_george',   label: 'St. George' },
  { value: 'mississauga', label: 'Mississauga' },
  { value: 'scarborough', label: 'Scarborough' },
  { value: PNA, label: 'Prefer not to answer' },
]

const COMMUTE_OPTIONS = [
  { value: 'yes', label: 'Yes' },
  { value: 'no',  label: 'No' },
  { value: PNA, label: 'Prefer not to answer' },
]

const COMMUTE_TIME_OPTIONS = [
  { value: 'lt_30', label: 'Under 30 minutes' },
  { value: '30_60', label: '30–60 minutes' },
  { value: '61_90', label: '61–90 minutes' },
  { value: 'gt_90', label: 'Over 90 minutes' },
  { value: PNA, label: 'Prefer not to answer' },
]

// Humanities and Social Sciences are separate here. They were one option in the
// Liliana instrument, which UTMAP 2025 asked separately and so could not match.
const FACULTY_OPTIONS = [
  { value: 'humanities',       label: 'Humanities (e.g., languages, philosophy, history, education)' },
  { value: 'social_sciences',  label: 'Social Sciences (e.g., economics, anthropology, geography, political science, sociology)' },
  { value: 'life_sciences',    label: 'Life Sciences' },
  { value: 'physical_math',    label: 'Physical & Mathematical Sciences' },
  { value: 'commerce',         label: 'Commerce & Management' },
  { value: 'computer_science', label: 'Computer Science' },
  { value: 'engineering',      label: 'Engineering' },
  { value: 'kinesiology',      label: 'Kinesiology & Physical Education' },
  { value: 'music_arch',       label: 'Music and Architecture' },
  { value: 'other',            label: 'Other (please specify)', specify: true },
  { value: PNA,                label: 'Prefer not to answer', exclusive: true },
]

// The zero option carries the job-status meaning now that the separate "do you
// have a job?" question is gone.
const WORK_HOURS_OPTIONS = [
  { value: '0',       label: 'I do not currently have a paid job' },
  { value: '1_5',     label: '1-5 hours' },
  { value: '6_10',    label: '6-10 hours' },
  { value: '11_15',   label: '11-15 hours' },
  { value: '16_20',   label: '16-20 hours' },
  { value: '20_plus', label: '20+ hours' },
  { value: PNA, label: 'Prefer not to answer' },
]

const JOB_TYPE_OPTIONS = [
  { value: 'part_time', label: 'Part time (30 hours or less per week)' },
  { value: 'full_time', label: 'Full time (more than 30 hours a week)' },
  { value: PNA, label: 'Prefer not to answer' },
]

const ENGLISH_OPTIONS = [
  { value: 'yes', label: 'Yes' },
  { value: 'no',  label: 'No' },
  { value: PNA, label: 'Prefer not to answer' },
]

const INCOME_OPTIONS = [
  { value: 'lt_20k',   label: 'Less than $20,000' },
  { value: '20_34k',   label: '$20,000 to $34,999' },
  { value: '35_49k',   label: '$35,000 to $49,999' },
  { value: '50_74k',   label: '$50,000 to $74,999' },
  { value: '75_99k',   label: '$75,000 to $99,999' },
  { value: '100_149k', label: '$100,000 to $149,999' },
  { value: '150_199k', label: '$150,000 to $199,999' },
  { value: 'gte_200k', label: '$200,000 or more' },
  { value: PNA,        label: 'Prefer not to answer' },
]

const MARITAL_OPTIONS = [
  { value: 'single',   label: 'Single/never been married' },
  { value: 'married',  label: 'Married or domestic partnership' },
  { value: 'divorced', label: 'Divorced or separated' },
  { value: 'widowed',  label: 'Widowed' },
  { value: PNA,        label: 'Prefer not to answer' },
]

const THERAPY_OPTIONS = [
  { value: 'yes', label: 'Yes' },
  { value: 'no',  label: 'No' },
  { value: PNA,   label: 'Prefer not to say' },
]

const MED_OPTIONS = [
  { value: 'none',            label: 'No, I am not currently taking any mental health medication', exclusive: true },
  { value: 'antidepressant',  label: 'Antidepressant (e.g., SSRIs, SNRIs such as Prozac, Zoloft, Effexor)' },
  { value: 'anti_anxiety',    label: 'Anti-anxiety medication (e.g., benzodiazepines such as Ativan, Xanax)' },
  { value: 'mood_stabilizer', label: 'Mood stabilizer (e.g., lithium, Lamictal)' },
  { value: 'antipsychotic',   label: 'Antipsychotic medication (e.g., Abilify, Seroquel)' },
  { value: 'other',           label: 'Other (please specify)', specify: true },
  { value: PNA,               label: 'Prefer not to say', exclusive: true },
]

const SECTIONS = [
  'About You', 'Gender & Orientation', 'Race & Ethnicity',
  'Religion & Spirituality', 'Disability', 'Academic Life', 'Work & Finances',
  'Mental Health',
]

// One question per card, as on every composable page. `n` is still accepted, so
// the call sites read in order, but no longer printed: the survey's other pages
// do not number their questions, and a number here made this block look like a
// separate instrument.
// eslint-disable-next-line no-unused-vars
function Q({ n, label, instruction, def, children }) {
  return (
    <section className="cs-question-card">
      <div className="cs-question-prompt">{label}</div>
      {instruction && <div style={S.instruction}>{instruction}</div>}
      {def && <div style={S.def}>{def}</div>}
      {children}
    </section>
  )
}

// Section introductions, shown in the section's title card.
const SECTION_INTRO = {
  0: 'These questions help us understand the variety of people who take part in this study. All responses are confidential.',
  7: 'These questions help us describe who took part and account for existing mental health support in our analyses. They do not affect your participation in the study, and every question includes a "Prefer not to say" option.',
}

export default function StudentDemographicsStep({
  enrollment, scheduleId, onComplete, supabaseClient,
  isSimMode = false, previewMode = false,
}) {
  const db = supabaseClient ?? globalSupabase

  // studies.min_age: the youngest age this study's consent allows. Until it loads (or if it can't),
  // the usual list shows; the consent form has already asked them to confirm the minimum.
  const [minAge, setMinAge] = useState(null)
  useEffect(() => {
    if (!enrollment?.study_id || previewMode) return
    let live = true
    db.from('studies').select('min_age').eq('id', enrollment.study_id).maybeSingle()
      .then(({ data }) => { if (live && Number.isInteger(data?.min_age)) setMinAge(data.min_age) })
    return () => { live = false }
  }, [db, enrollment?.study_id, previewMode])

  const [sec, setSec] = useState(0)
  // Each section starts at the top of the page (see scrollToTop.js).
  useScrollToTopOn(sec)

  const [age, setAge] = useState(null)
  const [year, setYear] = useState(null)
  const [gender, setGender] = useState([])
  const [trans, setTrans] = useState(null)
  const [orientation, setOrientation] = useState([])
  const [race, setRace] = useState([])
  const [religion, setReligion] = useState([])
  const [religiosity, setReligiosity] = useState(null)
  const [disability, setDisability] = useState(null)
  const [disabilityTypes, setDisabilityTypes] = useState([])
  const [studentStatus, setStudentStatus] = useState(null)
  const [studentOrigin, setStudentOrigin] = useState(null)
  const [living, setLiving] = useState(null)
  const [householdSize, setHouseholdSize] = useState(null)
  const [campus, setCampus] = useState(null)
  const [commute, setCommute] = useState(null)
  const [commuteTime, setCommuteTime] = useState(null)
  const [faculty, setFaculty] = useState([])
  const [parentEdu, setParentEdu] = useState(null)
  const [workHours, setWorkHours] = useState(null)
  const [jobType, setJobType] = useState(null)
  const [countryBirth, setCountryBirth] = useState('')
  const [countryPna, setCountryPna] = useState(false)
  const [english, setEnglish] = useState(null)
  const [income, setIncome] = useState(null)
  const [marital, setMarital] = useState(null)
  const [therapy12mo, setTherapy12mo] = useState(null)
  const [therapy, setTherapy] = useState(null)
  const [meds, setMeds] = useState([])

  const [specify, setSpecify] = useState({})
  const [saving, setSaving] = useState(false)
  const submittingRef = useRef(false)
  const [error, setError] = useState(null)

  const setSpecifyText = (k, t) => setSpecify(prev => ({ ...prev, [k]: t }))

  // Derived gates. Named rather than inlined, because each one is also a claim
  // about the data and is referenced from buildResponses.
  const inResidence = living === 'uoft_residence'
  const livesAlone  = living === 'alone'
  const asksCommute = living !== null && !inResidence
  const asksJobType = workHours === '20_plus'

  function buildResponses() {
    const ageNum = age === 'other' ? Number(specify.age) : Number(age)
    return {
      // PNA is kept as itself: a declined age is an answer, not a blank.
      age: age === PNA ? PNA : (Number.isFinite(ageNum) ? ageNum : null),
      age_other: age === 'other' ? (specify.age ?? '') : null,
      year_of_study: year,

      gender_identity:          gender,
      gender_identity_other:    gender.includes('not_listed') ? (specify.gender ?? '') : null,
      trans_identity:           trans,
      sexual_orientation:       orientation,
      sexual_orientation_other: orientation.includes('not_listed') ? (specify.orientation ?? '') : null,

      race_ethnicity: race,
      race_ethnicity_specify: Object.fromEntries(
        Object.entries(specify)
          .filter(([k]) => k.startsWith('race:') && race.includes(k.slice(5)))
          .map(([k, v]) => [k.slice(5), v])
      ),

      religion,
      religion_other: religion.includes('not_listed') ? (specify.religion ?? '') : null,
      religiosity,

      disability,
      disability_types:       disability === 'yes' ? disabilityTypes : [],
      disability_types_other: disability === 'yes' && disabilityTypes.includes('not_listed')
        ? (specify.disability ?? '')
        : null,

      student_status: studentStatus,
      student_origin: studentOrigin,

      // Merged question, written back in both shapes. `uoft_residence` keeps the
      // Liliana key so the two tables pool without a translation step, and
      // `living_arrangement` keeps its own vocabulary.
      uoft_residence:           living === null ? null
        : living === PNA ? PNA
        : (inResidence ? 'yes' : 'no'),
      living_arrangement:       living,
      living_arrangement_other: living === 'other' ? (specify.living ?? '') : null,

      // Living alone is a household of one by definition, so the question is not
      // asked and the answer is written here instead.
      household_size: livesAlone ? '1' : householdSize,

      campus,
      // Not asked of residents. Recorded as 'no' rather than null, because the
      // reason it was not asked is an answer, not a gap.
      commutes_to_campus: inResidence ? 'no' : commute,
      commute_time_one_way: (!inResidence && commute === 'yes') ? commuteTime : null,

      faculty,
      faculty_other: faculty.includes('other') ? (specify.faculty ?? '') : null,
      parent_education:       parentEdu,
      parent_education_other: parentEdu === 'not_listed' ? (specify.parent_edu ?? '') : null,

      paid_work_hours:  workHours,
      // Both derived from hours now that the separate job question is gone.
      // Everyone below the top band is part time by the 30-hour definition, so
      // only the top band is asked.
      // Declining the hours question declines both, rather than reading as a job.
      has_job:  workHours === null ? null
        : workHours === PNA ? PNA
        : (workHours === '0' ? 'no' : 'yes'),
      job_type: workHours === null || workHours === '0' ? null
        : workHours === PNA ? PNA
        : (asksJobType ? jobType : 'part_time'),

      country_of_birth: countryPna ? PNA : (countryBirth.trim() || null),
      english_primary:  english,
      household_income: income,
      marital_status:   marital,

      therapy_past_12_months:          therapy12mo,
      receiving_therapy:               therapy,
      mental_health_medication:        meds,
      mental_health_medication_other:  meds.includes('other') ? (specify.meds ?? '') : null,
    }
  }

  async function insertResponses(responses) {
    return db.from('student_demographics').insert({
      user_id:       enrollment?.profile_id ?? enrollment?.user_id ?? null,
      enrollment_id: enrollment?.id ?? null,
      schedule_id:   scheduleId ?? null,
      responses,
    })
  }

  useEffect(() => {
    if (!isSimMode) return
    setAge('21'); setYear('2')
    setGender([PNA]); setTrans(PNA); setOrientation([PNA])
    setRace([PNA]); setReligion([PNA]); setReligiosity('not_at_all')
    setDisability('no'); setStudentStatus('full_time'); setStudentOrigin('domestic')
    setLiving('roommates'); setHouseholdSize('3'); setCampus('mississauga')
    setCommute('yes'); setCommuteTime('30_60')
    setFaculty(['life_sciences']); setParentEdu(PNA); setWorkHours('0')
    setCountryBirth('Canada'); setEnglish('yes'); setIncome(PNA); setMarital(PNA)
    setTherapy12mo(PNA); setTherapy(PNA); setMeds([PNA])
    const t = setTimeout(async () => {
      if (!previewMode) {
        setSaving(true)
        const { error: dbErr } = await insertResponses({
          age: 21, age_other: null, year_of_study: '2',
          gender_identity: [PNA], gender_identity_other: null, trans_identity: PNA,
          sexual_orientation: [PNA], sexual_orientation_other: null,
          race_ethnicity: [PNA], race_ethnicity_specify: {},
          religion: [PNA], religion_other: null, religiosity: 'not_at_all',
          disability: 'no', disability_types: [], disability_types_other: null,
          student_status: 'full_time', student_origin: 'domestic',
          uoft_residence: 'no', living_arrangement: 'roommates',
          living_arrangement_other: null, household_size: '3',
          campus: 'mississauga', commutes_to_campus: 'yes', commute_time_one_way: '30_60',
          faculty: ['life_sciences'], faculty_other: null,
          parent_education: PNA, parent_education_other: null,
          paid_work_hours: '0', has_job: 'no', job_type: null,
          country_of_birth: 'Canada', english_primary: 'yes',
          household_income: PNA, marital_status: PNA,
          therapy_past_12_months: PNA, receiving_therapy: PNA,
          mental_health_medication: [PNA], mental_health_medication_other: null,
        })
        setSaving(false)
        if (dbErr) console.error('sim student demographics insert:', dbErr)
      }
      onComplete({})
    }, 500)
    return () => clearTimeout(t)
  }, [isSimMode]) // eslint-disable-line react-hooks/exhaustive-deps

  const spec = k => (specify[k] ?? '').trim().length > 0
  const openEnded = (val, key) => (val === 'other' || val === 'not_listed' ? spec(key) : true)

  const sectionValid = [
    age !== null && openEnded(age, 'age') && year !== null,
    gender.length > 0 && (!gender.includes('not_listed') || spec('gender'))
      && trans !== null
      && orientation.length > 0 && (!orientation.includes('not_listed') || spec('orientation')),
    race.length > 0,
    religion.length > 0 && (!religion.includes('not_listed') || spec('religion')) && religiosity !== null,
    disability !== null && (disability !== 'yes' || disabilityTypes.length > 0),
    studentStatus !== null && studentOrigin !== null
      && living !== null && openEnded(living, 'living')
      && (livesAlone || householdSize !== null)
      && campus !== null
      && (!asksCommute || (commute !== null && (commute !== 'yes' || commuteTime !== null)))
      && faculty.length > 0 && (!faculty.includes('other') || spec('faculty'))
      && parentEdu !== null && openEnded(parentEdu, 'parent_edu'),
    workHours !== null && (!asksJobType || jobType !== null)
      && (countryPna || countryBirth.trim().length > 0) && english !== null
      && income !== null && marital !== null,
    therapy12mo !== null && therapy !== null
      && meds.length > 0 && (!meds.includes('other') || spec('meds')),
  ]

  const isLast = sec === SECTIONS.length - 1

  async function handleNext() {
    if (!sectionValid[sec] || saving) return
    if (!isLast) { setSec(s => s + 1); return }
    if (previewMode) { onComplete({ preview: true, responses: buildResponses() }); return }
    // Ref, not just `saving`: setSaving(true) does not take effect until React
    // re-renders, so two events in one tick would both read saving === false and
    // both insert. Released only on failure, so a completed submit cannot repeat
    // but a failed one stays retryable.
    if (submittingRef.current) return
    submittingRef.current = true
    setSaving(true); setError(null)
    const { error: dbErr } = await insertResponses(buildResponses())
    setSaving(false)
    if (dbErr) {
      submittingRef.current = false
      setError('Could not save — please try again.')
      console.error('student demographics insert:', dbErr)
      return
    }
    onComplete({})
  }

  return (
    <div className="cs-player">
      <div className="cs-progress">
        <span>Demographics</span>
        <span>Section {sec + 1} of {SECTIONS.length}</span>
      </div>

      <main className="cs-player__content">
      <div className="cs-page">
      <section className="cs-question-card cs-information-block">
        <div className="cs-information-title">{SECTIONS[sec]}</div>
        {SECTION_INTRO[sec] && <div className="cs-information-body">{SECTION_INTRO[sec]}</div>}
      </section>

      {sec === 0 && (
        <>
          <Q n="1" label="How old are you?">
            <ButtonRow options={ageOptions(minAge)} value={age} onChange={setAge} />
            {age === 'other' && (
              <input
                style={S.input}
                placeholder="Please specify your age"
                value={specify.age ?? ''}
                onChange={e => setSpecifyText('age', e.target.value)}
              />
            )}
          </Q>
          <Q n="2" label="What year of study are you in?">
            <ButtonRow options={YEAR_OPTIONS} value={year} onChange={setYear} />
          </Q>
        </>
      )}

      {sec === 1 && (
        <>
          <Q
            n="3"
            label="Please indicate which of the following terms best describes your gender identity."
            instruction="Check as many as apply."
          >
            <CheckGroup
              options={GENDER_OPTIONS}
              selected={gender}
              onToggle={v => setGender(s => toggleMulti(GENDER_OPTIONS, s, v))}
              specifyText={specify.gender ?? ''}
              onSpecify={t => setSpecifyText('gender', t)}
            />
          </Q>
          <Q
            n="4"
            label="Do you identify as trans or consider yourself to be part of a trans community?"
            def={TRANS_DEF}
          >
            <ButtonRow options={TRANS_OPTIONS} value={trans} onChange={setTrans} />
          </Q>
          <Q
            n="5"
            label="Please indicate which of the following terms best describes your sexual orientation."
            instruction="Check as many as apply."
          >
            <CheckGroup
              options={ORIENTATION_OPTIONS}
              selected={orientation}
              onToggle={v => setOrientation(s => toggleMulti(ORIENTATION_OPTIONS, s, v))}
              specifyText={specify.orientation ?? ''}
              onSpecify={t => setSpecifyText('orientation', t)}
            />
          </Q>
        </>
      )}

      {sec === 2 && (
        <Q
          n="6"
          label="Please indicate which of the following terms best describe your racial and/or ethnocultural identity."
          instruction="Check as many terms as apply to you. Selecting a category reveals more specific options."
        >
          <RaceGroup
            options={RACE_OPTIONS}
            selected={race}
            // RaceGroup manages parent/child selection itself and takes the
            // setter, not a toggle callback. Passing onToggle (which it never
            // reads) left every click calling an undefined setSelected, so
            // nothing could be selected and the section could not be passed.
            setSelected={setRace}
            specify={specify}
            onSpecify={setSpecifyText}
          />
        </Q>
      )}

      {sec === 3 && (
        <>
          <Q
            n="7"
            label="Which of the following best reflect your religious identity, spiritual traditions or beliefs?"
            instruction="Check as many as apply."
          >
            <CheckGroup
              options={RELIGION_OPTIONS}
              selected={religion}
              onToggle={v => setReligion(s => toggleMulti(RELIGION_OPTIONS, s, v))}
              specifyText={specify.religion ?? ''}
              onSpecify={t => setSpecifyText('religion', t)}
            />
          </Q>
          <Q n="8" label="How religious do you consider yourself to be?">
            <ButtonRow options={RELIGIOSITY_OPTIONS} value={religiosity} onChange={setReligiosity} />
          </Q>
        </>
      )}

      {sec === 4 && (
        <>
          <Q n="9" label="Do you identify as a person with a disability?" def={DISABILITY_DEF}>
            <ButtonRow options={DISABILITY_OPTIONS} value={disability} onChange={setDisability} />
          </Q>
          {disability === 'yes' && (
            <Q
              n="10"
              label="Please indicate which of the following best describe your disability/ies."
              instruction="Check as many as apply."
            >
              <CheckGroup
                options={DISABILITY_TYPE_OPTIONS}
                selected={disabilityTypes}
                onToggle={v => setDisabilityTypes(s => toggleMulti(DISABILITY_TYPE_OPTIONS, s, v))}
                specifyText={specify.disability ?? ''}
                onSpecify={t => setSpecifyText('disability', t)}
              />
            </Q>
          )}
        </>
      )}

      {sec === 5 && (
        <>
          <Q n="11" label="What is your current student status?">
            <ButtonRow options={STUDENT_STATUS_OPTIONS} value={studentStatus} onChange={setStudentStatus} />
          </Q>
          <Q n="12" label="Please indicate whether you are a domestic or international student.">
            <ButtonRow options={STUDENT_ORIGIN_OPTIONS} value={studentOrigin} onChange={setStudentOrigin} />
          </Q>
          <Q n="13" label="Where are you living this year?">
            <ButtonRow options={LIVING_OPTIONS} value={living} onChange={setLiving} />
            {living === 'other' && (
              <input
                style={S.input}
                placeholder="Please specify"
                value={specify.living ?? ''}
                onChange={e => setSpecifyText('living', e.target.value)}
              />
            )}
          </Q>
          {living !== null && !livesAlone && (
            <Q n="14" label="Including yourself, how many people live in your household?">
              <ButtonRow options={HOUSEHOLD_SIZE_OPTIONS} value={householdSize} onChange={setHouseholdSize} />
            </Q>
          )}
          <Q n="15" label="What is your campus?">
            <ButtonRow options={CAMPUS_OPTIONS} value={campus} onChange={setCampus} />
          </Q>
          {asksCommute && (
            <Q n="16" label="Do you commute to campus?">
              <ButtonRow options={COMMUTE_OPTIONS} value={commute} onChange={setCommute} />
            </Q>
          )}
          {asksCommute && commute === 'yes' && (
            <Q n="17" label="On average, how long does your commute to campus take, one way?">
              <ButtonRow options={COMMUTE_TIME_OPTIONS} value={commuteTime} onChange={setCommuteTime} />
            </Q>
          )}
          <Q n="18" label="What faculty are you enrolled in?" instruction="Select all that apply.">
            <CheckGroup
              options={FACULTY_OPTIONS}
              selected={faculty}
              onToggle={v => setFaculty(s => toggleMulti(FACULTY_OPTIONS, s, v))}
              specifyText={specify.faculty ?? ''}
              onSpecify={t => setSpecifyText('faculty', t)}
            />
          </Q>
          <Q n="19" label="What is the highest level of formal education of your most highly educated parent or guardian?">
            <ButtonRow options={PARENT_EDU_OPTIONS} value={parentEdu} onChange={setParentEdu} />
            {parentEdu === 'not_listed' && (
              <input
                style={S.input}
                placeholder="Please specify"
                value={specify.parent_edu ?? ''}
                onChange={e => setSpecifyText('parent_edu', e.target.value)}
              />
            )}
          </Q>
        </>
      )}

      {sec === 6 && (
        <>
          <Q n="20" label="How many hours per week do you do paid work?">
            <ButtonRow options={WORK_HOURS_OPTIONS} value={workHours} onChange={setWorkHours} />
          </Q>
          {asksJobType && (
            <Q n="21" label="Is your job:">
              <ButtonRow options={JOB_TYPE_OPTIONS} value={jobType} onChange={setJobType} />
            </Q>
          )}
          <Q n="22" label="What country were you born in?">
            <input
              style={S.input}
              placeholder="Country"
              value={countryBirth}
              // Typing an answer withdraws the opt-out, as moving a slider does.
              onChange={e => { setCountryBirth(e.target.value); setCountryPna(false) }}
            />
            <PreferNotToAnswer
              selected={countryPna}
              // The button reports its own code; only on/off matters here, and
              // the census PNA code is what gets stored.
              onChange={v => { setCountryPna(v !== null); if (v !== null) setCountryBirth('') }}
            />
          </Q>
          <Q n="23" label="Is English your primary language?">
            <ButtonRow options={ENGLISH_OPTIONS} value={english} onChange={setEnglish} />
          </Q>
          <Q n="24" label="What is your average annual household income?">
            <ButtonRow options={INCOME_OPTIONS} value={income} onChange={setIncome} />
          </Q>
          <Q n="25" label="What is your current marital status?">
            <ButtonRow options={MARITAL_OPTIONS} value={marital} onChange={setMarital} />
          </Q>
        </>
      )}

      {sec === 7 && (
        <>
          {/* Both time frames, adjacent and in order, so the pair reads as one
              deliberate question about change rather than as a repeat. */}
          <Q
            n="26"
            label="In the past 12 months, have you received talk-based therapy or counselling from a mental health professional?"
          >
            <ButtonRow options={THERAPY_OPTIONS} value={therapy12mo} onChange={setTherapy12mo} />
          </Q>
          <Q
            n="27"
            label="And are you currently receiving talk-based therapy or counselling?"
          >
            <ButtonRow options={THERAPY_OPTIONS} value={therapy} onChange={setTherapy} />
          </Q>
          <Q
            n="28"
            label="Are you currently taking any medication prescribed for mental health?"
            instruction="Select all that apply."
          >
            <CheckGroup
              options={MED_OPTIONS}
              selected={meds}
              onToggle={v => setMeds(s => toggleMulti(MED_OPTIONS, s, v))}
              specifyText={specify.meds ?? ''}
              onSpecify={t => setSpecifyText('meds', t)}
            />
          </Q>
        </>
      )}

      {error && <div style={S.error}>{error}</div>}
      </div>
      </main>

      <div className="cs-navigation">
        {sec > 0 ? (
          <button
            type="button"
            className="cs-secondary-button"
            onClick={() => setSec(s => s - 1)}
            disabled={saving}
          >
            ← Back
          </button>
        ) : <span />}
        <button
          type="button"
          className="cs-primary-button"
          onClick={handleNext}
          disabled={!sectionValid[sec] || saving}
        >
          {saving ? 'Saving…' : isLast ? 'Finish' : 'Next →'}
        </button>
      </div>
    </div>
  )
}

const S = {
  instruction: { fontSize: 14, color: 'var(--tx2)', fontStyle: 'italic', marginBottom: 10 },
  def:     { fontSize: 12, lineHeight: 1.55, color: 'var(--tx2)', background: 'var(--bg)', borderRadius: 12, padding: 12, marginBottom: 10 },
  input:   { width: '100%', border: '1px solid var(--bd)', borderRadius: 12, padding: '8px 16px', fontSize: 14, fontFamily: 'inherit', color: 'var(--tx)', marginTop: 8 },
  error:   { background: 'var(--err-bg)', border: '1px solid var(--err-bd)', color: 'var(--err-tx)', borderRadius: 12, padding: 12, fontSize: 14, marginBottom: 16 },
}
