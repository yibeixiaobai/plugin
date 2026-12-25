import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CAPABILITY_KEYS,
  CAPABILITY_PRESETS,
  PERMISSION_GROUPS,
  PERMISSION_STATES,
  SlidingWindowRateLimiter,
  checkSmartUnlock,
  createDefaultAccountPolicy,
  createDefaultPolicyDocument,
  evaluatePermission,
  normalizeStateValue,
} from '../lib/permissions.js'

test('draft default uses 4-state allow/ask/ungranted permissions', () => {
  const doc = createDefaultPolicyDocument()
  assert.equal(evaluatePermission(doc, { accountId: 'a1', capability: 'read', actor: 'mcp' }).allowed, true)
  assert.equal(evaluatePermission(doc, { accountId: 'a1', capability: 'draft', actor: 'mcp' }).allowed, true)

  const sendAsk = evaluatePermission(doc, { accountId: 'a1', capability: 'send', actor: 'mcp', args: { to: ['bob@example.com'], subject: 'Hi' } })
  assert.equal(sendAsk.allowed, false)
  assert.equal(sendAsk.code, 'CONFIRM_REQUIRED')
  assert.equal(sendAsk.requiresConfirm, true)

  const sendConfirmed = evaluatePermission(doc, { accountId: 'a1', capability: 'send', actor: 'mcp', args: { to: ['bob@example.com'], subject: 'Hi', confirm: true } })
  assert.equal(sendConfirmed.allowed, true)

  const trashUngranted = evaluatePermission(doc, { accountId: 'a1', capability: 'trash', actor: 'mcp' })
  assert.equal(trashUngranted.allowed, false)
  assert.equal(trashUngranted.code, 'PERMISSION_DENIED')
  assert.ok(trashUngranted.reason.includes('需要获得更多访问权限'))
})

test('explicit deny blocks even with confirm: true', () => {
  const doc = createDefaultPolicyDocument()
  doc.accounts.a1 = createDefaultAccountPolicy('draft')
  doc.accounts.a1.capabilities.send = 'deny'
  const res = evaluatePermission(doc, { accountId: 'a1', capability: 'send', actor: 'mcp', args: { to: ['a@b.com'], confirm: true } })
  assert.equal(res.allowed, false)
  assert.equal(res.code, 'PERMISSION_DENIED')
  assert.ok(res.reason.includes('已被禁止'))
})

test('global emergencyReadOnly overrides allow state', () => {
  const doc = createDefaultPolicyDocument()
  doc.global.emergencyReadOnly = true
  doc.accounts.a1 = createDefaultAccountPolicy('full')
  assert.equal(evaluatePermission(doc, { accountId: 'a1', capability: 'read', actor: 'mcp' }).allowed, true)
  assert.equal(evaluatePermission(doc, { accountId: 'a1', capability: 'send', actor: 'mcp', args: { to: ['bob@example.com'], confirm: true } }).allowed, false)
})

test('backward compatibility normalizes legacy booleans to 4-state strings', () => {
  assert.equal(normalizeStateValue(true), 'allow')
  assert.equal(normalizeStateValue(false), 'ungranted')
  assert.equal(normalizeStateValue('ask'), 'ask')
  assert.equal(normalizeStateValue('deny'), 'deny')
})

test('checkSmartUnlock unlocks IMAP directly to ask and checks OAuth scopes', () => {
  const imap = checkSmartUnlock({ capability: 'manageLabels', account: { authMode: 'password' } })
  assert.deepEqual(imap, { action: 'unlock', nextState: 'ask' })

  const gmailMissing = checkSmartUnlock({ capability: 'manageRules', account: { authMode: 'oauth2', adapter: 'gmail' }, grantedScopes: ['gmail.readonly'] })
  assert.equal(gmailMissing.action, 'reauth')
  assert.equal(gmailMissing.requiredScope, 'gmail.settings.basic')

  const gmailOk = checkSmartUnlock({ capability: 'manageRules', account: { authMode: 'oauth2', adapter: 'gmail' }, grantedScopes: ['gmail.settings.basic'] })
  assert.equal(gmailOk.action, 'unlock')
})

test('all 4 permission groups and presets cover every capability key', () => {
  assert.equal(PERMISSION_GROUPS.length, 4)
  for (const [name, preset] of Object.entries(CAPABILITY_PRESETS)) {
    for (const key of CAPABILITY_KEYS) {
      assert.ok(PERMISSION_STATES.includes(preset[key]), `Preset ${name} missing valid state for ${key}`)
    }
  }
})

test('global blockedDomains, maxRecipientsPerMessage, and dangerous attachments enforced', () => {
  const doc = createDefaultPolicyDocument()
  doc.global.blockedDomains = ['evil.com']
  doc.global.maxRecipientsPerMessage = 2
  doc.accounts.a1 = createDefaultAccountPolicy('full')

  assert.equal(evaluatePermission(doc, { accountId: 'a1', capability: 'send', actor: 'mcp', args: { to: ['x@evil.com'], confirm: true } }).ruleHit, 'global.blockedDomains')
  assert.equal(evaluatePermission(doc, { accountId: 'a1', capability: 'send', actor: 'mcp', args: { to: ['a@ok.com', 'b@ok.com', 'c@ok.com'], confirm: true } }).ruleHit, 'global.maxRecipientsPerMessage')
  assert.equal(evaluatePermission(doc, { accountId: 'a1', capability: 'downloadAttachments', actor: 'mcp', args: { filename: 'bad.exe' } }).code, 'ATTACHMENT_BLOCKED')
})

test('sliding window rate limiter enforces cap and resets after window', () => {
  const limiter = new SlidingWindowRateLimiter()
  assert.equal(limiter.checkAndRecord('k', 2, 1000, 100).allowed, true)
  assert.equal(limiter.checkAndRecord('k', 2, 1000, 200).allowed, true)
  assert.equal(limiter.checkAndRecord('k', 2, 1000, 300).allowed, false)
  assert.equal(limiter.checkAndRecord('k', 2, 1000, 1200).allowed, true)
})
