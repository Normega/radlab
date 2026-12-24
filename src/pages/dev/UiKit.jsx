import { useState } from 'react'
import PrimaryCTA from '../../components/ui/PrimaryCTA'
import SecondaryCTA from '../../components/ui/SecondaryCTA'
import Button from '../../components/ui/Button'
import Field from '../../components/ui/Field'
import Card from '../../components/ui/Card'
import Chip from '../../components/ui/Chip'
import Modal from '../../components/ui/Modal'
import PageShell from '../../components/ui/PageShell'
import ButtonNav from '../../components/ui/ButtonNav'
import EyebrowLabel from '../../components/ui/EyebrowLabel'
import FillableBox from '../../components/ui/FillableBox'
import Checkbox from '../../components/ui/Checkbox'
import NavigationIcon from '../../components/ui/NavigationIcon'
import OnboardingNavigation from '../../components/ui/OnboardingNavigation'
import Nav from '../../components/Nav'
import CredentialsBox from '../../components/ui/CredentialsBox'
import EditableName from '../../components/ui/EditableName'
import LongRow from '../../components/ui/LongRow'
import MenuAvatar from '../../components/ui/MenuAvatar'
import GameCard from '../../components/GameCard'
import { GAMES } from '../../data/games'

/**
 * Every shared component in src/components/ui/ (and GameCard) in its
 * variants, with sample props -- the live reference /brand points to.
 * Route: /dev/ui-kit, super admin only (SuperAdminRoute in App.jsx).
 */
export default function UiKit() {
  const [checked, setChecked] = useState(false)
  const [name, setName] = useState('')

  // Reached only through SuperAdminRoute (App.jsx), so it now works on the live
  // site for its one user. It was dev-build only, which made /brand's "rendered
  // in every variant at /dev/ui-kit" untrue wherever anyone could look.
  const [ripple, setRipple] = useState('Puddles')
  const [modal, setModal] = useState(false)
  const sampleGame = GAMES[0]
  // The locked state names the game that unlocks it, so it needs a game that
  // has an unlock rule (Still Water has none: rendering it locked crashed this page).
  const lockedGame = GAMES.find((g) => g.unlock) ?? sampleGame

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh' }}>
      <Nav session={null} />
      <PageShell title="UI kit" intro="Every shared component, in every variant. This page is itself a PageShell (sm)." width="sm">
        <Section title="Button (primary · secondary · quiet · danger · busy · off)">
          <Button onClick={() => {}}>Save changes</Button>
          <Button variant="secondary" onClick={() => {}}>Cancel</Button>
          <Button variant="quiet" onClick={() => {}}>Show more</Button>
          <Button variant="danger" onClick={() => {}}>Delete</Button>
          <Button busy>Saving…</Button>
          <Button variant="secondary" disabled>Cancel</Button>
        </Section>

        <Section title="Button size sm (toolbars and table rows)">
          <Button size="sm" onClick={() => {}}>Save</Button>
          <Button size="sm" variant="secondary" onClick={() => {}}>Copy link</Button>
          <Button size="sm" variant="quiet" onClick={() => {}}>Edit</Button>
          <Button size="sm" variant="danger" onClick={() => {}}>Revoke</Button>
        </Section>

        <Section title="Field (input · select · textarea · error)">
          <div style={{ display: 'grid', gap: 16, width: '100%', maxWidth: 480 }}>
            <Field label="Study name" hint="Participants see this in their emails." defaultValue="Breath study" />
            <Field as="select" label="Status"><option>Active</option><option>Closed</option></Field>
            <Field as="textarea" label="Notes" rows={3} />
            <Field label="Email" defaultValue="puddles@" error="Enter a full email address." />
          </div>
        </Section>

        <Section title="Chip (neutral · pink · success · warning · info · error)">
          <Chip>Draft</Chip><Chip tone="pink">Active</Chip><Chip tone="success">Saved</Chip><Chip tone="warning">Due today</Chip><Chip tone="info">Starts Jan 11</Chip><Chip tone="error">Failed</Chip>
        </Section>

        <Section title="Card (with a heading)">
          <Card title="Resting breath" style={{ maxWidth: 320 }}>Your average breath took 4.2 seconds.</Card>
        </Section>

        <Section title="Modal">
          <Button variant="secondary" onClick={() => setModal(true)}>Open the dialog</Button>
          <Modal
            open={modal} onClose={() => setModal(false)} title="Delete this template?"
            actions={<>
              <Button variant="secondary" onClick={() => setModal(false)}>Cancel</Button>
              <Button variant="danger" onClick={() => setModal(false)}>Delete</Button>
            </>}
          >
            Studies that already use it keep their own copy.
          </Modal>
        </Section>

        <Section title="Button/PrimaryCTA (BgPink · BgWhite · Inactive)">
          <PrimaryCTA onClick={() => {}}>Join free</PrimaryCTA>
          <span style={S.onPink}>
            <PrimaryCTA variant="white" onClick={() => {}}>Join free</PrimaryCTA>
          </span>
          <PrimaryCTA disabled>Agree &amp; continue</PrimaryCTA>
        </Section>

        <Section title="Button/SecondaryCTA · ButtonNav (default · active · inert)">
          <SecondaryCTA onClick={() => {}}>Log in</SecondaryCTA>
          <ButtonNav onClick={() => {}}>Games</ButtonNav>
          <ButtonNav active onClick={() => {}}>Dashboard</ButtonNav>
          <ButtonNav inert>Dashboard</ButtonNav>
        </Section>

        <Section title="EyebrowLabel (BgPink · BgWhite · NoBg)">
          <EyebrowLabel>RADLAB GAMES PLATFORM</EyebrowLabel>
          <EyebrowLabel variant="white">STEP 1 OF 3</EyebrowLabel>
          <EyebrowLabel variant="nobg">ALMOST THERE</EyebrowLabel>
        </Section>

        <Section title="FillableBox">
          <div style={{ maxWidth: 300 }}>
            <FillableBox
              label="Ripple name"
              placeholder="e.g. Puddles"
              description="You can change this later."
              value={name}
              onChange={e => setName(e.target.value)}
            />
          </div>
        </Section>

        <Section title="Checkbox (bare · labelled row)">
          <Checkbox checked={checked} onChange={e => setChecked(e.target.checked)} />
          <Checkbox checked={checked} onChange={e => setChecked(e.target.checked)}>
            I agree to the Terms of Use
          </Checkbox>
        </Section>

        <Section title="NavigationIcon (close · back)">
          <NavigationIcon variant="close" onClick={() => {}} />
          <NavigationIcon variant="back" onClick={() => {}} />
        </Section>

        <Section title="OnboardingNavigation (both · only-next gated · only-prev)">
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <OnboardingNavigation onPrevious={() => {}} onNext={() => {}} />
            <OnboardingNavigation onNext={() => {}} nextDisabled nextLabel="Agree &amp; continue" />
            <OnboardingNavigation onPrevious={() => {}} />
          </div>
        </Section>

        <Section title="EditableName (closed · open on Rename)">
          <EditableName name={ripple} ariaLabel="Ripple name" onSave={async (n) => { setRipple(n); return true }} />
        </Section>

        <Section title="LongRow (value left · category right)">
          <div style={{ width: '100%', maxWidth: 480, display: 'grid', gap: 8 }}>
            <LongRow left="norm@example.com" category="Email" />
            <LongRow left="Puddles" category="Ripple name" />
          </div>
        </Section>

        <Section title="MenuAvatar (no avatar yet: initial fallback)">
          <MenuAvatar avatarData={null} initial="N" />
        </Section>

        <Section title="GameCard (default · guest · locked)">
          {sampleGame && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16, width: '100%' }}>
              <GameCard game={sampleGame} />
              <GameCard game={sampleGame} isGuest />
              <GameCard game={lockedGame} locked />
            </div>
          )}
        </Section>

        <Section title="CredentialsBox (login and sign-up container)">
          <div style={{ width: '100%' }}>
            <CredentialsBox title="Welcome back" tagline="Log in to keep your streak going." exit={false}>
              <FillableBox label="Email" placeholder="you@example.com" value="" onChange={() => {}} />
            </CredentialsBox>
          </div>
        </Section>
      </PageShell>
    </div>
  )
}

function Section({ title, children }) {
  return (
    <section style={S.section}>
      <p style={S.label}>{title}</p>
      <div style={S.row}>{children}</div>
    </section>
  )
}

const S = {
  section: { background: 'var(--bgc)', border: '1px solid var(--bd)', borderRadius: 12, padding: 20, marginBottom: 16 },
  label: { fontFamily: '"Space Mono", monospace', fontSize: 12, color: 'var(--tx2)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 14px' },
  row: { display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' },
  onPink: { background: 'var(--pk)', padding: 10, borderRadius: 12, display: 'inline-flex' },
}
