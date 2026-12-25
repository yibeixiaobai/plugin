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

/**
 * 4-state permission values:
 * - 'allow': Allowed immediately without asking
 * - 'ask': Ask the user for confirmation before executing
 * - 'deny': Explicitly blocked
 * - 'ungranted': Not yet added/unlocked (shown dimmed with "需要获得更多访问权限" + "添加")
 */
export const PERMISSION_STATES = Object.freeze(['allow', 'ask', 'deny', 'ungranted'])

export const PERMISSION_GROUPS = Object.freeze([
  {
    id: 'read',
    title: { zh: '读取权限', en: 'Read permissions' },
    items: [
      { key: 'search', label: { zh: '查看邮件列表和摘要', en: 'View mail list and summaries' }, desc: { zh: '浏览和搜索邮件标题与发件人', en: 'Browse and search subjects and senders' } },
      { key: 'read', label: { zh: '读取邮件正文', en: 'Read email contents' }, desc: { zh: '打开查看邮件详细内容', en: 'Open and read email bodies' } },
      { key: 'readAttachments', label: { zh: '查看附件信息', en: 'View attachment details' }, desc: { zh: '查看附件名称和大小', en: 'Inspect attachment names and sizes' } },
      { key: 'downloadAttachments', label: { zh: '下载附件到本地', en: 'Download attachments' }, desc: { zh: '保存安全附件（自动拦截危险文件）', en: 'Save safe attachments (blocks dangerous files)' } },
    ],
  },
  {
    id: 'write',
    title: { zh: '写入和删除权限', en: 'Write and delete permissions' },
    items: [
      { key: 'draft', label: { zh: '邮件草稿', en: 'Email drafts' }, desc: { zh: '创建、修改或删除草稿', en: 'Create, edit, or delete drafts' } },
      { key: 'send', label: { zh: '发邮件', en: 'Send emails' }, desc: { zh: '发送新邮件', en: 'Send new emails' } },
      { key: 'reply', label: { zh: '回复邮件', en: 'Reply to emails' }, desc: { zh: '回复或全部回复邮件', en: 'Reply or reply-all to emails' } },
      { key: 'forward', label: { zh: '转发邮件', en: 'Forward emails' }, desc: { zh: '转发邮件给其他收件人', en: 'Forward emails to other recipients' } },
      { key: 'unsubscribe', label: { zh: '退订邮件', en: 'Unsubscribe' }, desc: { zh: '处理邮件中的退订操作', en: 'Handle unsubscribe requests in emails' } },
      { key: 'trash', label: { zh: '将邮件移入或移出垃圾箱', en: 'Move mail to or from Trash' }, desc: { zh: '可恢复的删除操作', en: 'Recoverable deletion' } },
      { key: 'permanentDelete', label: { zh: '永久删除邮件', en: 'Permanently delete emails' }, desc: { zh: '彻底删除，无法恢复', en: 'Irreversible permanent deletion' } },
      { key: 'importMail', label: { zh: '导入邮件', en: 'Import emails' }, desc: { zh: '将外部邮件导入当前邮箱', en: 'Import external emails into this account' } },
    ],
  },
  {
    id: 'organize',
    title: { zh: '整理与规则', en: 'Organization and rules' },
    items: [
      { key: 'markFlags', label: { zh: '标记为已读或未读', en: 'Mark as read or unread' }, desc: { zh: '修改已读状态和星标', en: 'Toggle read state and stars' } },
      { key: 'archive', label: { zh: '归档邮件', en: 'Archive emails' }, desc: { zh: '从收件箱归档保存', en: 'Archive emails out of Inbox' } },
      { key: 'move', label: { zh: '移动邮件', en: 'Move emails' }, desc: { zh: '移动到其他文件夹', en: 'Move emails between folders' } },
      { key: 'manageLabels', label: { zh: '管理标签', en: 'Manage labels' }, desc: { zh: '新增或修改分类标签', en: 'Create or update labels' } },
      { key: 'manageFolders', label: { zh: '管理文件夹', en: 'Manage folders' }, desc: { zh: '新建、重命名或删除文件夹', en: 'Create, rename, or delete folders' } },
      { key: 'manageRules', label: { zh: '自动过滤规则', en: 'Automatic filter rules' }, desc: { zh: '管理自动分类和过滤规则', en: 'Manage automatic sorting rules' } },
    ],
  },
  {
    id: 'background',
    title: { zh: '后台与安全操作', en: 'Background and safety operations' },
    items: [
      { key: 'backgroundSync', label: { zh: '后台同步', en: 'Background sync' }, desc: { zh: '静默同步邮件标题以加快搜索', en: 'Silently sync mail headers for faster search' } },
      { key: 'export', label: { zh: '导出邮件', en: 'Export emails' }, desc: { zh: '导出邮件到本地文件', en: 'Export emails to local files' } },
      { key: 'manageContacts', label: { zh: '管理联系人', en: 'Manage contacts' }, desc: { zh: '读写常用联系人信息', en: 'Read or edit contact allowlist' } },
    ],
  },
])

export const CAPABILITY_KEYS = Object.freeze(
  PERMISSION_GROUPS.flatMap(g => g.items.map(i => i.key)),
)

export const REQUIRED_OAUTH_SCOPES = Object.freeze({
  gmail: {
    search: 'gmail.readonly',
    read: 'gmail.readonly',
    readAttachments: 'gmail.readonly',
    downloadAttachments: 'gmail.readonly',
    draft: 'gmail.compose',
    send: 'gmail.send',
    reply: 'gmail.send',
    forward: 'gmail.send',
    trash: 'gmail.modify',
    permanentDelete: 'gmail.modify',
    markFlags: 'gmail.modify',
    archive: 'gmail.modify',
    move: 'gmail.modify',
    manageLabels: 'gmail.labels',
    manageFolders: 'gmail.labels',
    manageRules: 'gmail.settings.basic',
    importMail: 'gmail.insert',
  },
  graph: {
    search: 'Mail.Read',
    read: 'Mail.Read',
    readAttachments: 'Mail.Read',
    downloadAttachments: 'Mail.Read',
    draft: 'Mail.ReadWrite',
    send: 'Mail.Send',
    reply: 'Mail.Send',
    forward: 'Mail.Send',
    trash: 'Mail.ReadWrite',
    permanentDelete: 'Mail.ReadWrite',
    markFlags: 'Mail.ReadWrite',
    archive: 'Mail.ReadWrite',
    move: 'Mail.ReadWrite',
    manageLabels: 'Mail.ReadWrite',
    manageFolders: 'Mail.ReadWrite',
    manageRules: 'Mail.ReadWrite',
  },
})

export const DEFAULT_PERMISSION_STATES = Object.freeze({
  // Read
  search: 'allow',
  read: 'allow',
  readAttachments: 'allow',
  downloadAttachments: 'ask',
  // Write & Delete
  draft: 'allow',
  send: 'ask',
  reply: 'ask',
  forward: 'ask',
  unsubscribe: 'ask',
  trash: 'ungranted',
  permanentDelete: 'ungranted',
  importMail: 'ungranted',
  // Organize & Rules
  markFlags: 'ungranted',
  archive: 'ungranted',
  move: 'ungranted',
  manageLabels: 'ungranted',
  manageFolders: 'ungranted',
  manageRules: 'ungranted',
  // Background & Safety
  backgroundSync: 'allow',
  export: 'ungranted',
  manageContacts: 'ungranted',
})

export const CAPABILITY_PRESETS = Object.freeze({
  readonly: Object.fromEntries(CAPABILITY_KEYS.map(k => [k, ['search', 'read', 'readAttachments', 'backgroundSync'].includes(k) ? 'allow' : 'ungranted'])),
  draft: { ...DEFAULT_PERMISSION_STATES },
  standard: {
    ...DEFAULT_PERMISSION_STATES,
    trash: 'ask',
    markFlags: 'allow',
    archive: 'allow',
    move: 'ask',
    manageLabels: 'ask',
    export: 'ask',
    manageContacts: 'ask',
  },
  full: Object.fromEntries(CAPABILITY_KEYS.map(k => [k, k === 'permanentDelete' || k === 'manageRules' ? 'ask' : 'allow'])),
})

export const READ_ONLY_CAPABILITIES = new Set(['read', 'search', 'readAttachments', 'backgroundSync'])
export const OUTBOUND_CAPABILITIES = new Set(['send', 'reply', 'forward'])

export function normalizeStateValue(raw, fallback = 'ungranted') {
  if (PERMISSION_STATES.includes(raw)) return raw
  if (raw === true) return 'allow'
  if (raw === false) return 'ungranted'
  return fallback
}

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
    version: 2,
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
  const mergedCaps = { ...base.capabilities }
  for (const key of CAPABILITY_KEYS) {
    if (stored.capabilities && Object.prototype.hasOwnProperty.call(stored.capabilities, key)) {
      mergedCaps[key] = normalizeStateValue(stored.capabilities[key], base.capabilities[key])
    }
  }
  return {
    ...base,
    ...stored,
    capabilities: mergedCaps,
    requireConfirm: { ...base.requireConfirm, ...(stored.requireConfirm || {}) },
    rateLimits: { ...base.rateLimits, ...(stored.rateLimits || {}) },
  }
}

export function getCapabilityLabel(capability, lang = 'zh') {
  for (const g of PERMISSION_GROUPS) {
    const item = g.items.find(i => i.key === capability)
    if (item) return item.label[lang] || item.label.zh
  }
  return capability
}

/**
 * Determine whether clicking "添加" on an ungranted capability should unlock directly to 'ask'
 * or first request OAuth2 re-authorization for a missing scope.
 */
export function checkSmartUnlock({ capability, account = {}, grantedScopes = [] }) {
  if (account.authMode !== 'oauth2') {
    return { action: 'unlock', nextState: 'ask' }
  }
  const map = REQUIRED_OAUTH_SCOPES[account.adapter]
  const needed = map?.[capability]
  if (!needed) {
    return { action: 'unlock', nextState: 'ask' }
  }
  const scopeStr = Array.isArray(grantedScopes) ? grantedScopes.join(' ') : String(grantedScopes || '')
  if (scopeStr.includes(needed)) {
    return { action: 'unlock', nextState: 'ask' }
  }
  return { action: 'reauth', requiredScope: needed, nextState: 'ask' }
}

/**
 * Pure 3-layer permission evaluation engine supporting 4-state capabilities:
 * 'allow' | 'ask' | 'deny' | 'ungranted'.
 */
export function evaluatePermission(policyDoc, ctx = {}) {
  const global = { ...createDefaultGlobalPolicy(), ...(policyDoc?.global || {}) }
  const accountId = ctx.accountId
  const account = getEffectiveAccountPolicy(policyDoc, accountId)
  const capability = ctx.capability
  const tool = ctx.tool || capability
  const args = ctx.args || {}
  const actor = ctx.actor || 'mcp'

  // Layer 1: Global safety pause / caps
  if (global.emergencyReadOnly && capability && !READ_ONLY_CAPABILITIES.has(capability)) {
    return {
      allowed: false,
      requiresConfirm: false,
      code: 'PERMISSION_DENIED',
      ruleHit: 'global.emergencyReadOnly',
      reason: '已开启「暂停所有发送与修改」，当前仅允许查看邮件。',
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
        reason: `收件人数量（${recipients.length}）超过安全上限（${global.maxRecipientsPerMessage}）。`,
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
          reason: `收件人域名 "${domain}" 已被禁止发送。`,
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
        reason: `为保障安全，已阻止下载危险文件类型 "${ext}"。`,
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
        reason: `附件大小超过 ${global.maxAttachmentSizeMB} MB 上限。`,
      }
    }
  }

  // Layer 2: Folder & recipient guardrails
  const folder = args.folder || args.mailbox || args.targetFolder
  if (folder) {
    if (account.deniedFolders?.length > 0 && matchesAnyPattern(account.deniedFolders, folder)) {
      return {
        allowed: false,
        requiresConfirm: false,
        code: 'PERMISSION_DENIED',
        ruleHit: 'account.deniedFolders',
        reason: `文件夹 "${folder}" 已被设为不可访问。`,
      }
    }
    if (account.allowedFolders?.length > 0 && !matchesAnyPattern(account.allowedFolders, folder)) {
      return {
        allowed: false,
        requiresConfirm: false,
        code: 'PERMISSION_DENIED',
        ruleHit: 'account.allowedFolders',
        reason: `文件夹 "${folder}" 不在允许访问的范围内。`,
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
          reason: `收件人 "${r}" 已被列入黑名单。`,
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
            reason: `收件人 "${r}" 不在允许发送的白名单内。`,
          }
        }
      }
    }
  }

  // Layer 3: 4-state capability decision
  const capState = capability ? normalizeStateValue(account.capabilities[capability], 'ungranted') : 'allow'
  const capLabel = capability ? getCapabilityLabel(capability) : ''

  if (capState === 'ungranted') {
    return {
      allowed: false,
      requiresConfirm: false,
      code: 'PERMISSION_DENIED',
      ruleHit: `account.capabilities.${capability}`,
      reason: `「${capLabel}」需要获得更多访问权限，请前往「设置 → 邮件」点击添加后使用。`,
    }
  }

  if (capState === 'deny') {
    return {
      allowed: false,
      requiresConfirm: false,
      code: 'PERMISSION_DENIED',
      ruleHit: `account.capabilities.${capability}`,
      reason: `「${capLabel}」当前已被禁止，如需使用请前往「设置 → 邮件」调整。`,
    }
  }

  const confirmReasons = []
  if (actor === 'mcp' || ctx.enforceConfirm) {
    if (capState === 'ask') {
      confirmReasons.push(`「${capLabel}」需要你的确认。`)
    }
    const rc = account.requireConfirm || {}
    if (OUTBOUND_CAPABILITIES.has(capability) && rc.externalRecipients && account.allowedRecipientDomains?.length > 0) {
      const external = recipients.filter((r) => {
        const domain = extractDomain(r)
        return domain && !matchesAnyPattern(account.allowedRecipientDomains, domain) && !matchesAnyPattern(account.allowedRecipients, r)
      })
      if (external.length > 0) {
        confirmReasons.push(`包含外部收件人：${external.join(', ')}`)
      }
    }
    if (OUTBOUND_CAPABILITIES.has(capability) && recipients.length >= (rc.bulkRecipientsThreshold ?? DEFAULT_BULK_CONFIRM_THRESHOLD)) {
      confirmReasons.push(`收件人较多（${recipients.length} 人），需要确认。`)
    }
    if (capability === 'forward' && rc.forwardWithAttachments && (args.includeAttachments || args.attachments?.length > 0)) {
      confirmReasons.push('转发包含附件，需要确认。')
    }
  }

  if (confirmReasons.length > 0 && args.confirm !== true) {
    return {
      allowed: false,
      requiresConfirm: true,
      code: 'CONFIRM_REQUIRED',
      ruleHit: capState === 'ask' ? `account.capabilities.${capability}` : 'account.requireConfirm',
      reason: confirmReasons.join(' '),
      preview: {
        tool,
        accountId,
        capability,
        label: capLabel,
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
        version: 2,
        global: { ...createDefaultGlobalPolicy(), ...(data.global || {}) },
        accounts: data.accounts && typeof data.accounts === 'object' ? data.accounts : {},
      }
    } catch (err) {
      if (err.code === 'ENOENT') return createDefaultPolicyDocument()
      throw err
    }
  }

  async save(doc) {
    await atomicWriteJson(this.paths.permissionsFile, { ...doc, version: 2 })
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

  async setCapabilityState(accountId, capability, state) {
    const normalized = normalizeStateValue(state)
    const doc = await this.load()
    const current = getEffectiveAccountPolicy(doc, accountId)
    current.capabilities[capability] = normalized
    doc.accounts[accountId] = {
      ...current,
      preset: 'custom',
    }
    await this.save(doc)
    return doc.accounts[accountId]
  }

  async updateAccountPolicy(accountId, patch = {}) {
    const doc = await this.load()
    const current = getEffectiveAccountPolicy(doc, accountId)
    const nextCapabilities = { ...current.capabilities }
    if (patch.capabilities) {
      for (const [k, v] of Object.entries(patch.capabilities)) {
        nextCapabilities[k] = normalizeStateValue(v, nextCapabilities[k] || 'ungranted')
      }
    }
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
          reason: `已达到每小时发送上限，请 ${globalLimit.retryAfterSec} 秒后再试。`,
        }
      }
      const acctLimit = this.limiter.checkAndRecord(`acct:${ctx.accountId}:send`, verdict.accountPolicy.rateLimits.sendsPerHour, 3600_000, now)
      if (!acctLimit.allowed) {
        return {
          allowed: false,
          requiresConfirm: false,
          code: 'RATE_LIMITED',
          ruleHit: 'account.rateLimits.sendsPerHour',
          reason: `该邮箱已达到每小时发送上限，请 ${acctLimit.retryAfterSec} 秒后再试。`,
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
          reason: `操作太频繁，请 ${readLimit.retryAfterSec} 秒后再试。`,
        }
      }
    }

    return verdict
  }
}
