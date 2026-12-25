import crypto from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  DEFAULT_BLOCKED_EXTENSIONS,
  DEFAULT_BULK_CONFIRM_THRESHOLD,
  DEFAULT_MAX_ATTACHMENT_MB,
  DEFAULT_MAX_RECIPIENTS,
  DEFAULT_MAX_SENDS_PER_HOUR,
  getMailPaths,
} from './config.js'

export const CAPABILITY_KEYS = Object.freeze([
  'read',
  'search',
  'readAttachments',
  'downloadAttachments',
  'draft',
  'send',
  'reply',
  'forward',
  'markFlags',
  'move',
  'archive',
  'trash',
  'permanentDelete',
  'manageFolders',
  'manageLabels',
  'manageRules',
  'unsubscribe',
  'manageContacts',
  'export',
])

export const CAPABILITY_PRESETS = Object.freeze({
  readonly: {
    read: true,
    search: true,
    readAttachments: true,
    downloadAttachments: false,
    draft: false,
    send: false,
    reply: false,
    forward: false,
    markFlags: false,
    move: false,
    archive: false,
    trash: false,
    permanentDelete: false,
    manageFolders: false,
    manageLabels: false,
    manageRules: false,
    unsubscribe: false,
    manageContacts: false,
    export: false,
  },
  draft: {
    read: true,
    search: true,
    readAttachments: true,
    downloadAttachments: true,
    draft: true,
    send: false,
    reply: false,
    forward: false,
    markFlags: true,
    move: false,
    archive: false,
    trash: false,
    permanentDelete: false,
    manageFolders: false,
    manageLabels: true,
    manageRules: false,
    unsubscribe: false,
    manageContacts: false,
    export: false,
  },
  standard: {
    read: true,
    search: true,
    readAttachments: true,
    downloadAttachments: true,
    draft: true,
    send: true,
    reply: true,
    forward: true,
    markFlags: true,
    move: true,
    archive: true,
    trash: true,
    permanentDelete: false,
    manageFolders: false,
    manageLabels: true,
    manageRules: false,
    unsubscribe: true,
    manageContacts: true,
    export: true,
  },
  full: Object.fromEntries(CAPABILITY_KEYS.map(k => [k, true])),
})

export const READ_ONLY_CAPABILITIES = new Set(['read', 'search', 'readAttachments'])
export const OUTBOUND_CAPABILITIES = new Set(['send', 'reply', 'forward'])

export function createDefaultGlobalPolicy() {
  return {
    emergencyReadOnly: false,
    maxRecipientsPerMessage: DEFAULT_MAX_RECIPIENTS,
    maxSendsPerHour: DEFAULT_MAX_SENDS_PER_HOUR,
    blockedDomains: [],
    blockedAttachmentExtensions: [...DEFAULT_BLOCKED_EXTENSIONS],
    maxAttachmentSizeMB: DEFAULT_MAX_ATTACHMENT_MB,
    promptInjectionDefense: 'strict',
    redactSecretsByDefault: true,
    localCacheEnabled: true,
  }
}

export function createDefaultAccountPolicy(preset = 'draft') {
  const safePreset = CAPABILITY_PRESETS[preset] ? preset : 'draft'
  return {
    preset: safePreset,
    capabilities: { ...CAPABILITY_PRESETS[safePreset] },
    allowedFolders: [],
    deniedFolders: [],
    allowedRecipientDomains: [],
    deniedRecipientDomains: [],
    allowedRecipients: [],
    deniedRecipients: [],
    requireConfirm: {
      send: true,
      externalRecipients: true,
      bulkRecipientsThreshold: DEFAULT_BULK_CONFIRM_THRESHOLD,
      forwardWithAttachments: true,
      permanentDelete: true,
      manageRules: true,
      unsubscribe: true,
    },
    rateLimits: {
      sendsPerHour: 20,
      readsPerMinute: 120,
    },
    redactSecrets: true,
  }
}

export function createDefaultPolicyDocument() {
  return {
    version: 1,
    global: createDefaultGlobalPolicy(),
    accounts: {},
  }
}

function normalizeEmailAddress(raw) {
  const str = String(raw || '').trim().toLowerCase()
  const match = str.match(/<([^>]+)>/)
  return (match ? match[1] : str).trim()
}

function extractDomain(email) {
  const addr = normalizeEmailAddress(email)
  const idx = addr.lastIndexOf('@')
  return idx === -1 ? '' : addr.slice(idx + 1)
}

function wildcardMatch(pattern, value) {
  const p = String(pattern || '').trim().toLowerCase()
  const v = String(value || '').trim().toLowerCase()
  if (!p) return false
  if (p === v) return true
  const escaped = p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  return new RegExp(`^${escaped}$`, 'i').test(v)
}

function matchesAnyPattern(patterns, value) {
  if (!Array.isArray(patterns) || patterns.length === 0) return false
  return patterns.some(p => wildcardMatch(p, value))
}

function collectRecipients(args = {}) {
  const list = []
  for (const field of ['to', 'cc', 'bcc']) {
    const val = args[field]
    if (!val) continue
    if (Array.isArray(val)) list.push(...val.map(normalizeEmailAddress).filter(Boolean))
    else list.push(...String(val).split(',').map(normalizeEmailAddress).filter(Boolean))
  }
  return [...new Set(list)]
}

function getEffectiveAccountPolicy(policyDoc, accountId) {
  const base = createDefaultAccountPolicy('draft')
  const stored = policyDoc?.accounts?.[accountId]
  if (!stored) return base
  return {
    ...base,
    ...stored,
    capabilities: { ...base.capabilities, ...(stored.capabilities || {}) },
    requireConfirm: { ...base.requireConfirm, ...(stored.requireConfirm || {}) },
    rateLimits: { ...base.rateLimits, ...(stored.rateLimits || {}) },
  }
}

/**
 * Pure 3-layer permission evaluation engine.
 * Returns { allowed, requiresConfirm, code, reason, ruleHit, preview }.
 */
export function evaluatePermission(policyDoc, ctx = {}) {
  const global = { ...createDefaultGlobalPolicy(), ...(policyDoc?.global || {}) }
  const accountId = ctx.accountId
  const account = getEffectiveAccountPolicy(policyDoc, accountId)
  const capability = ctx.capability
  const tool = ctx.tool || capability
  const args = ctx.args || {}
  const actor = ctx.actor || 'mcp'

  // Layer 1: Global Ceiling
  if (global.emergencyReadOnly && capability && !READ_ONLY_CAPABILITIES.has(capability)) {
    return {
      allowed: false,
      requiresConfirm: false,
      code: 'PERMISSION_DENIED',
      ruleHit: 'global.emergencyReadOnly',
      reason: 'Global emergency read-only lock is active; all write operations are blocked.',
    }
  }

  const recipients = OUTBOUND_CAPABILITIES.has(capability) ? collectRecipients(args) : []
  if (OUTBOUND_CAPABILITIES.has(capability)) {
    if (recipients.length > global.maxRecipientsPerMessage) {
      return {
        allowed: false,
        requiresConfirm: false,
        code: 'PERMISSION_DENIED',
        ruleHit: 'global.maxRecipientsPerMessage',
        reason: `Recipient count (${recipients.length}) exceeds global limit (${global.maxRecipientsPerMessage}).`,
      }
    }
    for (const r of recipients) {
      const domain = extractDomain(r)
      if (domain && matchesAnyPattern(global.blockedDomains, domain)) {
        return {
          allowed: false,
          requiresConfirm: false,
          code: 'PERMISSION_DENIED',
          ruleHit: 'global.blockedDomains',
          reason: `Recipient domain "${domain}" is blocked by global policy.`,
        }
      }
    }
  }

  if (capability === 'downloadAttachments' && args.filename) {
    const ext = path.extname(String(args.filename)).toLowerCase()
    const blocked = (global.blockedAttachmentExtensions || []).map(e => e.toLowerCase())
    if (ext && blocked.includes(ext)) {
      return {
        allowed: false,
        requiresConfirm: false,
        code: 'ATTACHMENT_BLOCKED',
        ruleHit: 'global.blockedAttachmentExtensions',
        reason: `Attachment extension "${ext}" is blocked by global safety policy.`,
      }
    }
  }

  if (capability === 'downloadAttachments' && typeof args.sizeBytes === 'number') {
    const maxBytes = global.maxAttachmentSizeMB * 1024 * 1024
    if (args.sizeBytes > maxBytes) {
      return {
        allowed: false,
        requiresConfirm: false,
        code: 'ATTACHMENT_BLOCKED',
        ruleHit: 'global.maxAttachmentSizeMB',
        reason: `Attachment size exceeds global limit of ${global.maxAttachmentSizeMB} MB.`,
      }
    }
  }

  // Layer 2: Account Capability Matrix
  if (capability && !account.capabilities[capability]) {
    return {
      allowed: false,
      requiresConfirm: false,
      code: 'PERMISSION_DENIED',
      ruleHit: `account.capabilities.${capability}`,
      reason: `Capability "${capability}" is disabled for account "${accountId}" (preset: ${account.preset}). Enable it in the Mail Dashboard or CLI.`,
    }
  }

  // Layer 3: Action-Level Guardrails
  const folder = args.folder || args.mailbox || args.targetFolder
  if (folder) {
    if (account.deniedFolders?.length > 0 && matchesAnyPattern(account.deniedFolders, folder)) {
      return {
        allowed: false,
        requiresConfirm: false,
        code: 'PERMISSION_DENIED',
        ruleHit: 'account.deniedFolders',
        reason: `Folder "${folder}" is denied by account guardrail.`,
      }
    }
    if (account.allowedFolders?.length > 0 && !matchesAnyPattern(account.allowedFolders, folder)) {
      return {
        allowed: false,
        requiresConfirm: false,
        code: 'PERMISSION_DENIED',
        ruleHit: 'account.allowedFolders',
        reason: `Folder "${folder}" is outside account allowedFolders scope.`,
      }
    }
  }

  if (OUTBOUND_CAPABILITIES.has(capability)) {
    for (const r of recipients) {
      const domain = extractDomain(r)
      if (matchesAnyPattern(account.deniedRecipients, r) || (domain && matchesAnyPattern(account.deniedRecipientDomains, domain))) {
        return {
          allowed: false,
          requiresConfirm: false,
          code: 'PERMISSION_DENIED',
          ruleHit: 'account.deniedRecipients',
          reason: `Recipient "${r}" is blocked by account denylist.`,
        }
      }
      const hasAllowlist = (account.allowedRecipients?.length > 0) || (account.allowedRecipientDomains?.length > 0)
      if (hasAllowlist) {
        const ok = matchesAnyPattern(account.allowedRecipients, r)
          || (domain && matchesAnyPattern(account.allowedRecipientDomains, domain))
        if (!ok) {
          return {
            allowed: false,
            requiresConfirm: false,
            code: 'PERMISSION_DENIED',
            ruleHit: 'account.allowedRecipients',
            reason: `Recipient "${r}" is not in account allowlist.`,
          }
        }
      }
    }
  }

  // Confirmation requirements (apply primarily to AI/MCP calls unless explicitly bypassed with confirm: true)
  const confirmReasons = []
  if (actor === 'mcp' || ctx.enforceConfirm) {
    const rc = account.requireConfirm || {}
    if (OUTBOUND_CAPABILITIES.has(capability) && rc.send) {
      confirmReasons.push('Sending email requires explicit user confirmation.')
    }
    if (OUTBOUND_CAPABILITIES.has(capability) && rc.externalRecipients) {
      const external = recipients.filter((r) => {
        const domain = extractDomain(r)
        return domain && !matchesAnyPattern(account.allowedRecipientDomains, domain) && !matchesAnyPattern(account.allowedRecipients, r)
      })
      if (external.length > 0 && account.allowedRecipientDomains?.length > 0) {
        confirmReasons.push(`External recipient(s): ${external.join(', ')}`)
      }
    }
    if (OUTBOUND_CAPABILITIES.has(capability) && recipients.length >= (rc.bulkRecipientsThreshold ?? DEFAULT_BULK_CONFIRM_THRESHOLD)) {
      confirmReasons.push(`Bulk recipient count (${recipients.length}) reached confirmation threshold.`)
    }
    if (capability === 'forward' && rc.forwardWithAttachments && (args.includeAttachments || args.attachments?.length > 0)) {
      confirmReasons.push('Forwarding email with attachments requires confirmation.')
    }
    if (capability === 'permanentDelete' && rc.permanentDelete) {
      confirmReasons.push('Permanent deletion is irreversible and requires confirmation.')
    }
    if (capability === 'manageRules' && rc.manageRules) {
      confirmReasons.push('Modifying mail rules requires confirmation.')
    }
    if (capability === 'unsubscribe' && rc.unsubscribe) {
      confirmReasons.push('Executing unsubscribe action requires confirmation.')
    }
  }

  if (confirmReasons.length > 0 && args.confirm !== true) {
    return {
      allowed: false,
      requiresConfirm: true,
      code: 'CONFIRM_REQUIRED',
      ruleHit: 'account.requireConfirm',
      reason: confirmReasons.join(' '),
      preview: {
        tool,
        accountId,
        capability,
        ...(recipients.length ? { recipients } : {}),
        ...(args.subject ? { subject: args.subject } : {}),
        ...(args.messageId ? { messageId: args.messageId } : {}),
        ...(args.messageIds ? { messageCount: args.messageIds.length } : {}),
        ...(folder ? { folder } : {}),
        ...(args.attachments?.length ? { attachmentCount: args.attachments.length } : {}),
        reasons: confirmReasons,
      },
    }
  }

  return {
    allowed: true,
    requiresConfirm: false,
    code: null,
    ruleHit: null,
    reason: null,
    accountPolicy: account,
    globalPolicy: global,
  }
}

export class SlidingWindowRateLimiter {
  constructor() {
    this.buckets = new Map()
  }

  checkAndRecord(key, limit, windowMs, now = Date.now()) {
    if (!Number.isFinite(limit) || limit <= 0) return { allowed: true, remaining: Infinity }
    const cutoff = now - windowMs
    const prev = (this.buckets.get(key) || []).filter(ts => ts > cutoff)
    if (prev.length >= limit) {
      this.buckets.set(key, prev)
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.ceil((prev[0] + windowMs - now) / 1000),
      }
    }
    prev.push(now)
    this.buckets.set(key, prev)
    return { allowed: true, remaining: limit - prev.length }
  }
}

async function atomicWriteJson(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`
  await writeFile(tmpPath, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 })
  await rename(tmpPath, filePath)
}

export class PermissionStore {
  constructor(options = {}) {
    this.paths = options.paths || getMailPaths(options.home)
    this.limiter = options.limiter || new SlidingWindowRateLimiter()
  }

  async load() {
    try {
      const raw = await readFile(this.paths.permissionsFile, 'utf8')
      const data = JSON.parse(raw)
      return {
        version: 1,
        global: { ...createDefaultGlobalPolicy(), ...(data.global || {}) },
        accounts: data.accounts && typeof data.accounts === 'object' ? data.accounts : {},
      }
    } catch (err) {
      if (err.code === 'ENOENT') return createDefaultPolicyDocument()
      throw err
    }
  }

  async save(doc) {
    await atomicWriteJson(this.paths.permissionsFile, doc)
    return doc
  }

  async updateGlobal(patch = {}) {
    const doc = await this.load()
    doc.global = { ...doc.global, ...patch }
    return this.save(doc)
  }

  async getAccountPolicy(accountId) {
    const doc = await this.load()
    return getEffectiveAccountPolicy(doc, accountId)
  }

  async applyPreset(accountId, preset) {
    if (!CAPABILITY_PRESETS[preset]) {
      throw new Error(`Unknown permission preset: ${preset}`)
    }
    const doc = await this.load()
    const current = getEffectiveAccountPolicy(doc, accountId)
    doc.accounts[accountId] = {
      ...current,
      preset,
      capabilities: { ...CAPABILITY_PRESETS[preset] },
    }
    await this.save(doc)
    return doc.accounts[accountId]
  }

  async updateAccountPolicy(accountId, patch = {}) {
    const doc = await this.load()
    const current = getEffectiveAccountPolicy(doc, accountId)
    const nextCapabilities = patch.capabilities
      ? { ...current.capabilities, ...patch.capabilities }
      : current.capabilities
    const nextPreset = patch.preset && CAPABILITY_PRESETS[patch.preset]
      ? patch.preset
      : (patch.capabilities ? 'custom' : current.preset)

    doc.accounts[accountId] = {
      ...current,
      ...patch,
      preset: nextPreset,
      capabilities: nextCapabilities,
      requireConfirm: { ...current.requireConfirm, ...(patch.requireConfirm || {}) },
      rateLimits: { ...current.rateLimits, ...(patch.rateLimits || {}) },
    }
    await this.save(doc)
    return doc.accounts[accountId]
  }

  async check(ctx) {
    const doc = await this.load()
    const verdict = evaluatePermission(doc, ctx)
    if (!verdict.allowed) return verdict

    const now = ctx.now || Date.now()
    if (OUTBOUND_CAPABILITIES.has(ctx.capability)) {
      const globalLimit = this.limiter.checkAndRecord('global:send', verdict.globalPolicy.maxSendsPerHour, 3600_000, now)
      if (!globalLimit.allowed) {
        return {
          allowed: false,
          requiresConfirm: false,
          code: 'RATE_LIMITED',
          ruleHit: 'global.maxSendsPerHour',
          reason: `Global hourly send limit reached. Retry in ${globalLimit.retryAfterSec}s.`,
        }
      }
      const acctLimit = this.limiter.checkAndRecord(`acct:${ctx.accountId}:send`, verdict.accountPolicy.rateLimits.sendsPerHour, 3600_000, now)
      if (!acctLimit.allowed) {
        return {
          allowed: false,
          requiresConfirm: false,
          code: 'RATE_LIMITED',
          ruleHit: 'account.rateLimits.sendsPerHour',
          reason: `Account hourly send limit reached. Retry in ${acctLimit.retryAfterSec}s.`,
        }
      }
    } else if (READ_ONLY_CAPABILITIES.has(ctx.capability)) {
      const readLimit = this.limiter.checkAndRecord(`acct:${ctx.accountId}:read`, verdict.accountPolicy.rateLimits.readsPerMinute, 60_000, now)
      if (!readLimit.allowed) {
        return {
          allowed: false,
          requiresConfirm: false,
          code: 'RATE_LIMITED',
          ruleHit: 'account.rateLimits.readsPerMinute',
          reason: `Account read rate limit reached. Retry in ${readLimit.retryAfterSec}s.`,
        }
      }
    }

    return verdict
  }
}
