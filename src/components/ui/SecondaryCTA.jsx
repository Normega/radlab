import Button from './Button'

/**
 * Button/SecondaryCTA — Onboarding Redesign v1 primitive (Figma node 132:479).
 * Outline pill: 1px text-secondary border, text-secondary label, 24px radius.
 * Now a name for <Button variant="secondary">; new code can use Button directly.
 */
export default function SecondaryCTA(props) {
  return <Button variant="secondary" {...props} />
}
