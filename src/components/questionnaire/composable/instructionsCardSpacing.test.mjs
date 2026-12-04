// Run: node --test src/components/questionnaire/composable/instructionsCardSpacing.test.mjs
//
// The instructions card (ComposableQuestionnaireRenderer's "Begin" page, and the whole of an
// introduction-only form such as sf2b-retest-intro): RichText puts the paragraphs straight into the
// card, and the base reset leaves them at margin 0, so they ran together and the Begin button sat
// on the last line (2026-12-03). The fix is spacing only, in composableSurvey.css; these checks pin
// the rules, that they set nothing but margins, and that the card's markup still matches them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const css = readFileSync(join(here, 'composableSurvey.css'), 'utf8')
const jsx = readFileSync(join(here, 'ComposableQuestionnaireRenderer.jsx'), 'utf8')

// the declarations of a rule, by its exact selector
function rule(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = css.match(new RegExp(`(?:^|\\n)${esc}\\s*\\{([^}]*)\\}`))
  if (!m) return null
  return Object.fromEntries(m[1].split(';').map(d => d.trim()).filter(Boolean).map(d => d.split(':').map(x => x.trim())))
}

test('paragraphs on the instructions card are a paragraph apart', () => {
  assert.deepStrictEqual(rule('.cs-instructions__card > :is(p, ul, ol, blockquote) + :is(p, ul, ol, blockquote)'), { 'margin-top': '16px' })
})

test('the Begin button has clear space above it', () => {
  assert.deepStrictEqual(rule('.cs-instructions__card > .cs-primary-button'), { 'margin-top': '24px' })
})

test('the card still renders the paragraphs and the button as its direct children, as the rules expect', () => {
  const card = jsx.match(/<div className="cs-instructions__card">([\s\S]*?)\n {10}<\/div>/)
  assert.ok(card, 'the instructions card')
  assert.match(card[1], /^\s*<h1>\{questionnaire\.name\}<\/h1>\s*<RichText text=\{questionnaire\.instructions\} \/>\s*<button\s/)
  assert.doesNotMatch(card[1], /<RichText[^>]*className=/, 'no wrapper div: the paragraphs are the card\'s children')
  assert.match(card[1], /className="cs-primary-button"/)
})
