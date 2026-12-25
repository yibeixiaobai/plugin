import os from 'node:os'
import path from 'node:path'

export const DEFAULT_HOME_DIR_NAME = '.winkoo-mail'
export const DEFAULT_DASHBOARD_IDLE_MS = 30 * 60 * 1000
export const DEFAULT_MAX_AUDIT_BYTES = 10 * 1024 * 1024
export const DEFAULT_MAX_RECIPIENTS = 20
export const DEFAULT_MAX_SENDS_PER_HOUR = 30
export const DEFAULT_MAX_ATTACHMENT_MB = 25
export const DEFAULT_BULK_CONFIRM_THRESHOLD = 5

export const DEFAULT_BLOCKED_EXTENSIONS = Object.freeze([
  '.exe', '.bat', '.cmd', '.ps1', '.sh', '.scr',
  '.msi', '.dmg', '.pkg', '.js', '.vbs', '.jar',
  '.com', '.pif', '.hta', '.wsf', '.cpl',
])

export function resolveMailHome(customHome) {
  if (customHome) return path.resolve(customHome)
  if (process.env.WINKOO_MAIL_HOME) return path.resolve(process.env.WINKOO_MAIL_HOME)
  return path.join(os.homedir(), DEFAULT_HOME_DIR_NAME)
}

export function getMailPaths(home = resolveMailHome()) {
  const logsDir = path.join(home, 'logs')
  const downloadsDir = path.join(home, 'downloads')
  return {
    home,
    accountsFile: path.join(home, 'accounts.json'),
    permissionsFile: path.join(home, 'permissions.json'),
    templatesFile: path.join(home, 'templates.json'),
    vaultFile: path.join(home, 'vault.enc'),
    vaultKeyFile: path.join(home, 'vault.key'),
    sqliteIndexFile: path.join(home, 'index.sqlite'),
    jsonIndexFile: path.join(home, 'index.json'),
    logsDir,
    auditLogFile: path.join(logsDir, 'audit.jsonl'),
    downloadsDir,
  }
}

export const DEFAULT_GMAIL_CLIENT_ID = '1024822452601-q48esfpr2ovjrj3rpolecsrr7pgf5e1o.apps.googleusercontent.com'

export function getOAuthClientDefaults(provider) {
  if (provider === 'gmail') {
    return {
      clientId: process.env.WINKOO_MAIL_GMAIL_CLIENT_ID || DEFAULT_GMAIL_CLIENT_ID,
      clientSecret: process.env.WINKOO_MAIL_GMAIL_CLIENT_SECRET || '',
    }
  }
  if (provider === 'graph') {
    return {
      clientId: process.env.WINKOO_MAIL_MS_CLIENT_ID || '',
      clientSecret: process.env.WINKOO_MAIL_MS_CLIENT_SECRET || '',
      tenant: process.env.WINKOO_MAIL_MS_TENANT || 'common',
    }
  }
  return { clientId: '', clientSecret: '' }
}
