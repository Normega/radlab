import Button from './Button'

/**
 * Button/PrimaryCTA — Onboarding Redesign v1 primitive (Figma node 132:472).
 * Variants: BgPink (default), BgWhite; Inactive is derived from `disabled`.
 * Now a name for <Button variant="primary">; new code can use Button directly.
 */
export default function PrimaryCTA({ variant = 'pink', ...rest }) {
  return <Button variant={variant === 'white' ? 'onPink' : 'primary'} {...rest} />
}
