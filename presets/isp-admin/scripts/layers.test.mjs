import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { test } from 'vitest'

const srcDir = fileURLToPath(new URL('../src/', import.meta.url))
// Bottom to top; imports point upward only: ui → components → modules → pages.
const layers = ['ui', 'components', 'modules', 'pages']
const top = layers.length - 1

function layerOf(relative) {
  const parts = relative.split(path.sep)
  const layer = layers.indexOf(parts[0])
  if (layer === -1) return null
  const section = parts[1]?.replace(/\.(ts|tsx)$/, '') ?? null
  return { layer, section }
}

function allowed(from, to) {
  if (to.layer > from.layer) return true
  if (to.layer < from.layer) return false
  // Same layer: one section only; pages is terminal and imports nothing.
  return from.layer !== top && from.section === to.section
}

function specifiers(contents) {
  const patterns = [
    /\bfrom\s*['"](\.[^'"]+)['"]/g,
    /\bimport\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g,
    /^\s*import\s+['"](\.[^'"]+)['"]/gm
  ]
  const found = new Set()
  for (const pattern of patterns)
    for (const match of contents.matchAll(pattern)) found.add(match[1])
  return [...found]
}

test('layer rules allow upward imports, same-section imports and nothing from pages', () => {
  const ui = { layer: 0, section: 'Button' }
  const card = { layer: 1, section: 'Card' }
  const items = { layer: 2, section: 'Items' }
  const orders = { layer: 2, section: 'Orders' }
  const home = { layer: 3, section: 'HomePage' }
  assert.equal(allowed(ui, card), true)
  assert.equal(allowed(ui, items), true)
  assert.equal(allowed(ui, home), true)
  assert.equal(allowed(card, items), true)
  assert.equal(allowed(items, home), true)
  assert.equal(allowed(items, { ...items }), true)
  assert.equal(allowed(card, { ...card }), true)
  assert.equal(allowed(items, orders), false)
  assert.equal(allowed(card, { layer: 1, section: 'Modal' }), false)
  assert.equal(allowed(items, card), false)
  assert.equal(allowed(card, ui), false)
  assert.equal(allowed(home, ui), false)
  assert.equal(allowed(home, { ...home }), false)
})

test('src keeps the ui < components < modules < pages boundaries', async () => {
  const files = (await readdir(srcDir, { recursive: true })).filter(
    (file) => /\.(ts|tsx)$/.test(file) && !file.endsWith('.d.ts')
  )
  const violations = []
  for (const file of files) {
    const from = layerOf(file)
    if (!from) continue
    const contents = await readFile(path.join(srcDir, file), 'utf8')
    for (const specifier of specifiers(contents)) {
      const target = path.normalize(path.join(path.dirname(file), specifier))
      const to = layerOf(target)
      if (to && !allowed(from, to)) violations.push(`${file} -> ${specifier}`)
    }
  }
  assert.deepEqual(
    violations,
    [],
    'UI layers import upward only (ui → components → modules → pages); pages imports nothing; same-layer imports stay inside one section'
  )
})
