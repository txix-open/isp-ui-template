import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { createServer, normalizePath } from 'vite'

import { normalizeBasePath } from './config.mjs'

test('base path supports root and normalizes a subdirectory', () => {
  assert.equal(normalizeBasePath('/'), '/')
  assert.equal(normalizeBasePath('/admin'), '/admin/')
  assert.equal(normalizeBasePath('/team/admin/'), '/team/admin/')
  for (const path of ['admin', '//admin', '/a/../b', '/a?b', '/a b']) {
    assert.throws(() => normalizeBasePath(path))
  }
})

test('Vite resolves TypeScript aliases without baseUrl or an extra plugin', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const cacheDir = await mkdtemp(path.join(os.tmpdir(), 'isp-vite-alias-'))
  let server
  try {
    server = await createServer({
      root,
      cacheDir,
      logLevel: 'silent',
      server: { middlewareMode: true, hmr: false, watch: null, ws: false }
    })
    const resolved = await server.environments.client.pluginContainer.resolveId(
      '@constants/headers',
      path.join(root, 'src/index.tsx')
    )
    assert.equal(
      resolved?.id,
      normalizePath(path.join(root, 'src/constants/headers.ts'))
    )
  } finally {
    await server?.close()
    await rm(cacheDir, { recursive: true, force: true })
  }
})
