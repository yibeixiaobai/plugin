import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CAPABILITY_KEYS,
  CAPABILITY_PRESETS,
  SlidingWindowRateLimiter,
  createDefaultAccountPolicy,
  createDefaultPolicyDocument,
  evaluatePermission,
} from '../lib/permissions.js'

test('draft preset is default and allows read/search/draft but blocks send', () => {
  const doc = createDefaultPolicyDocument()
  const read = evaluatePermission(doc, { accountId: 'a1', capability: 'read', actor: 'mcp' })
  assert.equal(read.allowed, true)
  const draft = evaluatePermission(doc, { accountId: 'a1', capability: 'draft', actor: 'mcp' })
  assert.equal(draft.allowed, true)
  const send = evaluatePermission(doc, { accountId: 'a1', capability: 'send', actor: 'mcp', args: { to: ['bob@example.com'] } })
  assert.equal(send.allowed, false)
  assert.equal(send.code, 'PERMISSION_DENIED')
})

test('global emergencyReadOnly overrides full account preset', () => {
  const doc = createDefaultPolicyDocument()
  doc.global.emergencyReadOnly = true
  doc.accounts.a1 = createDefaultAccountPolicy('full')
  const read = evaluatePermission(doc, { accountId: 'a1', capability: 'read', actor: 'mcp' })
  assert.equal(read.allowed, true)
  const send = evaluatePermission(doc, { accountId: 'a1', capability: 'send', actor: 'mcp', args: { to: ['bob@example.com'], confirm: true } })
  assert.equal(send.allowed, false)
  assert.equal(send.ruleHit, 'global.emergencyReadOnly')
})

test('global blockedDomains and maxRecipientsPerMessage enforced', () => {
  const doc = createDefaultPolicyDocument()
  doc.global.blockedDomains = ['evil.com']
  doc.global.maxRecipientsPerMessage = 2
  doc.accounts.a1 = createDefaultAccountPolicy('standard')
  doc.accounts.a1.requireConfirm.send = false

  const blocked = evaluatePermission(doc, { accountId: 'a1', capability: 'send', actor: 'mcp', args: { to: ['x@evil.com'] } })
  assert.equal(blocked.allowed, false)
  assert.equal(blocked.ruleHit, 'global.blockedDomains')

  const tooMany = evaluatePermission(doc, { accountId: 'a1', capability: 'send', actor: 'mcp', args: { to: ['a@ok.com', 'b@ok.com', 'c@ok.com'] } })
  assert.equal(tooMany.allowed, false)
  assert.equal(tooMany.ruleHit, 'global.maxRecipientsPerMessage')
})

test('folder allow/deny scope and recipient confirmation preview work', () => {
  const doc = createDefaultPolicyDocument()
  doc.accounts.a1 = createDefaultAccountPolicy('standard')
  doc.accounts.a1.deniedFolders = ['HR', 'Salary*']
  doc.accounts.a1.allowedRecipientDomains = ['company.com']

  const denied = evaluatePermission(doc, { accountId: 'a1', capability: 'read', actor: 'mcp', args: { folder: 'Salary-2026' } })
  assert.equal(denied.allowed, false)
  assert.equal(denied.ruleHit, 'account.deniedFolders')

  const needConfirm = evaluatePermission(doc, {
    accountId: 'a1',
    capability: 'send',
    actor: 'mcp',
    args: { to: ['alice@company.com'], subject: 'Hi' },
  })
  assert.equal(needConfirm.allowed, false)
  assert.equal(needConfirm.requiresConfirm, true)
  assert.equal(needConfirm.code, 'CONFIRM_REQUIRED')
  assert.equal(needConfirm.preview.subject, 'Hi')

  const confirmed = evaluatePermission(doc, {
    accountId: 'a1',
    capability: 'send',
    actor: 'mcp',
    args: { to: ['alice@company.com'], subject: 'Hi', confirm: true },
  })
  assert.equal(confirmed.allowed, true)
})

test('blocked executable attachment extension rejected', () => {
  const doc = createDefaultPolicyDocument()
  const res = evaluatePermission(doc, {
    accountId: 'a1',
    capability: 'downloadAttachments',
    actor: 'mcp',
    args: { filename: 'invoice.exe' },
  })
  assert.equal(res.allowed, false)
  assert.equal(res.code, 'ATTACHMENT_BLOCKED')
})

test('all 4 presets define every capability key', () => {
  for (const [name, preset] of Object.entries(CAPABILITY_PRESETS)) {
    for (const key of CAPABILITY_KEYS) {
      assert.equal(typeof preset[key], 'boolean', `Preset ${name} missing boolean key ${key}`)
    }
  }
})

test('sliding window rate limiter enforces cap and resets after window', () => {
  const limiter = new SlidingWindowRateLimiter()
  assert.equal(limiter.checkAndRecord('k', 2, 1000, 100).allowed, true)
  assert.equal(limiter.checkAndRecord('k', 2, 1000, 200).allowed, true)
  assert.equal(limiter.checkAndRecord('k', 2, 1000, 300).allowed, false)
  assert.equal(limiter.checkAndRecord('k', 2, 1000, 1200).allowed, true)
})
