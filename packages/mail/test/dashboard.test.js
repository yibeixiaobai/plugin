import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { startDashboardServer } from '../lib/dashboard.js'
import { MailService } from '../lib/mail-service.js'
import { getMailPaths } from '../lib/config.js'

test('dashboard server enforces token auth and supports account + permission CRUD', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'winkoo-mail-dash-'))
  const service = new MailService({ paths: getMailPaths(dir) })
  const dash = await startDashboardServer({ service, idleMs: 0 })
  const base = `http://127.0.0.1:${dash.port}`

  try {
    // Unauthenticated API request rejected
    const unauth = await fetch(`${base}/api/meta`)
    assert.equal(unauth.status, 401)

    const headers = { 'X-Mail-Token': dash.token, 'Content-Type': 'application/json' }

    // Create account via API
    const createRes = await fetch(`${base}/api/accounts`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email: 'demo@qq.com',
        displayName: 'Demo',
        permissionPreset: 'draft',
        secret: 'app-code-123',
      }),
    })
    assert.equal(createRes.status, 201)
    const { account } = await createRes.json()
    assert.equal(account.presetId, 'qq')

    // Switch preset via API
    const permRes = await fetch(`${base}/api/permissions/accounts/${account.id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ presetOnly: true, preset: 'readonly' }),
    })
    assert.equal(permRes.status, 200)
    const { policy } = await permRes.json()
    assert.equal(policy.preset, 'readonly')
    assert.equal(policy.capabilities.draft, false)

    // Toggle global emergency lock
    const globalRes = await fetch(`${base}/api/permissions/global`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ emergencyReadOnly: true }),
    })
    assert.equal(globalRes.status, 200)
    const updatedGlobal = await globalRes.json()
    assert.equal(updatedGlobal.global.emergencyReadOnly, true)
  } finally {
    await dash.close()
    service.index.close()
    await rm(dir, { recursive: true, force: true })
  }
})
