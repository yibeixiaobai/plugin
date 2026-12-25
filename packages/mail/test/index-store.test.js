import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { MetadataIndexStore } from '../lib/index-store.js'
import { getMailPaths } from '../lib/config.js'

test('MetadataIndexStore upserts, queries across accounts, and clears cleanly', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'winkoo-mail-idx-'))
  const store = new MetadataIndexStore({ paths: getMailPaths(dir) })
  try {
    await store.upsertMessages('acct-a', 'INBOX', [
      { id: '1', subject: 'Invoice #100', from: 'billing@acme.com', date: '2026-12-20T10:00:00Z', snippet: 'Please pay' },
    ])
    await store.upsertMessages('acct-b', 'INBOX', [
      { id: '2', subject: 'Team Lunch', from: 'hr@company.com', date: '2026-12-21T10:00:00Z', snippet: 'Friday noon' },
    ])

    const all = await store.query({ limit: 10 })
    assert.equal(all.length, 2)
    assert.equal(all[0].subject, 'Team Lunch')

    const filtered = await store.query({ query: 'invoice' })
    assert.equal(filtered.length, 1)
    assert.equal(filtered[0].accountId, 'acct-a')

    const stats = await store.getStats()
    assert.equal(stats.count, 2)
    assert.ok(stats.backend === 'sqlite' || stats.backend === 'json')

    await store.clear()
    assert.equal((await store.getStats()).count, 0)
  } finally {
    store.close()
    await rm(dir, { recursive: true, force: true })
  }
})
