import { homedir } from 'node:os'
import { join } from 'node:path'

export const OFFICIAL_REGISTRY = 'https://registry.npmjs.org/'
export const CLI_PACKAGE_SPEC = '@open-dy/interest-card-cli@beta'
export const CLI_BIN_NAME = 'interest-card-cli'
export const DEFAULT_CHANNEL = 'doc'
export const MIN_NODE_MAJOR = 22

export const CREATOR_HOST = 'creator.douyin.com'
export const CREATOR_ENTRY_URL = 'https://creator.douyin.com/creator-micro/ai-application/creator?_withType=true&space=%22ai_ext_personal%22'
export const DEFAULT_ENTRY_SKILL_DIR = join(homedir(), '.agents', 'skills')
export const DEFAULT_ENTRY_SKILL_PATH = join(DEFAULT_ENTRY_SKILL_DIR, 'douyin-interest-card-cli', 'SKILL.md')
export const CREATOR_CONFIG_PATH = join(homedir(), '.douyin-ai-cli', 'config-creator.json')

export const TIMEOUTS_MS = Object.freeze({
  default: 30_000,
  install: 180_000,
  login: 30_000,
  loginWait: 10 * 60_000,
  pull: 120_000,
  probe: 15_000,
})

export const MAX_OUTPUT_BYTES = 2 * 1024 * 1024
export const DEFAULT_LIST_LIMIT = 10

export function resolveChannel(explicitChannel) {
  if (explicitChannel !== undefined) {
    const trimmed = String(explicitChannel).trim()
    return trimmed === '' ? null : trimmed
  }
  if (Object.prototype.hasOwnProperty.call(process.env, 'DOUYIN_INTEREST_CARD_CHANNEL')) {
    const envVal = String(process.env.DOUYIN_INTEREST_CARD_CHANNEL ?? '').trim()
    return envVal === '' ? null : envVal
  }
  return DEFAULT_CHANNEL
}

export function getNodeVersionInfo() {
  const raw = process.versions.node || '0.0.0'
  const major = Number.parseInt(raw.split('.')[0] || '0', 10)
  return {
    version: raw,
    major,
    ok: Number.isFinite(major) && major >= MIN_NODE_MAJOR,
    required: `>=${MIN_NODE_MAJOR}.0.0`,
  }
}
