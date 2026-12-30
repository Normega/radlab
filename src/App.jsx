import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useParams } from 'react-router-dom'
import { loungePath } from './academic/courseRoutes'
import { lazy, Suspense, useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { supabase, savePondWatchSession, saveEbbFlowSession } from './lib/supabase'
import Nav              from './components/Nav'
import RouteTitle       from './components/RouteTitle'
import AuraFilterDef     from './components/AuraFilterDef'
import AdminRoute        from './components/AdminRoute'
import TalksRoute        from './components/TalksRoute'
import BreathEvidenceRoute from './components/BreathEvidenceRoute'
import LabOnlyRoute from './components/LabOnlyRoute'
import SuperAdminRoute   from './components/SuperAdminRoute'
import ClassAdminRoute   from './academic/lecture-lounge/ClassAdminRoute'
import LectureLoungeAdminRoute from './academic/lecture-lounge/LectureLoungeAdminRoute'
import WorkbenchRoute    from './workbench/WorkbenchRoute'
import WorkbenchAdminRoute from './workbench/WorkbenchAdminRoute'
import ErrorBoundary     from './components/ErrorBoundary'

// Route-level code-splitting: every page below is its own chunk, fetched on
// first navigation and cached by the browser after (Vite's content-hashed
// filenames make this safe). Landing stays a static import since it's the
// first paint for almost every visitor — no reason to add a Suspense flash
// to the one page nearly everyone hits. Everything else is lazy so a
// visitor to "/" never downloads the game library, the research admin
// section, or Lecture Lounge at all unless they navigate there.
import Landing from './pages/Landing'

const SessionEntry  = lazy(() => import('./pages/SessionEntry'))
const BrandAssets   = lazy(() => import('./pages/BrandAssets'))
const StudyJoin     = lazy(() => import('./pages/StudyJoin'))
const OpenJoin      = lazy(() => import('./pages/OpenJoin'))
const StudySignup   = lazy(() => import('./pages/StudySignup'))
const StudyVerify   = lazy(() => import('./pages/StudyVerify'))
const PlatformPage  = lazy(() => import('./pages/PlatformPage'))
const UtMaps        = lazy(() => import('./pages/utmaps/UtMaps'))
const UtMapsFindings = lazy(() => import('./pages/utmaps/UtMapsFindings'))
const Login         = lazy(() => import('./pages/Login'))
const Signup        = lazy(() => import('./pages/Signup'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword  = lazy(() => import('./pages/ResetPassword'))
const Dashboard      = lazy(() => import('./pages/Dashboard'))
const GamesPage      = lazy(() => import('./pages/GamesPage'))
const AccountPage    = lazy(() => import('./pages/AccountPage'))
const MyRipplePage   = lazy(() => import('./pages/MyRipplePage'))
const AvatarEditor   = lazy(() => import('./components/Avatar/AvatarEditor'))
const Unsubscribe    = lazy(() => import('./pages/Unsubscribe'))
const Withdraw       = lazy(() => import('./pages/Withdraw'))
const BuddyCheckin   = lazy(() => import('./pages/BuddyCheckin'))
const TaskPreview    = lazy(() => import('./pages/TaskPreview'))
const PracticeTaskPreview = lazy(() => import('./pages/admin/PracticeTaskPreview'))
const BreathAttentionPreview = lazy(() => import('./pages/admin/BreathAttentionPreview'))
const PublicDisplay  = lazy(() => import('./pages/PublicDisplay'))
const ConsentPage    = lazy(() => import('./pages/ConsentPage'))
const Verified       = lazy(() => import('./pages/Verified'))

// Ripple — public-tier onboarding/login concierge (docs/markdowns/ripple_spec.md).
// Its own partition like Lecture Lounge: separate chunk, own error boundary below.
const WelcomeFlow      = lazy(() => import('./ripple/WelcomeFlow'))
const RippleName       = lazy(() => import('./ripple/RippleName'))
const CheckinFlow      = lazy(() => import('./ripple/CheckinFlow'))

const PondWatch     = lazy(() => import('./games/PondWatch'))
// Night Safari — its own partition: separate chunks, own ErrorBoundary (see the routes below).
const SafariHub     = lazy(() => import('./games/Safari/SafariHub'))
const SafariOwlBarn = lazy(() => import('./games/Safari/owlbarn/OwlBarn'))
const EbbAndFlow    = lazy(() => import('./games/EbbAndFlow/EbbAndFlow'))
const FirstContact  = lazy(() => import('./games/FirstContact/FirstContact'))
const StillWater    = lazy(() => import('./games/StillWater/StillWater'))
const FaceRead      = lazy(() => import('./games/FaceRead/FaceRead'))
const Drift         = lazy(() => import('./games/Drift/Drift'))
const Delve         = lazy(() => import('./games/Delve/Delve'))
const Tune          = lazy(() => import('./games/Tune/Tune'))
const Alongside     = lazy(() => import('./games/Alongside/Alongside'))
const Sidelong      = lazy(() => import('./games/Sidelong/Sidelong'))
const FarmJoy       = lazy(() => import('./games/FarmJoy/FarmJoy'))
const BreathBelt    = lazy(() => import('./games/BreathBelt/BreathBelt'))
const BreathGuardian = lazy(() => import('./games/BreathGuardian/BreathGuardian'))
const AptitudeSuite = lazy(() => import('./games/AptitudeSuite/AptitudeSuite'))
const WordMax       = lazy(() => import('./games/WordMax/WordMax'))
const ColorMax      = lazy(() => import('./games/ColorMax/ColorMax'))
const Ember         = lazy(() => import('./games/Ember/Ember'))
const ExperienceFactory = lazy(() => import('./games/ExperienceFactory/ExperienceFactory'))
const Mirror        = lazy(() => import('./games/Mirror/Mirror'))
const BreathBeltDemo  = lazy(() => import('./games/BreathBelt/BreathBeltDemo'))
const PacerOpenerDemo = lazy(() => import('./games/BreathBelt/PacerOpenerDemo'))
const BreathLab        = lazy(() => import('./games/shared/breath/BreathLab'))
const MicBreathLab     = lazy(() => import('./games/shared/breath/MicBreathLab'))
const WindwardControls = lazy(() => import('./games/Windward/controlsTest/ControlsTest'))
const WindwardLab = lazy(() => import('./games/Windward/lab/Lab'))
const WindwardKites = lazy(() => import('./games/Windward/play/Kites'))
const WindwardLook = lazy(() => import('./games/Windward/look/Look'))
const WindwardBench = lazy(() => import('./games/Windward/play/bench/Bench'))
const WindwardCast = lazy(() => import('./games/Windward/look/cast/Cast'))
const WindwardScenes = lazy(() => import('./games/Windward/look/scenes/Scenes'))
const WindwardSounds = lazy(() => import('./games/Windward/sound/SoundSheet'))
const Windward = lazy(() => import('./games/Windward/screens/Game'))
const Kite             = lazy(() => import('./games/Kite/Kite'))

const VideoTest = lazy(() => import('./pages/dev/VideoTest'))
const AudioTest = lazy(() => import('./pages/dev/AudioTest'))
const UiKit     = lazy(() => import('./pages/dev/UiKit'))
const GameIntroPreview = lazy(() => import('./pages/dev/GameIntroPreview'))
const GameIconTrial = lazy(() => import('./pages/dev/GameIconTrial'))
const OnboardingPreview = lazy(() => import('./pages/dev/OnboardingPreview'))
const InsightsPreview   = lazy(() => import('./pages/dev/InsightsPreview'))
const BodyDiagramPreview = lazy(() => import('./pages/dev/BodyDiagramPreview'))
const BreathSensationPreview = lazy(() => import('./pages/dev/BreathSensationPreview'))
const ClassRctPreview = lazy(() => import('./pages/dev/ClassRctPreview'))
const AlongsidePreview  = lazy(() => import('./pages/dev/AlongsidePreview'))
const SidelongPreview   = lazy(() => import('./pages/dev/SidelongPreview'))
const OwlBarnPreview    = lazy(() => import('./pages/dev/OwlBarnPreview'))
const SensingPausePreview = lazy(() => import('./pages/dev/SensingPausePreview'))
const BcatThresholdPreview = lazy(() => import('./pages/dev/BcatThresholdPreview'))
const Keynote   = lazy(() => import('./pages/keynote/Keynote'))
const ToniJuly2026 = lazy(() => import('./pages/toni-july-2026/ToniJuly2026'))
const AdobeAug2026 = lazy(() => import('./pages/adobe-aug-2026/AdobeAug2026'))
const Iscr2026 = lazy(() => import('./pages/iscr-2026/Iscr2026'))
const SocPers2026 = lazy(() => import('./pages/socpers-oct-2026/SocPers2026'))
const TalkPollPhone = lazy(() => import('./pages/socpers-oct-2026/PollPhone'))
const Cuny2026 = lazy(() => import('./pages/cuny-2026/Cuny2026'))
const BpmhSep2026 = lazy(() => import('./pages/bpmh-sep-2026/BpmhSep2026'))
const Tanenbaum2026 = lazy(() => import('./pages/tanenbaum-nov-2026/Tanenbaum2026'))
const TalkLivePhone = lazy(() => import('./pages/tanenbaum-nov-2026/LivePhone'))
const Mcc2026 = lazy(() => import('./pages/mcc-nov-2026/Mcc2026'))
const MccPhone = lazy(() => import('./pages/mcc-nov-2026/MccPhone'))
const Talks     = lazy(() => import('./pages/talks/Talks'))
const BreathEvidence = lazy(() => import('./pages/breathevidence/BreathEvidence'))
const Psy240Trial = lazy(() => import('./pages/psy240trial/Psy240Trial'))
const BeltScope = lazy(() => import('./pages/beltscope/BeltScope'))
const TagScope = lazy(() => import('./pages/tagscope/TagScope'))
const CameraScope = lazy(() => import('./pages/camerascope/CameraScope'))
const DawnFlight = lazy(() => import('./games/DawnFlight/DawnFlight'))

// Academic partition (src/academic/) — Lecture Lounge lives here, the Field
// Guide ingest portal joins it. Separate chunk group from research admin and
// from the rest of the app, wrapped in its own error boundary below so a
// crash here can't blank the rest of the site.
const ClassRoom        = lazy(() => import('./academic/lecture-lounge/ClassRoom'))
const WeeklyWall       = lazy(() => import('./academic/lecture-lounge/WeeklyWall'))
const WeeklyQuiz       = lazy(() => import('./academic/lecture-lounge/WeeklyQuiz'))
const ClassTest        = lazy(() => import('./academic/lecture-lounge/ClassTest'))
const TestReview       = lazy(() => import('./academic/lecture-lounge/TestReview'))
const WeeklyArchive    = lazy(() => import('./academic/lecture-lounge/WeeklyArchive'))
const ClassVerifyEmail = lazy(() => import('./academic/lecture-lounge/ClassVerifyEmail'))
const ClassConfirmSignup = lazy(() => import('./academic/lecture-lounge/ClassConfirmSignup'))
const ClassConsole     = lazy(() => import('./academic/lecture-lounge/ClassConsole'))
const ClassScreen      = lazy(() => import('./academic/lecture-lounge/ClassScreen'))
const RunOfShowProposal = lazy(() => import('./academic/lecture-lounge/RunOfShowProposal'))
const ClassSlides      = lazy(() => import('./academic/lecture-lounge/ClassSlides'))
const ClassBoards      = lazy(() => import('./academic/lecture-lounge/ClassBoards'))
const LectureLoungeAdminPage = lazy(() => import('./academic/lecture-lounge/LectureLoungeAdminPage'))
const AcademicHome         = lazy(() => import('./academic/AcademicHome'))
const CourseHome           = lazy(() => import('./academic/CourseHome'))
// Field Guide auths against the separate radlab-academic Supabase project;
// its guard carries that login flow, so it's lazy like the pages (unlike the
// small static guards above).
const FieldGuideStaffRoute = lazy(() => import('./academic/fieldguide/FieldGuideStaffRoute'))
const IngestPortal         = lazy(() => import('./academic/fieldguide/IngestPortal'))
const ReviewQueue          = lazy(() => import('./academic/fieldguide/ReviewQueue'))
const SubmissionsQueue     = lazy(() => import('./academic/fieldguide/SubmissionsQueue'))
// The wiki reader takes any active enrollment, not just staff — students read
// through the same components, and RLS decides what comes back.
const FieldGuideMemberRoute = lazy(() => import('./academic/fieldguide/FieldGuideMemberRoute'))
const ChapterMap           = lazy(() => import('./academic/fieldguide/ChapterMap'))
const ContributionHowTo    = lazy(() => import('./academic/fieldguide/ContributionHowTo'))
const MyContributions      = lazy(() => import('./academic/fieldguide/MyContributions'))
const WikiIndex            = lazy(() => import('./academic/fieldguide/wiki/WikiIndex'))
const WikiPage             = lazy(() => import('./academic/fieldguide/wiki/WikiPage'))
const GapBrowser           = lazy(() => import('./academic/fieldguide/GapBrowser'))
const LegacyFieldGuideRedirect = lazy(() => import('./academic/fieldguide/LegacyFieldGuideRedirect'))
const CorrectionsFeed      = lazy(() => import('./academic/fieldguide/CorrectionsFeed'))
const WhatsNew             = lazy(() => import('./academic/fieldguide/WhatsNew'))
const RosterAdmin          = lazy(() => import('./academic/fieldguide/RosterAdmin'))
const TrackingPage         = lazy(() => import('./academic/fieldguide/TrackingPage'))
const ExtensionsPage       = lazy(() => import('./academic/fieldguide/ExtensionsPage'))
const ReadingQueue         = lazy(() => import('./academic/fieldguide/ReadingQueue'))
const FieldGuideJoin       = lazy(() => import('./academic/fieldguide/Join'))
const SignInConfirm        = lazy(() => import('./academic/fieldguide/SignInConfirm'))

// Workbench — shared Claude Code sessions. Its own partition again: own guards
// (WorkbenchRoute / WorkbenchAdminRoute), own chrome (plain Nav, not AdminLayout),
// own ErrorBoundary. Deliberately not under /admin, because the audience is lab
// members reading Norm's work, not researchers administering studies.
const WorkbenchPage      = lazy(() => import('./workbench/WorkbenchPage'))
const WorkbenchAdminPage = lazy(() => import('./workbench/WorkbenchAdminPage'))

// Research admin section — separate partition from Lecture Lounge.
const AdminLayout   = lazy(() => import('./layouts/AdminLayout'))
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const SessionLibrary = lazy(() => import('./pages/admin/SessionLibrary'))
const SessionBuilder = lazy(() => import('./pages/admin/SessionBuilder'))
const StudyLibrary     = lazy(() => import('./pages/admin/StudyLibrary'))
const StudyDetail      = lazy(() => import('./pages/admin/StudyDetail'))
const StudyFormPage    = lazy(() => import('./pages/admin/StudyFormPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
const StudySessionRunner = lazy(() => import('./pages/admin/StudySessionRunner'))
const QuestionnairesPage   = lazy(() => import('./pages/admin/QuestionnairesPage'))
const QuestionnaireUpload  = lazy(() => import('./pages/admin/QuestionnaireUpload'))
const QuestionnairePreview = lazy(() => import('./pages/admin/QuestionnairePreview'))
const AdvancedInstrumentPreview = lazy(() => import('./pages/admin/AdvancedInstrumentPreview'))
const InstrumentStylesPage = lazy(() => import('./pages/admin/InstrumentStylesPage'))
const AdoptedInstrumentPage = lazy(() => import('./pages/admin/AdoptedInstrumentPage'))
const InstrumentCreatePage = lazy(() => import('./pages/admin/InstrumentCreatePage'))
const DataExportPage       = lazy(() => import('./pages/admin/DataExportPage'))
const CompensationPage     = lazy(() => import('./pages/admin/CompensationPage'))
const VideoLibrary         = lazy(() => import('./pages/admin/VideoLibrary'))
const VideoUpload          = lazy(() => import('./pages/admin/VideoUpload'))
const TaskLibrary          = lazy(() => import('./pages/admin/TaskLibrary'))
const TrainingLibrary      = lazy(() => import('./pages/admin/TrainingLibrary'))
const GuidesIndex          = lazy(() => import('./pages/admin/guides/GuidesIndex'))
const GuidePage            = lazy(() => import('./pages/admin/guides/GuidePage'))
const TrainingUpload       = lazy(() => import('./pages/admin/TrainingUpload'))
const AudioAdmin    = lazy(() => import('./pages/admin/AudioAdmin'))
const AudioUpload   = lazy(() => import('./pages/admin/AudioUpload'))
const AdminGamesPage    = lazy(() => import('./pages/admin/GamesPage'))
const VasLibraryPage   = lazy(() => import('./pages/admin/VasLibraryPage'))
const VasUploadPage    = lazy(() => import('./pages/admin/VasUploadPage'))
const VasPackageBuilder = lazy(() => import('./pages/admin/VasPackageBuilder'))
const VasPreviewPage   = lazy(() => import('./pages/admin/VasPreviewPage'))
const SliderCreatePage      = lazy(() => import('./pages/admin/SliderCreatePage'))
const ScreenerLibraryPage  = lazy(() => import('./pages/admin/ScreenerLibraryPage'))
const ExperimentBuilder    = lazy(() => import('./pages/admin/ExperimentBuilder'))
const StudyBalancePage     = lazy(() => import('./pages/admin/StudyBalancePage'))
const LilianaCreditPage    = lazy(() => import('./pages/admin/LilianaCreditPage'))
const StudyReportsPage = lazy(() => import('./pages/admin/StudyReportsPage'))
const DisplaysPage         = lazy(() => import('./pages/admin/DisplaysPage'))
const DisplayEditorPage    = lazy(() => import('./pages/admin/DisplayEditorPage'))
const UserAdminPage        = lazy(() => import('./pages/admin/UserAdminPage'))
const Diagnostics          = lazy(() => import('./pages/admin/Diagnostics'))
const AvatarPngBackfill    = lazy(() => import('./pages/admin/AvatarPngBackfill'))

const LabLayout      = lazy(() => import('./layouts/LabLayout'))
const AboutPage      = lazy(() => import('./pages/lab/AboutPage'))
const PeoplePage     = lazy(() => import('./pages/lab/PeoplePage'))
const ResearchPage   = lazy(() => import('./pages/lab/ResearchPage'))
const PublicationsPage = lazy(() => import('./pages/lab/PublicationsPage'))
const ContactPage    = lazy(() => import('./pages/lab/ContactPage'))
const MediaPage      = lazy(() => import('./pages/lab/MediaPage'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

// Blank themed background rather than a spinner — most chunks are small and
// load fast, especially on repeat visits once the browser has them cached.
function RouteFallback() {
  return <div style={{ minHeight: '100vh', background: 'var(--bg)' }} />
}

const queryClient = new QueryClient()

function roleToPath(role) {
  if (role === 'lab')         return '/admin'
  if (role === 'participant') return '/study'
  return '/dashboard'
}

// Guards a game that unlocks only once its prerequisite has been played, and
// bounces to the prerequisite with `?from=<this game's route slug>` so that
// game can explain why the user landed there.
//
// `unlocked` is tri-state: undefined while the profile read is in flight, and
// we render nothing rather than bounce — redirecting on a not-yet-loaded value
// would throw out a user who has in fact unlocked the game.
//
// The gates here mirror `unlock` in src/data/games.js, which drives the padlock
// on the games page. Change one, change the other.
function UnlockGuard({ unlocked, to, from, children }) {
  if (unlocked === undefined) return null
  if (unlocked === false) return <Navigate to={`${to}?from=${from}`} replace />
  return children
}

// Requires auth + onboarding + avatar. New public users (no consent/demographics
// on record and no avatar yet) are routed through /welcome first (Ripple WP1);
// existing users with an avatar keep the old /ripple/avatar path until the
// WP2 migration beat lands.
function ProtectedRoute({ session, hasAvatar, needsWelcome, needsRippleName, children }) {
  if (session === undefined) return null                          // auth loading
  if (!session) return <Navigate to="/login" replace />
  if (needsWelcome === undefined) return null                    // role/onboarding check in progress
  if (needsWelcome) return <Navigate to="/welcome" replace />
  if (hasAvatar === undefined) return null                       // avatar check in progress
  if (hasAvatar === false) return <Navigate to="/ripple/avatar" replace />
  if (needsRippleName === undefined) return null                 // ripple name check in progress
  if (needsRippleName) return <Navigate to="/ripple/name" replace />
  return children
}

// Dashboard only (2026-08-13 Account/My Ripple redesign): a user who has
// never completed a single check-in doesn't see the Dashboard at all — before
// this, WelcomeFlow's Finish screen offered "Go to Dashboard" right beside
// "Check-in with [Name]" as an equally valid choice, so a brand-new user could
// skip check-in entirely. Everyone else's Dashboard access is unaffected, and
// this check is Dashboard-specific — Games/Account/My Ripple never gate on it.
// "Never checked in" ≠ "not checked in today": the on-platform nudge for that
// (GamesPage's CheckinReminder, Dashboard's RippleCard CTA) is unconditional
// and unrelated to this one-time gate.
function DashboardRoute({ session, hasAvatar, needsWelcome, needsRippleName, neverCheckedIn, children }) {
  if (session === undefined) return null
  if (!session) return <Navigate to="/login" replace />
  if (needsWelcome === undefined) return null
  if (needsWelcome) return <Navigate to="/welcome" replace />
  if (hasAvatar === undefined) return null
  if (hasAvatar === false) return <Navigate to="/ripple/avatar" replace />
  if (needsRippleName === undefined) return null
  if (needsRippleName) return <Navigate to="/ripple/name" replace />
  if (neverCheckedIn === undefined) return null
  // ?from=dashboard so CheckinFlow can say why the user landed here — the
  // same courtesy UnlockGuard extends for the game-prerequisite bounces.
  if (neverCheckedIn) return <Navigate to="/checkin?from=dashboard" replace />
  return children
}

// Requires auth only — used for /ripple/avatar so the guard doesn't loop.
// Legacy /class/:slug/<sub> → /academic/:slug/lounge/<sub>. The slug IS the
// lowercase course code by convention (classes.slug === lc(courses.code)), so
// it can be interpolated straight into the course path.
// The old phone remote URL — now the console's Run tab wearing a redirect.
function RemoteToConsole() {
  const { courseCode } = useParams()
  return <Navigate to={`/academic/${courseCode}/lounge/console?tab=run`} replace />
}

function ReportsRedirect() {
  const { courseCode } = useParams()
  return <Navigate to={`/academic/${courseCode}/submissions?tab=reports`} replace />
}

function LegacyLoungeRedirect({ sub = '' }) {
  const { slug, checkinId } = useParams()
  const to = `${loungePath(slug)}${sub}${checkinId ? `/${checkinId}` : ''}`
  return <Navigate to={to} replace />
}

function AuthRoute({ session, children }) {
  if (session === undefined) return null
  if (!session) return <Navigate to="/login" replace />
  return children
}

function PublicOnlyRoute({ session, role, children }) {
  if (session === undefined || (session && role === undefined)) return null
  if (session) return <Navigate to={roleToPath(role)} replace />
  return children
}

function PageErrorBoundary({ children }) {
  const { pathname } = useLocation()
  return <ErrorBoundary label="RADlab" resetKey={pathname}>{children}</ErrorBoundary>
}

export default function App() {
  const [session,              setSession]              = useState(undefined)
  const [role,                 setRole]                 = useState(undefined)
  const [superAdmin,           setSuperAdmin]           = useState(undefined)
  const [hasAvatar,            setHasAvatar]            = useState(undefined)
  const [firstContactComplete, setFirstContactComplete] = useState(undefined)
  const [stillWaterPlayed,     setStillWaterPlayed]     = useState(undefined)
  const [onboardingComplete,   setOnboardingComplete]   = useState(undefined)
  const [rippleNamed,          setRippleNamed]          = useState(undefined)
  const [neverCheckedIn,       setNeverCheckedIn]       = useState(undefined)
  // Lecture Lounge membership. Class accounts skip the research onboarding
  // for /ripple ONLY (Norm, 2026-09-05): avatar + name is their whole setup,
  // no consent/demographics/reminders — those belong to research accounts,
  // and collecting them from students muddies the teaching/research boundary.
  // Every OTHER gated surface keeps plain needsWelcome, which is exactly the
  // rule "want the main site? do the full onboarding".
  const [isClassMember,        setIsClassMember]        = useState(undefined)

  // Everything App needs to know about the signed-in user, in ONE round trip:
  // get_session_bootstrap() (supabase/migrations/20260910_session_bootstrap_rpc.sql).
  //
  // This was five separate reads — profiles, avatars, ripples for the name,
  // ripples AGAIN for last_checkin_on, class_members — and they do not run only
  // when someone signs in. auth-js re-runs _recoverAndRefresh() on every
  // visibilitychange → visible and emits SIGNED_IN straight from storage, with
  // no auth-server traffic at all, so every tab switch replayed all five. Over
  // one two-hour lecture (2026-09-09) that came to 9,072 requests: 57% of every
  // browser REST call the whole site made in that window, against 733 for the
  // check-ins the lecture actually ran on.
  //
  // The RPC is SECURITY INVOKER, so the same RLS picks the same rows — we ask
  // once instead of five times, not with more authority. The defaults below
  // mirror the old ones exactly, including on failure: a null `data` from an
  // RPC error lands on the same values the five separate failures produced.
  async function loadUserState() {
    const { data } = await supabase.rpc('get_session_bootstrap')
    const r = data?.role ?? 'public'
    setRole(r)
    setSuperAdmin(!!data?.super_admin)
    setOnboardingComplete(data?.onboarding_complete ?? false)
    setFirstContactComplete(data?.first_contact_complete ?? false)
    setStillWaterPlayed(!!data?.still_water_played)
    setHasAvatar(!!data?.has_avatar)
    // Dashboard-only gate (DashboardRoute) — see its comment for why "ever"
    // and not "today".
    setNeverCheckedIn(data?.never_checked_in ?? true)
    setIsClassMember(!!data?.is_class_member)
    // Read for ALL public users, not just onboarded ones (2026-07-30): the name
    // is what distinguishes a user part-way through the current /welcome flow from
    // a legacy user who predates it — see needsWelcome. Non-public roles never
    // walk that flow, so they count as named without being asked.
    setRippleNamed(r === 'public' ? !!data?.ripple_named : true)
  }

  function clearUserState() {
    setRole(null); setSuperAdmin(false); setHasAvatar(undefined); setFirstContactComplete(undefined); setStillWaterPlayed(undefined); setOnboardingComplete(undefined); setRippleNamed(undefined); setNeverCheckedIn(undefined); setIsClassMember(undefined)
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const s = data.session ?? null
      setSession(s)
      if (s) loadUserState()
      else   clearUserState()
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => {
      const sess = s ?? null
      setSession(sess)
      if (sess) loadUserState()
      else      clearUserState()
    })
    return () => subscription.unsubscribe()
  }, [])

  // Ripple onboarding guards:
  //   needsWelcome    — public user who hasn't finished /welcome → /welcome (full flow)
  //   needsRippleName — existing public user, onboarded but no Ripple name yet → /ripple/name (migration beat)
  //
  // "Hasn't finished" cannot be read off the avatar row alone. Until 2026-07-30 it
  // could: the avatar was written on the LAST content step, so no-avatar ≈ not-done.
  // The Ripple-first reorder moved that write to the consent step, which silently
  // opened the exit — a user who agreed and then clicked any link in the global Nav
  // passed this guard with demographics and reminders never collected, and
  // onboarding_complete still false. Caught 2026-07-30 walking the new flow live.
  //
  // So the two states are told apart by the Ripple's NAME, written in the same
  // transaction as the avatar by WelcomeFlow's persistRipple():
  //   no avatar                  → brand-new user, hasn't started  → /welcome
  //   avatar + name, not complete→ part-way through the new flow   → /welcome (resumes)
  //   avatar, NO name, not complete → legacy user predating the flow → left alone
  const needsWelcome =
    (role === undefined || onboardingComplete === undefined || hasAvatar === undefined || rippleNamed === undefined)
      ? undefined
      : role === 'public' && onboardingComplete === false && (hasAvatar === false || rippleNamed === true)

  const needsRippleName =
    (role === undefined || onboardingComplete === undefined || rippleNamed === undefined)
      ? undefined
      : role === 'public' && onboardingComplete === true && rippleNamed === false

  return (
    <QueryClientProvider client={queryClient}>
      <AuraFilterDef />
      <BrowserRouter>
        <ScrollToTop />
        <RouteTitle />
        {/* Every page, including the ones with no boundary of their own: a crash
            shows a message instead of a blank page. */}
        <PageErrorBoundary>
        <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/"         element={<Landing session={session} />} />
          <Route path="/platform" element={<PlatformPage session={session} />} />
          {/* UTMaps, the UTM Wellness Maps Project (was a Google Sites page at utmap.org) */}
          <Route path="/utmaps" element={<UtMaps session={session} />} />
          {/* Plain-language summary of the UTMAP manuscript (under review; labelled not peer reviewed) */}
          <Route path="/utmaps/findings" element={<UtMapsFindings session={session} />} />
          <Route path="/login"  element={<PublicOnlyRoute session={session} role={role}><Login /></PublicOnlyRoute>} />
          <Route path="/signup" element={<PublicOnlyRoute session={session} role={role}><Signup /></PublicOnlyRoute>} />
          <Route path="/forgot-password" element={<PublicOnlyRoute session={session} role={role}><ForgotPassword /></PublicOnlyRoute>} />
          {/* No session/role guard — Supabase establishes a temporary recovery session when this link is followed from email */}
          <Route path="/reset-password" element={<ResetPassword />} />
          {/* Email confirmation landing — no guard; Supabase sets the session from the URL hash on arrival */}
          <Route path="/verified" element={<Verified session={session} />} />

          <Route path="/dashboard" element={
            <DashboardRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName} neverCheckedIn={neverCheckedIn}>
              <Dashboard session={session} />
            </DashboardRoute>
          } />

          {/*
            Public, read-only for guests (revised Games Page, Figma 4047:3653):
            the catalogue is browsable logged-out, but every card routes to
            /signup rather than into the game. Logged-in users get the check-in
            reminder and the unlock gates. Deliberately NOT wrapped in
            ProtectedRoute — a guest landing here is the designed state.
          */}
          <Route path="/games" element={<GamesPage session={session} />} />

          {/*
            The two destinations of the header's avatar menu (2026-08-13
            Account/My Ripple redesign, merged from three): /ripple = the
            Ripple itself plus what customizing it has earned, /account = who
            you are, account mechanics, password, deletion. Split by the
            "avatar → ripple, everything else → account" rule. /ripple is
            distinct from the /ripple/name migration beat below, which is an
            onboarding step, not a destination.
          */}
          {/* Class members bypass the /welcome bounce on /ripple — undefined
              while the membership check is in flight, so a student is never
              briefly misrouted into the research onboarding. */}
          <Route path="/ripple" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar}
              needsWelcome={isClassMember === undefined ? (session ? undefined : needsWelcome) : (needsWelcome && !isClassMember)}
              needsRippleName={isClassMember ? false : needsRippleName}>
              <MyRipplePage session={session} />
            </ProtectedRoute>
          } />

          <Route path="/account" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <AccountPage session={session} />
            </ProtectedRoute>
          } />

          {/* Old routes from the pre-2026-08-13 three-way split — kept as
              redirects for anyone with an open tab or a bookmark. */}
          <Route path="/profile" element={<Navigate to="/account" replace />} />
          <Route path="/settings" element={<Navigate to="/account" replace />} />

          {/*
            Ripple — public-tier onboarding/login concierge. Own partition per
            the Lecture Lounge precedent: own lazy chunk, own error boundary so
            a crash here can never block login or the dashboard.
            AuthRoute only — this flow runs BEFORE the avatar guard is satisfied.
          */}
          <Route element={<ErrorBoundary label="Ripple"><Outlet /></ErrorBoundary>}>
            <Route path="/welcome" element={
              <AuthRoute session={session}>
                <WelcomeFlow session={session} onComplete={() => { setOnboardingComplete(true); setHasAvatar(true); setRippleNamed(true) }} />
              </AuthRoute>
            } />
            <Route path="/ripple/name" element={
              <AuthRoute session={session}>
                <RippleName session={session} onNamed={() => setRippleNamed(true)} />
              </AuthRoute>
            } />
            <Route path="/checkin" element={
              <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
                {/* onCheckedIn, NOT onComplete: onComplete overrides the
                    flow's exit navigation, which is how "Maybe later" briefly
                    went dead (2026-08-13). */}
                <CheckinFlow session={session} context="manual" showNav={true} onCheckedIn={() => setNeverCheckedIn(false)} />
              </ProtectedRoute>
            } />
          </Route>

          {/* AuthRoute (no avatar guard) — this IS the onboarding screen.
              Path renamed from /profile/avatar 2026-08-13 (avatar → ripple). */}
          <Route path="/ripple/avatar" element={
            <AuthRoute session={session}>
              <AvatarEditor session={session} setHasAvatar={setHasAvatar} />
            </AuthRoute>
          } />
          <Route path="/profile/avatar" element={<Navigate to="/ripple/avatar" replace />} />

          <Route path="/games/pond-watch" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <Nav session={session} />
              <PondWatch userId={session?.user?.id} studyId={null} onSessionComplete={savePondWatchSession} />
            </ProtectedRoute>
          } />

          <Route path="/games/first-contact" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <FirstContact
                session={session}
                onComplete={() => setFirstContactComplete(true)}
              />
            </ProtectedRoute>
          } />

          <Route path="/games/ebb-flow" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <UnlockGuard unlocked={firstContactComplete} to="/games/first-contact" from="ebb-flow">
                <EbbAndFlow session={session} onSessionComplete={saveEbbFlowSession} />
              </UnlockGuard>
            </ProtectedRoute>
          } />

          {/* Night Safari (docs/markdowns/safari_build_plan.md). The old Owl Barn URL
              redirects: the admin games page and the prototypes index still link it. */}
          <Route path="/games/owl-barn" element={<Navigate to="/safari/owl-barn" replace />} />
          <Route element={<ErrorBoundary label="Night Safari"><Outlet /></ErrorBoundary>}>
            <Route path="/safari" element={
              <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
                <SafariHub />
              </ProtectedRoute>
            } />
            <Route path="/safari/owl-barn" element={
              <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
                <SafariOwlBarn session={session} />
              </ProtectedRoute>
            } />
          </Route>

          <Route path="/games/still-water" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <StillWater session={session} />
            </ProtectedRoute>
          } />

          <Route path="/games/face-read" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <UnlockGuard unlocked={stillWaterPlayed} to="/games/still-water" from="face-read">
                <FaceRead session={session} />
              </UnlockGuard>
            </ProtectedRoute>
          } />

          <Route path="/games/drift" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <Drift session={session} />
            </ProtectedRoute>
          } />

          <Route path="/games/delve" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <Delve session={session} />
            </ProtectedRoute>
          } />

          <Route path="/games/tune" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <Tune session={session} />
            </ProtectedRoute>
          } />

          <Route path="/games/alongside" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <Alongside session={session} />
            </ProtectedRoute>
          } />

          <Route path="/games/sidelong" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <Sidelong session={session} />
            </ProtectedRoute>
          } />

          <Route path="/games/farm-joy" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <FarmJoy session={session} />
            </ProtectedRoute>
          } />

          <Route path="/games/experience-factory" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <ExperienceFactory session={session} />
            </ProtectedRoute>
          } />

          <Route path="/games/breath-belt" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <BreathBelt />
            </ProtectedRoute>
          } />

          {/* Breath Guardian — hold-to-inhale dome game; fullscreen fixed overlay
              with its own in-game exit link, so no Nav here (it would be covered). */}
          <Route path="/games/breath-guardian" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <UnlockGuard unlocked={firstContactComplete} to="/games/first-contact" from="breath-guardian">
                <BreathGuardian session={session} />
              </UnlockGuard>
            </ProtectedRoute>
          } />

          <Route path="/games/kite" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <Kite session={session} />
            </ProtectedRoute>
          } />
          {/* Kite was briefly /games/free-breath on dev — forward anything bookmarked */}
          <Route path="/games/free-breath" element={<Navigate to="/games/kite" replace />} />

          <Route path="/games/aptitude-suite" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <AptitudeSuite session={session} />
            </ProtectedRoute>
          } />

          <Route path="/games/word-max" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <WordMax />
            </ProtectedRoute>
          } />

          <Route path="/games/color-max" element={
            <ProtectedRoute session={session} hasAvatar={hasAvatar} needsWelcome={needsWelcome} needsRippleName={needsRippleName}>
              <ColorMax session={session} />
            </ProtectedRoute>
          } />

          {/* Participant consent — auth required, no avatar guard */}
          <Route path="/study/:studyId/consent" element={
            <AuthRoute session={session}>
              <ConsentPage session={session} />
            </AuthRoute>
          } />

          {/* External participant enrollment (SONA / Prolific) — no auth guard */}
          <Route path="/study/join" element={<StudyJoin />} />
          {/* Open recruitment (QR codes, ads) -- public, no auth */}
          <Route path="/join/:slug" element={<OpenJoin />} />

          {/* Public self-enrollment — consent, then identifiers, then a
              confirmation email. Both unguarded: a prospective participant has
              no account, and the emailed link commonly opens on a different
              device from the one that filled the form. */}
          <Route path="/study/signup" element={<StudySignup />} />
          <Route path="/study/verify" element={<StudyVerify />} />

          {/* Standalone participant link — no nav or auth guard.
              Wrapped 2026-09-05: this route had no boundary while Ripple,
              Workbench and Academic all did, so anything throwing here blanked
              the page mid-session with nothing recorded. SessionStepBoundary
              inside SessionEntry handles the step area (and logs where it
              broke); this catches the rest — token exchange, consent, screener. */}
          <Route element={<ErrorBoundary label="Session"><Outlet /></ErrorBoundary>}>
            <Route path="/s/:token" element={<SessionEntry />} />
          </Route>

          {/* Brand/press-kit page — logos, crests, palette, fonts. Not linked in nav, direct URL only. */}
          <Route path="/brand" element={<BrandAssets />} />

          {/* Dev-only test harness — component guards with import.meta.env.DEV */}
          <Route path="/dev/video-test" element={<VideoTest />} />
          <Route path="/dev/audio-test" element={<AudioTest />} />
          {/* Every shared primitive in every variant -- the live reference /brand
              points to. Super admin only (2026-10-04), on the live site too. */}
          <Route element={<SuperAdminRoute session={session} superAdmin={superAdmin} />}>
            <Route path="/dev/ui-kit" element={<UiKit />} />
          </Route>
          {/* Every game's instruction screen in one place (the games are auth-gated) */}
          <Route path="/dev/game-intros" element={<GameIntroPreview />} />
          <Route path="/dev/game-icons" element={<GameIconTrial />} />
          {/* Phase 4 onboarding step previews (?step=welcome|data|demographics|ripple|finish) */}
          <Route path="/dev/onboarding-preview" element={<OnboardingPreview />} />
          {/* Dashboard Insights widget with synthetic data (?state=rich|sparse|empty) */}
          <Route path="/dev/insights-preview" element={<InsightsPreview />} />
          <Route path="/dev/body-diagram-preview" element={<BodyDiagramPreview />} />
          <Route path="/dev/breath-sensation-preview" element={<BreathSensationPreview />} />
          <Route path="/dev/class-rct" element={<ClassRctPreview />} />
          <Route path="/dev/alongside-preview" element={<AlongsidePreview />} />
          <Route path="/dev/sidelong-preview" element={<SidelongPreview />} />
          <Route path="/dev/owl-barn-preview" element={<OwlBarnPreview />} />
          {/* Sense Foraging 2b's free-choice pause in a mock survey; nothing saved (?fast=1 shortens the timers) */}
          <Route path="/dev/sensing-pause-preview" element={<SensingPausePreview />} />
          {/* BCAT threshold task, no-save preview without signing in; `npm run dev` only (?arm=&demo=1&simulate=1) */}
          <Route path="/dev/bcat-threshold" element={<BcatThresholdPreview />} />
          {/* Breath-signal instrumentation for biofeedback game dev; ?sim=1 for beltless */}
          <Route path="/dev/breath-lab" element={<BreathLab />} />
          {/* Microphone breath-rate prototype — can a webcam/phone mic hear breathing? Local only, saves nothing */}
          <Route path="/dev/mic-breath" element={<MicBreathLab />} />
          {/* Windward M0: two breath pads against one button, on phones. Unlisted, no sign-in; saves nothing off the device */}
          <Route path="/dev/windward-controls" element={<WindwardControls />} />
          {/* Windward, the game and its workshop pages. Unlisted, no sign-in; everything stays on the device */}
          <Route path="/windward/*" element={<ErrorBoundary label="Windward"><Windward /></ErrorBoundary>} />
          <Route path="/dev/windward-lab" element={<WindwardLab />} />
          <Route path="/dev/windward-kites" element={<WindwardKites />} />
          <Route path="/dev/windward-look" element={<WindwardLook />} />
          <Route path="/dev/windward-bench" element={<WindwardBench />} />
          <Route path="/dev/windward-cast" element={<WindwardCast />} />
          <Route path="/dev/windward-scenes" element={<WindwardScenes />} />
          <Route path="/dev/windward-sounds" element={<WindwardSounds />} />
          {/* Kite (né Free Breathing) graduated to the catalog (2026-09-04) — old dev URL forwards */}
          <Route path="/dev/free-breath" element={<Navigate to="/games/kite" replace />} />

          {/* Conference demo — no auth, writes nothing; ?sim=1 for beltless rehearsal */}
          <Route path="/demo/breath-belt" element={<BreathBeltDemo />} />
          {/*
            Classroom "try" routes: the real games, logged-out, for lecture
            audiences who have no account. Mounted with session={null}, so
            every Supabase write in them is skipped (each is guarded on
            userId) and nothing is recorded, even for a logged-in visitor.
            Kite runs silent. Linked from the /bpmh-sep-2026 deck by QR.
          */}
          <Route element={<ErrorBoundary label="Try"><Outlet /></ErrorBoundary>}>
            <Route path="/try/delve" element={<Delve session={null} />} />
            <Route path="/try/kite" element={<Kite session={null} silent />} />
            <Route path="/try/face-read" element={<FaceRead session={null} />} />
          </Route>
          {/* Keynote opener — whole-room pacer, no device, no data */}
          <Route path="/demo/pacer-opener" element={<PacerOpenerDemo />} />
          {/* Talk audience poll — public, anonymous; answers via talk_poll_submit() (20261012_talk_polls) */}
          <Route path="/poll/:code" element={<TalkPollPhone />} />
          {/* Tanenbaum talk phone: mood tap, then a live Toggle practice (20261108_talk_poll_toggles) */}
          <Route path="/live/:code" element={<TalkLivePhone />} />
          {/* MCC Summit talk phone: eight statements, then a Toggle on sounds (20261111_talk_poll_scale) */}
          <Route path="/mcc" element={<MccPhone />} />
          <Route path="/mcc/:code" element={<MccPhone />} />
          {/* Ember — breath biofeedback campfire; ?sim=1 for beltless rehearsal */}
          <Route path="/demo/ember" element={<Ember />} />
          {/* Mirror — breath-driven avatar + materializing calibration; ?sim=1 beltless */}
          <Route path="/demo/mirror" element={<Mirror />} />
          {/*
            Talks — private slide-deck hub + the decks it lists, gated by
            TalksRoute (superAdmin only for now; widen to lab admins with a
            one-line change in TalksRoute). Everything here requires login:
            /talks is the index, the deck routes are the click-through shows.
          */}
          <Route element={<TalksRoute session={session} role={role} superAdmin={superAdmin} />}>
            <Route path="/talks" element={<Talks />} />
            {/* ISARP keynote deck — click-through, doubles as read-later resource */}
            <Route path="/keynote" element={<Keynote />} />
            {/* toni_july_2026 deck — fMRI preprocessing + downstream analysis with an AI agent */}
            <Route path="/toni-july-2026" element={<ToniJuly2026 />} />
            {/* Adobe L&D deck — sense foraging for growth, with two embedded room exercises */}
            <Route path="/adobe-aug-2026" element={<AdobeAug2026 />} />
            {/* CUNY deck — imported from PowerPoint as pre-rendered click-step images */}
            <Route path="/cuny-2026" element={<Cuny2026 />} />
            {/* BPMH guest lecture — two-hour interactive deck; phone activities are public /prototypes/ pages */}
            <Route path="/bpmh-sep-2026" element={<BpmhSep2026 />} />
            {/* ISCR 2026 — 8-minute BCAT talk; the room runs two trials in the first minute */}
            <Route path="/iscr-2026" element={<Iscr2026 />} />
            {/* Social-personality group talk, Oct 2026 — room breathing demo with a live phone poll */}
            <Route path="/socpers-oct-2026" element={<SocPers2026 />} />
            {/* Tanenbaum Symposium, Nov 2026 — aging and attention; live mood + Toggle on phones */}
            <Route path="/tanenbaum-nov-2026" element={<Tanenbaum2026 />} />
            {/* MCC Summit, Nov 15 2026 (Zoom): doing and sensing; phone questionnaire + Toggle */}
            <Route path="/mcc-nov-2026" element={<Mcc2026 />} />
          </Route>

          {/*
            BCAT-DDM planning page, shared with a student. Lab/admin roles plus a
            guest list of account ids in BreathEvidenceRoute (UX gate, like Talks).
          */}
          <Route element={<BreathEvidenceRoute session={session} role={role} superAdmin={superAdmin} />}>
            <Route path="/breathevidence" element={<BreathEvidence />} />
          </Route>

          {/* The teaching trial's launch tracker (Oct 2026): lab only. */}
          <Route element={<LabOnlyRoute session={session} role={role} superAdmin={superAdmin} kicker="Teaching trial · launch tracker" />}>
            <Route path="/psy240trial" element={<Psy240Trial />} />
          </Route>

          {/* Belt Scope (Nov 2026): live Polar H10 readout for strap-fitting tests. Lab only; saves locally, writes nothing to a server. */}
          <Route element={<LabOnlyRoute session={session} role={role} superAdmin={superAdmin} kicker="Lab · Belt Scope" />}>
            <Route path="/belt-scope" element={<BeltScope />} />
          </Route>

          {/* Tag Scope (Dec 2026): can a Minew E8S tag's BLE advertisements show breathing? Phone-first, lab only; saves locally, writes nothing to a server. */}
          <Route element={<LabOnlyRoute session={session} role={role} superAdmin={superAdmin} kicker="Lab · Tag Scope" />}>
            <Route path="/tag-scope" element={<TagScope />} />
          </Route>

          {/* Camera Scope (Dec 2026): breathing from an ordinary camera, compared with the E8S tag in a guided self-test. Phone-first, lab only; saves locally, uploads nothing. */}
          <Route element={<LabOnlyRoute session={session} role={role} superAdmin={superAdmin} kicker="Lab · Camera Scope" />}>
            <Route path="/camera-scope" element={<CameraScope />} />
          </Route>

          {/* Dawn Flight (Dec 2026): a slow duck game steered by the breath, on Camera Scope's signal. Lab only, first version; nothing is saved or sent. */}
          <Route element={<LabOnlyRoute session={session} role={role} superAdmin={superAdmin} kicker="Lab · Dawn Flight" />}>
            <Route path="/dawn-flight" element={<DawnFlight />} />
          </Route>

          {/*
            Academic partition — Lecture Lounge (and, next, the Field Guide
            ingest portal). Own chunk group (every component separately
            lazy-loaded), own error boundary (a crash here shows a scoped
            error screen instead of blanking the whole app), own admin
            route/layout entirely separate from research admin
            (LectureLoungeAdminRoute, not AdminRoute/AdminLayout).
            Student-facing /class/:slug URLs deliberately stay short — they
            are typed from projector QR codes and baked into sent emails.
          */}
          {/* Workbench — Claude Code sessions Norm shares with lab members.
              Partitioned like Lecture Lounge: own guards, own chrome, own
              boundary. /workbench/admin is super-admin-only and sits *inside*
              the member guard's sibling, not nested under it, so the two
              guards stay independently readable.
              Route order matters only nominally — React Router ranks the
              static "admin" segment above the :sessionId param. */}
          <Route element={<ErrorBoundary label="Workbench"><Outlet /></ErrorBoundary>}>
            <Route element={<WorkbenchAdminRoute session={session} superAdmin={superAdmin} />}>
              <Route path="/workbench/admin" element={<WorkbenchAdminPage session={session} />} />
              <Route path="/workbench/admin/:sessionId" element={<WorkbenchAdminPage session={session} />} />
            </Route>
            <Route element={<WorkbenchRoute session={session} />}>
              <Route path="/workbench" element={<WorkbenchPage session={session} />} />
              <Route path="/workbench/:sessionId" element={<WorkbenchPage session={session} />} />
            </Route>
          </Route>

          <Route element={<ErrorBoundary label="Academic"><Outlet /></ErrorBoundary>}>
            <Route path="/class/verify" element={<ClassVerifyEmail />} />
            {/* Signup-confirmation door (api/lounge-signup emails point here).
                Inert until pressed — see ClassConfirmSignup for why. */}
            <Route path="/class/confirm" element={<ClassConfirmSignup />} />
            {/* LIVE ALIAS, FOREVER — not a redirect. /class/:slug is printed
                on projector QR codes, embedded as PNG QRs in slide decks, and
                is the emailRedirectTo of every sent signup confirmation. An
                alias (same component, both paths) means token consumption
                never races a client-side redirect. The canonical path is
                /academic/:courseCode/lounge; ClassRoom accepts either param.
                No auth guard: logged-out visitors get ClassRoom's own
                class-branded join card, so class context is never lost. */}
            <Route path="/class/:slug" element={<ClassRoom session={session} />} />
            <Route path="/academic/:courseCode/lounge" element={<ClassRoom session={session} />} />
            <Route path="/academic/:courseCode/lounge/wall/:checkinId" element={
              <AuthRoute session={session}>
                <WeeklyWall session={session} />
              </AuthRoute>
            } />
            <Route path="/academic/:courseCode/lounge/quiz/:quizId" element={
              <AuthRoute session={session}>
                <WeeklyQuiz session={session} />
              </AuthRoute>
            } />
            {/* Timed class tests (20260928_class_tests.sql). The server gates
                everything: membership, open status, access code, the clock. */}
            <Route path="/academic/:courseCode/lounge/test/:testId" element={
              <AuthRoute session={session}>
                <ClassTest session={session} />
              </AuthRoute>
            } />
            {/* A student's own test, walked back through once results are released
                (20261026_class_test_review.sql gates it server-side). */}
            <Route path="/academic/:courseCode/lounge/test/:testId/review" element={
              <AuthRoute session={session}>
                <TestReview session={session} />
              </AuthRoute>
            } />
            {/* The archives. Both lounge cards show one current item; these
                are where a student finds the weeks they missed, which the
                syllabus's grace week and 75% late tier promise them. */}
            <Route path="/academic/:courseCode/lounge/questions" element={
              <AuthRoute session={session}>
                <WeeklyArchive session={session} mode="wall" />
              </AuthRoute>
            } />
            <Route path="/academic/:courseCode/lounge/quizzes" element={
              <AuthRoute session={session}>
                <WeeklyArchive session={session} mode="quiz" />
              </AuthRoute>
            } />
            {/* Discussion boards: student threads, staff-only answers (RLS
                on board_replies is the enforcement; the page is just honest
                about it). Same auth posture as the wall. */}
            <Route path="/academic/:courseCode/lounge/boards" element={
              <AuthRoute session={session}>
                <ClassBoards session={session} />
              </AuthRoute>
            } />
            <Route path="/academic/:courseCode/lounge/boards/:threadId" element={
              <AuthRoute session={session}>
                <ClassBoards session={session} />
              </AuthRoute>
            } />
            {/* Slides index is student-facing (2026-09-02): any signed-in
                user; the lectures list itself is RLS-gated to class members,
                and the decks are public static files regardless. */}
            <Route path="/academic/:courseCode/lounge/slides" element={
              <AuthRoute session={session}>
                <ClassSlides session={session} />
              </AuthRoute>
            } />
            <Route element={<ClassAdminRoute session={session} />}>
              <Route path="/academic/:courseCode/lounge/console" element={<ClassConsole session={session} superAdmin={superAdmin} />} />
              {/* /remote lives on as a redirect — the Run tab is the remote now. */}
              <Route path="/academic/:courseCode/lounge/remote" element={<RemoteToConsole />} />
              <Route path="/academic/:courseCode/lounge/screen" element={<ClassScreen />} />
              {/* Study-5 prototype: proposes a run of show from a deck and
                  saves nothing. Parallel to the console on purpose. */}
              <Route path="/academic/:courseCode/lounge/propose" element={<RunOfShowProposal />} />
            </Route>
            {/* Legacy lounge sub-paths: staff bookmarks and in-session links,
                not auth landings — safe to redirect (unlike /class/:slug). */}
            <Route path="/class/:slug/wall/:checkinId" element={<LegacyLoungeRedirect sub="/wall" />} />
            <Route path="/class/:slug/quiz/:checkinId" element={<LegacyLoungeRedirect sub="/quiz" />} />
            <Route path="/class/:slug/boards" element={<LegacyLoungeRedirect sub="/boards" />} />
            <Route path="/class/:slug/console" element={<LegacyLoungeRedirect sub="/console" />} />
            <Route path="/class/:slug/remote" element={<LegacyLoungeRedirect sub="/remote" />} />
            <Route path="/class/:slug/screen" element={<LegacyLoungeRedirect sub="/screen" />} />
            <Route path="/class/:slug/slides" element={<LegacyLoungeRedirect sub="/slides" />} />
            <Route element={<LectureLoungeAdminRoute session={session} superAdmin={superAdmin} />}>
              <Route path="/academic/admin" element={<LectureLoungeAdminPage session={session} />} />
            </Route>
            {/* Superseded admin URLs — staff bookmarks only. The oldest one
                (/lecture-lounge/admin) predates the academic partition; keep
                all of these redirecting for at least two terms. */}
            <Route path="/academic/lecture-lounge/admin" element={<Navigate to="/academic/admin" replace />} />
            <Route path="/lecture-lounge/admin" element={<Navigate to="/academic/admin" replace />} />
            <Route path="/academic" element={<AcademicHome session={session} superAdmin={superAdmin} />} />
            {/* The course home: one URL per course for students and staff
                alike. Unguarded — it must render for a logged-out student
                holding nothing but a QR scan. Static siblings (admin,
                fieldguide, lecture-lounge) outrank the param by router
                ranking, so they never collide with a course code. */}
            <Route path="/academic/:courseCode" element={<CourseHome superAdmin={superAdmin} />} />
            {/* Field Guide — auth against the radlab-academic project lives
                inside FieldGuideStaffRoute (course login + staff enrollment
                check), not the main-site session. Canonical routes carry the
                course code; the guard enforces that the caller can address
                that course. Legacy /academic/fieldguide/* mounts are
                RESOLVING SHIMS under the same guards: the guard consumes any
                auth token in the URL first, then the shim picks the course
                (hint → single → chooser) — several legacy URLs are baked
                into sent emails, so the shims never sunset. */}
            <Route element={<FieldGuideStaffRoute />}>
              <Route path="/academic/:courseCode/ingest" element={<IngestPortal />} />
              <Route path="/academic/:courseCode/review" element={<ReviewQueue />} />
              {/* Student contributions. Deliberately its own route and chunk:
                  /review is the staff authoring path, this is the student one,
                  and TAs who live here should never need the ingest portal. */}
              <Route path="/academic/:courseCode/submissions" element={<SubmissionsQueue />} />
              {/* The audit trail auto-apply corrections are traded against. */}
              <Route path="/academic/:courseCode/corrections" element={<CorrectionsFeed />} />
              {/* WP5: roster import, invites, unmatched-attempt queue. The
                  course is always in the URL — this page bulk-imports a few
                  hundred students and bulk-emails them, and RosterAdmin
                  refuses to resolve a course it wasn't explicitly given. */}
              <Route path="/academic/:courseCode/roster" element={<RosterAdmin />} />
              {/* Per-student contribution pipeline + Lounge participation. */}
              <Route path="/academic/:courseCode/tracking" element={<TrackingPage />} />
              {/* Every deadline extension the course grants: the record staff
                  consult when marking (20261009_deadline_extensions.sql). */}
              <Route path="/academic/:courseCode/extensions" element={<ExtensionsPage />} />
              {/* The pre-publish read, as a queue: risk-ordered pages, stamp
                  state, and a continue button. Stamping happens on the pages. */}
              <Route path="/academic/:courseCode/read" element={<ReadingQueue />} />
              {/* Student error/contradiction reports are a TAB on the Student
                  queue now, not a page of their own (2026-09-09): same
                  audience, same gesture, and TAs were checking two inboxes.
                  The URL stays alive because it is in the TA guide and in
                  staff bookmarks. */}
              <Route path="/academic/:courseCode/reports" element={<ReportsRedirect />} />
              {/* Legacy staff URLs. RosterAdmin keeps its own chooser (it
                  predates the course-scoped scheme and already resolves the
                  bare path safely); the rest go through the shim. */}
              <Route path="/academic/fieldguide/roster" element={<RosterAdmin />} />
              <Route path="/academic/fieldguide/roster/:courseCode" element={<RosterAdmin />} />
              <Route path="/academic/fieldguide/ingest" element={<LegacyFieldGuideRedirect target={(c) => `/academic/${c}/ingest`} />} />
              <Route path="/academic/fieldguide/review" element={<LegacyFieldGuideRedirect target={(c) => `/academic/${c}/review`} />} />
              <Route path="/academic/fieldguide/submissions" element={<LegacyFieldGuideRedirect target={(c) => `/academic/${c}/submissions`} />} />
              <Route path="/academic/fieldguide/corrections" element={<LegacyFieldGuideRedirect target={(c) => `/academic/${c}/corrections`} />} />
              <Route path="/academic/fieldguide/read" element={<LegacyFieldGuideRedirect target={(c) => `/academic/${c}/read`} />} />
              <Route path="/academic/fieldguide/reports" element={<LegacyFieldGuideRedirect target={(c) => `/academic/${c}/reports`} />} />
            </Route>
            {/* WP5: the QR / self-serve sign-in door. Deliberately outside
                both guards — its entire audience is people with no session
                yet, and it holds no data of its own. The legacy path is
                IMMORTAL: it is printed on lecture-slide QR codes and in every
                invite email body, so it stays a live mount, never a shim. */}
            <Route path="/academic/:courseCode/join" element={<FieldGuideJoin />} />
            {/* The sign-in confirmation door. Unguarded for the same reason as
                /join: its whole audience is people with no session. It is inert
                until clicked — see SignInConfirm for why that matters. */}
            <Route path="/academic/:courseCode/signin" element={<SignInConfirm />} />
            <Route path="/academic/fieldguide/join" element={<FieldGuideJoin />} />
            {/* The wiki itself — same login, member-level gate. */}
            <Route element={<FieldGuideMemberRoute />}>
              <Route path="/academic/:courseCode/wiki" element={<WikiIndex />} />
              <Route path="/academic/:courseCode/wiki/:slug" element={<WikiPage />} />
              {/* Which chapters belong to which lecture. A separate route
                  rather than a weekIndex flip: a catalogue-anchored index is
                  how you browse by topic, and this is the week-planning view
                  of the same page_lectures mapping. */}
              <Route path="/academic/:courseCode/chapters" element={<ChapterMap />} />
              {/* The student how-to for gap contributions — member-gated like
                  the board it explains, with the avatar menu and a way home. */}
              <Route path="/academic/:courseCode/how-to" element={<ContributionHowTo />} />
              {/* The student's own claims, every status, with their text —
                  the record the gap board's open-gaps-only strip cannot be. */}
              <Route path="/academic/:courseCode/contributions" element={<MyContributions />} />
              {/* The gap browser: students plan their research assignment here.
                  Member-level on purpose — the board is part of reading the
                  guide, not part of submitting to it. */}
              <Route path="/academic/:courseCode/gaps" element={<GapBrowser />} />
              {/* The class changelog: what the guide has learned since term
                  start, with the examinable/reference distinction per entry. */}
              <Route path="/academic/:courseCode/whats-new" element={<WhatsNew />} />
              {/* Legacy member URLs — /wiki is the redirectTo inside every
                  magic link ever emailed; /gaps and /whats-new are in sent
                  claim-decision emails. Immortal shims. */}
              <Route path="/academic/fieldguide" element={<LegacyFieldGuideRedirect target={(c) => `/academic/${c}`} />} />
              <Route path="/academic/fieldguide/wiki" element={<LegacyFieldGuideRedirect target={(c) => `/academic/${c}/wiki`} />} />
              <Route path="/academic/fieldguide/wiki/:slug" element={<LegacyFieldGuideRedirect target={(c, p) => `/academic/${c}/wiki/${p.slug}`} />} />
              <Route path="/academic/fieldguide/gaps" element={<LegacyFieldGuideRedirect target={(c) => `/academic/${c}/gaps`} />} />
              <Route path="/academic/fieldguide/whats-new" element={<LegacyFieldGuideRedirect target={(c) => `/academic/${c}/whats-new`} />} />
            </Route>
          </Route>

          {/* Unsubscribe — no auth or layout */}
          <Route path="/unsubscribe/:token" element={<Unsubscribe />} />

          {/* Formal study withdrawal (from lapsed session emails) — no auth or layout */}
          <Route path="/withdraw/:token" element={<Withdraw />} />

          {/* Accountability Buddy daily check-in (emailed link) — no auth or layout, not linked anywhere */}
          <Route path="/buddy/:token" element={<BuddyCheckin />} />

          {/* Task preview share link (issued from /admin/tasks) — no auth or layout; nothing is saved. §25a */}
          <Route path="/preview/:token" element={<TaskPreview />} />

          {/* A display published for anyone (displays.public), e.g. a study's support list linked from its emails — no auth or layout. §24a */}
          <Route path="/resources/:slug" element={<PublicDisplay />} />

          {/* Admin section — role-gated */}
          <Route element={<AdminRoute session={session} role={role} superAdmin={superAdmin} />}>
            {/* Full-screen session runner — no admin chrome */}
            <Route path="/admin/studies/:id/session/:enrollmentId/:studySessionId" element={<StudySessionRunner />} />
            {/* The lab's own no-save task preview — what a share link's recipient sees */}
            <Route path="/admin/tasks/preview/:slug" element={<TaskPreview />} />
            {/* No-save preview of a practice task step (Sandy Study 4's breathing / reading arms) */}
            <Route path="/admin/practice-preview" element={<PracticeTaskPreview />} />
            {/* No-save preview of the Breath Attention study's training captions, practice prompts and clips */}
            <Route path="/admin/breath-attention-preview" element={<BreathAttentionPreview />} />

            <Route element={<AdminLayout session={session} superAdmin={superAdmin} />}>
              <Route path="/admin"                  element={<AdminDashboard />} />
              <Route path="/admin/sessions"         element={<SessionLibrary />} />
              <Route path="/admin/sessions/new"     element={<SessionBuilder />} />
              <Route path="/admin/sessions/:id"     element={<SessionBuilder />} />
              <Route path="/admin/studies"               element={<StudyLibrary />} />
              <Route path="/admin/studies/new"           element={<StudyFormPage />} />
              <Route path="/admin/studies/:id/edit"      element={<StudyFormPage />} />
              <Route path="/admin/studies/:id/design"    element={<ExperimentBuilder />} />
              <Route path="/admin/studies/:id/balance"   element={<StudyBalancePage />} />
              <Route path="/admin/studies/:id/liliana-credit" element={<LilianaCreditPage />} />
              <Route path="/admin/studies/:id/reports"   element={<StudyReportsPage />} />
              <Route path="/admin/studies/:id"           element={<StudyDetail />} />
              <Route path="/admin/questionnaires"        element={<QuestionnairesPage />} />
              <Route path="/admin/questionnaires/new"    element={<QuestionnaireUpload />} />
              <Route path="/admin/questionnaires/advanced/:key" element={<AdvancedInstrumentPreview />} />
              <Route path="/admin/questionnaires/:slug"  element={<QuestionnairePreview />} />
              <Route path="/admin/export"                element={<DataExportPage />} />
              <Route path="/admin/videos"               element={<VideoLibrary />} />
              <Route path="/admin/videos/new"           element={<VideoUpload />} />
              <Route path="/admin/audio"                element={<AudioAdmin />} />
              <Route path="/admin/audio/new"            element={<AudioUpload />} />
              <Route path="/admin/tasks"                element={<TaskLibrary />} />
              <Route path="/admin/training"             element={<TrainingLibrary />} />
              <Route path="/admin/guides"               element={<GuidesIndex />} />
              <Route path="/admin/guides/:slug"         element={<GuidePage />} />
              <Route path="/admin/training/new"         element={<TrainingUpload />} />
              <Route path="/admin/compensation"         element={<CompensationPage />} />
              <Route path="/admin/games"               element={<AdminGamesPage />} />
              <Route path="/admin/vas"                 element={<VasLibraryPage />} />
              <Route path="/admin/vas/new"             element={<VasUploadPage />} />
              <Route path="/admin/vas/packages/new"    element={<VasPackageBuilder />} />
              <Route path="/admin/vas/:slug"           element={<VasPreviewPage />} />
              <Route path="/admin/sliders/new"         element={<SliderCreatePage />} />
              <Route path="/admin/displays"            element={<DisplaysPage />} />
              <Route path="/admin/displays/new"        element={<DisplayEditorPage />} />
              <Route path="/admin/displays/:id"        element={<DisplayEditorPage />} />
              <Route path="/admin/screeners"           element={<ScreenerLibraryPage />} />
              <Route path="/admin/instruments"         element={<InstrumentStylesPage />} />
              {/* :slug/new and :slug/edit/:id before :slug so they win the match */}
              <Route path="/admin/instruments/:slug/new" element={<InstrumentCreatePage />} />
              <Route path="/admin/instruments/:slug/edit/:id" element={<InstrumentCreatePage />} />
              <Route path="/admin/instruments/:slug"   element={<AdoptedInstrumentPage />} />
              {/* Super-admin only — RPCs enforce server-side, page shows 'forbidden' otherwise */}
              <Route path="/admin/users"               element={<UserAdminPage />} />
              <Route path="/admin/diagnostics"         element={<Diagnostics />} />
              <Route path="/admin/avatar-backfill"     element={<AvatarPngBackfill />} />
            </Route>
          </Route>

          {/* Lab section — public */}
          <Route element={<LabLayout />}>
            <Route path="/lab" element={<Navigate to="/lab/about" replace />} />
            <Route path="/lab/about"        element={<AboutPage />} />
            <Route path="/lab/people"       element={<PeoplePage />} />
            <Route path="/lab/research"     element={<ResearchPage />} />
            <Route path="/lab/publications" element={<PublicationsPage />} />
            <Route path="/lab/media"        element={<MediaPage />} />
            <Route path="/lab/contact"      element={<ContactPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </Suspense>
        </PageErrorBoundary>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
