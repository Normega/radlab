// The trial screen shows no text cursor (Norm, 2026-12-03: a blinking caret near the circle in Part A test trials,
// Chrome, full screen). Run: node --test src/games/BcatThreshold/pageInput.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { clearStrayCaret } from './pageInput.js'

function fakeDoc({ active = 'button', throwOnSelection = false } = {}) {
  const log = []
  const body = { tag: 'body', blur: () => log.push('body.blur') }
  const html = { tag: 'html', blur: () => log.push('html.blur') }
  const el = { tag: active, blur: () => log.push(`${active}.blur`) }
  return {
    log, body, documentElement: html,
    activeElement: active === 'body' ? body : active === 'html' ? html : active === null ? null : el,
    getSelection: () => {
      if (throwOnSelection) throw new Error('no selection')
      return { removeAllRanges: () => log.push('removeAllRanges') }
    },
  }
}

test('clearStrayCaret: clears the selection and lets go of a focused element', () => {
  const d = fakeDoc({ active: 'button' })
  clearStrayCaret(d)
  assert.deepStrictEqual(d.log, ['removeAllRanges', 'button.blur'])
})

test('clearStrayCaret: never blurs the body or the document (the window keeps the focus), never throws', () => {
  for (const active of ['body', 'html', null]) {
    const d = fakeDoc({ active })
    clearStrayCaret(d)
    assert.deepStrictEqual(d.log, ['removeAllRanges'], String(active))
  }
  const d = fakeDoc({ throwOnSelection: true })
  assert.doesNotThrow(() => clearStrayCaret(d))
  assert.deepStrictEqual(d.log, ['button.blur'])
  assert.doesNotThrow(() => clearStrayCaret(null))
  assert.doesNotThrow(() => clearStrayCaret({ activeElement: { blur: () => { throw new Error('x') } }, body: {}, documentElement: {} }))
})

test('the trial stage hides a caret and allows no selection; the rating still takes the pointer', () => {
  const css = readFileSync(new URL('./bcatThreshold.css', import.meta.url), 'utf8')
  const stage = css.match(/\n\.bt-stage \{([^}]*)\}/)[1]
  assert.match(stage, /caret-color: transparent;/)
  assert.match(stage, /\buser-select: none;/)
  // the line and the points are pointer targets: nothing in the stylesheet turns their pointer events off
  for (const sel of ['.bt-rating-line', '.bt-rating-point', '.bt-rating']) {
    const rule = css.match(new RegExp(`\\n${sel.replace('.', '\\.')} \\{([^}]*)\\}`))[1]
    assert.doesNotMatch(rule, /pointer-events:\s*none/, sel)
  }
  const jsx = readFileSync(new URL('./BcatThreshold.jsx', import.meta.url), 'utf8')
  assert.match(jsx, /const toTrialScreen = async \(\) => \{ show\(\{ kind: 'trial' \}\); await nextPaint\(\); if \(!cancelled\) clearStrayCaret\(\) \}/)
})
