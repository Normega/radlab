// One source for the design tokens: src/index.css (2026-12-23).
// Run: node src/lib/designTokens.test.mjs
//
// /brand prints the values and the design check knows them by heart, so both can
// fall behind the stylesheet without anyone seeing. This fails when they do.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const css = read('src/index.css')
const brand = read('src/pages/BrandAssets.jsx')
const audit = read('scripts/design-audit.mjs')

const root = css.slice(css.indexOf(':root {'), css.indexOf('\n}', css.indexOf(':root {')))
const tokens = new Map([...root.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const same = (a, b) => a.replace(/\s/g, '').toUpperCase() === b.replace(/\s/g, '').toUpperCase()

test('every value /brand prints is the value in index.css', () => {
  const shown = [...brand.matchAll(/(?:hex|css|value): '(#[0-9A-Fa-f]{6}|rgba\([^']+\))',\s*token: '(--[\w-]+)'/g)].map((m) => [m[2], m[1]])
  const borders = [...brand.matchAll(/token: '(--[\w-]+)',\s*value: '([^']+)'/g)].map((m) => [m[1], m[2]])
  assert.ok(shown.length > 20 && borders.length > 3, 'the page lists its tokens')
  for (const [token, value] of [...shown, ...borders]) {
    assert.ok(tokens.has(token), `${token} is on /brand but not in index.css`)
    assert.ok(same(tokens.get(token), value), `${token}: index.css ${tokens.get(token)}, /brand ${value}`)
  }
})

test('the design check knows every colour token', () => {
  const known = audit.slice(audit.indexOf('TOKEN_HEXES'), audit.indexOf('])', audit.indexOf('TOKEN_HEXES'))).toUpperCase()
  for (const [token, value] of tokens) {
    if (/^#[0-9a-f]{6}$/i.test(value)) assert.ok(known.includes(value.toUpperCase()), `${token} ${value} is missing from TOKEN_HEXES`)
  }
})

test('text can be read on its ground', () => {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((t, c, i) => t + c * [0.2126, 0.7152, 0.0722][i], 0)
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
  for (const t of ['--tx', '--tx2', '--tx3', '--pkd', '--err-tx']) {
    for (const ground of ['--bg', '--bgc']) {
      assert.ok(ratio(tokens.get(t), tokens.get(ground)) >= 4.5, `${t} on ${ground}`)
    }
  }
  for (const s of ['--ok', '--warn', '--info', '--err']) {
    for (const ground of [`${s}-bg`, '--bg', '--bgc']) {
      assert.ok(ratio(tokens.get(`${s}-tx`), tokens.get(ground)) >= 4.5, `${s}-tx on ${ground}`)
    }
  }
})
