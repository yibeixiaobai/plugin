export const PROVIDER_PRESETS = Object.freeze([
  {
    id: 'gmail',
    label: 'Gmail / Google Workspace',
    domains: ['gmail.com', 'googlemail.com'],
    preferredAdapter: 'gmail',
    authModes: ['oauth2', 'password'],
    imap: { host: 'imap.gmail.com', port: 993, secure: true },
    smtp: { host: 'smtp.gmail.com', port: 465, secure: true },
    guide: {
      zh: '推荐使用 Google OAuth2 PKCE 授权；若使用 IMAP/SMTP，请先开启两步验证并生成 16 位「应用专用密码」。',
      en: 'Recommended: Google OAuth2 PKCE. For IMAP/SMTP, enable 2-Step Verification and create a 16-character App Password.',
    },
  },
  {
    id: 'outlook',
    label: 'Outlook / Hotmail / Microsoft 365',
    domains: ['outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'outlook.cn'],
    preferredAdapter: 'graph',
    authModes: ['oauth2', 'password'],
    imap: { host: 'outlook.office365.com', port: 993, secure: true },
    smtp: { host: 'smtp-mail.outlook.com', port: 587, secure: false, requireTLS: true },
    guide: {
      zh: '推荐使用 Microsoft Graph OAuth2 PKCE；企业 M365 若禁用基本认证必须使用 OAuth2。',
      en: 'Recommended: Microsoft Graph OAuth2 PKCE. M365 accounts with basic auth disabled require OAuth2.',
    },
  },
  {
    id: 'qq',
    label: 'QQ 邮箱',
    domains: ['qq.com', 'foxmail.com'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.qq.com', port: 993, secure: true },
    smtp: { host: 'smtp.qq.com', port: 465, secure: true },
    guide: {
      zh: '打开 QQ 邮箱 → 设置 → 账号 → 开启 IMAP/SMTP 服务 → 生成 16 位授权码（勿填 QQ 登录密码）。',
      en: 'QQ Mail → Settings → Account → Enable IMAP/SMTP → Generate a 16-char authorization code.',
    },
  },
  {
    id: '163',
    label: '网易 163 邮箱',
    domains: ['163.com'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.163.com', port: 993, secure: true },
    smtp: { host: 'smtp.163.com', port: 465, secure: true },
    guide: {
      zh: '打开网易邮箱 → 设置 → POP3/SMTP/IMAP → 开启 IMAP/SMTP 服务 → 新增客户端授权密码。',
      en: '163 Mail → Settings → POP3/SMTP/IMAP → Enable IMAP/SMTP → Create a client authorization password.',
    },
  },
  {
    id: '126',
    label: '网易 126 邮箱',
    domains: ['126.com'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.126.com', port: 993, secure: true },
    smtp: { host: 'smtp.126.com', port: 465, secure: true },
    guide: {
      zh: '打开 126 邮箱 → 设置 → POP3/SMTP/IMAP → 开启 IMAP/SMTP 服务 → 新增客户端授权密码。',
      en: '126 Mail → Settings → POP3/SMTP/IMAP → Enable IMAP/SMTP → Create a client authorization password.',
    },
  },
  {
    id: 'yeah',
    label: '网易 Yeah 邮箱',
    domains: ['yeah.net'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.yeah.net', port: 993, secure: true },
    smtp: { host: 'smtp.yeah.net', port: 465, secure: true },
    guide: {
      zh: '打开 Yeah 邮箱 → 设置 → POP3/SMTP/IMAP → 开启服务并获取授权密码。',
      en: 'Yeah Mail → Settings → POP3/SMTP/IMAP → Enable IMAP/SMTP and generate an authorization code.',
    },
  },
  {
    id: 'icloud',
    label: 'Apple iCloud 邮箱',
    domains: ['icloud.com', 'me.com', 'mac.com'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.mail.me.com', port: 993, secure: true },
    smtp: { host: 'smtp.mail.me.com', port: 587, secure: false, requireTLS: true },
    guide: {
      zh: '登录 account.apple.com → 登录与安全 → App 专用密码 → 生成后粘贴到此处。',
      en: 'Visit account.apple.com → Sign-In and Security → App-Specific Passwords → Generate and paste here.',
    },
  },
  {
    id: 'fastmail',
    label: 'Fastmail',
    domains: ['fastmail.com', 'fastmail.fm'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.fastmail.com', port: 993, secure: true },
    smtp: { host: 'smtp.fastmail.com', port: 465, secure: true },
    guide: {
      zh: 'Fastmail Settings → Privacy & Security → Integrations → App Passwords 创建邮件专用密码。',
      en: 'Fastmail Settings → Privacy & Security → Integrations → App Passwords.',
    },
  },
  {
    id: 'feishu',
    label: '飞书邮箱 (Lark)',
    domains: ['feishu.cn'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.feishu.cn', port: 993, secure: true },
    smtp: { host: 'smtp.feishu.cn', port: 465, secure: true },
    guide: {
      zh: '飞书邮箱 → 设置 → 第三方邮箱客户端登录 → 生成专用密码。',
      en: 'Feishu Mail → Settings → Third-party client login → Generate a dedicated password.',
    },
  },
  {
    id: 'wecom',
    label: '企业微信邮箱 (腾讯企业邮)',
    domains: ['exmail.qq.com'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.exmail.qq.com', port: 993, secure: true },
    smtp: { host: 'smtp.exmail.qq.com', port: 465, secure: true },
    guide: {
      zh: '企业微信邮箱 → 设置 → 客户端设置 → 生成客户端专用密码（若开启安全登录必填专用密码）。',
      en: 'WeCom Mail → Settings → Client Settings → Generate a client-specific password.',
    },
  },
  {
    id: 'aliyun',
    label: '阿里云邮箱',
    domains: ['aliyun.com'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.aliyun.com', port: 993, secure: true },
    smtp: { host: 'smtp.aliyun.com', port: 465, secure: true },
    guide: {
      zh: '阿里云邮箱 → 设置 → 账户与安全 → 开启 IMAP/SMTP 并生成第三方客户端密码。',
      en: 'Aliyun Mail → Settings → Account & Security → Enable IMAP/SMTP.',
    },
  },
  {
    id: 'yahoo',
    label: 'Yahoo Mail',
    domains: ['yahoo.com', 'yahoo.co.jp', 'ymail.com'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.mail.yahoo.com', port: 993, secure: true },
    smtp: { host: 'smtp.mail.yahoo.com', port: 465, secure: true },
    guide: {
      zh: 'Yahoo Account Security → Generate app password。',
      en: 'Yahoo Account Security → Generate app password.',
    },
  },
  {
    id: 'zoho',
    label: 'Zoho Mail',
    domains: ['zoho.com', 'zohomail.com', 'zoho.com.cn'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.zoho.com', port: 993, secure: true },
    smtp: { host: 'smtp.zoho.com', port: 465, secure: true },
    guide: {
      zh: 'Zoho Mail → Settings → Mail Accounts → IMAP Access 勾选启用，如开启 MFA 请生成应用密码。',
      en: 'Zoho Mail → Settings → Mail Accounts → Enable IMAP Access (use an App Password if MFA is on).',
    },
  },
  {
    id: 'sina',
    label: '新浪邮箱',
    domains: ['sina.com', 'sina.cn'],
    preferredAdapter: 'imap-smtp',
    authModes: ['password'],
    imap: { host: 'imap.sina.com', port: 993, secure: true },
    smtp: { host: 'smtp.sina.com', port: 465, secure: true },
    guide: {
      zh: '新浪邮箱 → 设置 → 客户端 pop/imap/smtp → 开启服务并生成授权码。',
      en: 'Sina Mail → Settings → Client POP/IMAP/SMTP → Enable service and generate an authorization code.',
    },
  },
  {
    id: 'custom',
    label: '自定义 IMAP / SMTP',
    domains: [],
    preferredAdapter: 'imap-smtp',
    authModes: ['password', 'oauth2'],
    imap: { host: '', port: 993, secure: true },
    smtp: { host: '', port: 465, secure: true },
    guide: {
      zh: '请填写你的企业或自建邮箱的 IMAP/SMTP 服务器地址、端口与加密方式。',
      en: 'Enter the IMAP/SMTP host, port, and TLS settings for your custom mail server.',
    },
  },
])

export function getPresetById(id) {
  return PROVIDER_PRESETS.find(p => p.id === id) || PROVIDER_PRESETS.find(p => p.id === 'custom')
}

export function detectPresetByEmail(email = '') {
  const normalized = String(email).trim().toLowerCase()
  const atIdx = normalized.lastIndexOf('@')
  if (atIdx === -1) return getPresetById('custom')
  const domain = normalized.slice(atIdx + 1)
  const matched = PROVIDER_PRESETS.find(p => p.domains.includes(domain))
  return matched || getPresetById('custom')
}
