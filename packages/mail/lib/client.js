window.__ModuleLoader__.load({
  id: '@winkoo-market/mail',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const jsx = require('react/jsx-runtime')
    const React = require('react')
    const { SettingsPage, SettingsPageHeader } = require('@winkoo/client-ui-primitives')

    const SETTINGS_NS = 'mail-mcp'
    const LOCALE_NS = 'settings.mail'
    const inject = ['slots', 'configForms', 'remote', 'remote.connectorAccounts']

    const FEATURED_PROVIDERS = [
      { id: 'gmail', label: 'Gmail', color: '#EA4335', authMode: 'oauth2', oauthLoginLabel: '使用 Google 账号登录', helpUrl: 'https://myaccount.google.com/apppasswords', guide: '推荐直接登录 Google 账号；若改用应用专用密码，开启两步验证后生成 16 位密码填入。', host: 'imap.gmail.com', port: 993, smtpHost: 'smtp.gmail.com', smtpPort: 465 },
      { id: 'outlook', label: 'Outlook', color: '#0078D4', authMode: 'oauth2', oauthLoginLabel: '使用 Microsoft 账号登录', helpUrl: 'https://account.microsoft.com/security', guide: '推荐直接登录 Microsoft 账号；也可在微软账号安全性中创建应用密码。', host: 'outlook.office365.com', port: 993, smtpHost: 'smtp-mail.outlook.com', smtpPort: 587 },
      { id: 'qq', label: 'QQ 邮箱', color: '#12B7F5', authMode: 'password', helpUrl: 'https://mail.qq.com/', guide: 'QQ 邮箱 → 设置 → 账号 → 开启收发服务，生成 16 位授权码填入。', host: 'imap.qq.com', port: 993, smtpHost: 'smtp.qq.com', smtpPort: 465 },
      { id: '163', label: '163 邮箱', color: '#D43C33', authMode: 'password', helpUrl: 'https://mail.163.com/', guide: '网易邮箱 → 设置 → 客户端服务 → 新增授权密码填入。', host: 'imap.163.com', port: 993, smtpHost: 'smtp.163.com', smtpPort: 465 },
      { id: '126', label: '126 邮箱', color: '#00A870', authMode: 'password', helpUrl: 'https://mail.126.com/', guide: '126 邮箱 → 设置 → 客户端服务 → 新增授权密码填入。', host: 'imap.126.com', port: 993, smtpHost: 'smtp.126.com', smtpPort: 465 },
      { id: 'icloud', label: 'iCloud', color: '#3478F6', authMode: 'password', helpUrl: 'https://account.apple.com/account/manage', guide: '前往 Apple 账号 → 登录与安全 → 生成「App 专用密码」填入。', host: 'imap.mail.me.com', port: 993, smtpHost: 'smtp.mail.me.com', smtpPort: 587 },
      { id: 'feishu', label: '飞书邮箱', color: '#3370FF', authMode: 'password', helpUrl: 'https://mail.feishu.cn/', guide: '飞书邮箱 → 设置 → 第三方客户端登录 → 生成专用密码填入。', host: 'imap.feishu.cn', port: 993, smtpHost: 'smtp.feishu.cn', smtpPort: 465 },
      { id: 'wecom', label: '企业微信', color: '#2B6CB0', authMode: 'password', helpUrl: 'https://exmail.qq.com/', guide: '企业微信邮箱 → 设置 → 客户端设置 → 生成专用密码填入。', host: 'imap.exmail.qq.com', port: 993, smtpHost: 'smtp.exmail.qq.com', smtpPort: 465 },
      { id: 'aliyun', label: '阿里云', color: '#FF6A00', authMode: 'password', helpUrl: 'https://mail.aliyun.com/', guide: '阿里云邮箱 → 设置 → 账户与安全 → 生成客户端密码填入。', host: 'imap.aliyun.com', port: 993, smtpHost: 'smtp.aliyun.com', smtpPort: 465 },
      { id: 'custom', label: '其他邮箱', color: '#64748B', authMode: 'password', helpUrl: '', guide: '输入邮箱地址和密码，并在下方「高级设置」中填写服务器信息。', host: '', port: 993, smtpHost: '', smtpPort: 465 },
    ]

    const PERMISSION_GROUPS = [
      {
        id: 'read',
        title: '读取权限',
        items: [
          { key: 'search', label: '查看邮件列表和摘要' },
          { key: 'read', label: '读取邮件正文' },
          { key: 'readAttachments', label: '查看附件信息' },
          { key: 'downloadAttachments', label: '下载附件到本地' },
        ],
      },
      {
        id: 'write',
        title: '写入和删除权限',
        items: [
          { key: 'draft', label: '邮件草稿' },
          { key: 'send', label: '发邮件' },
          { key: 'reply', label: '回复邮件' },
          { key: 'forward', label: '转发邮件' },
          { key: 'unsubscribe', label: '退订邮件' },
          { key: 'trash', label: '将邮件移入或移出垃圾箱' },
          { key: 'permanentDelete', label: '永久删除邮件' },
          { key: 'importMail', label: '导入邮件' },
        ],
      },
      {
        id: 'organize',
        title: '整理与规则',
        items: [
          { key: 'markFlags', label: '标记为已读或未读' },
          { key: 'archive', label: '归档邮件' },
          { key: 'move', label: '移动邮件' },
          { key: 'manageLabels', label: '管理标签' },
          { key: 'manageFolders', label: '管理文件夹' },
          { key: 'manageRules', label: '自动过滤规则' },
        ],
      },
      {
        id: 'background',
        title: '后台与安全操作',
        items: [
          { key: 'backgroundSync', label: '后台同步' },
          { key: 'export', label: '导出邮件' },
          { key: 'manageContacts', label: '管理联系人' },
        ],
      },
    ]

    const DEFAULT_PERMS = {
      search: 'allow',
      read: 'allow',
      readAttachments: 'allow',
      downloadAttachments: 'ask',
      draft: 'allow',
      send: 'ask',
      reply: 'ask',
      forward: 'ask',
      unsubscribe: 'ask',
      trash: 'ungranted',
      permanentDelete: 'ungranted',
      importMail: 'ungranted',
      markFlags: 'ungranted',
      archive: 'ungranted',
      move: 'ungranted',
      manageLabels: 'ungranted',
      manageFolders: 'ungranted',
      manageRules: 'ungranted',
      backgroundSync: 'allow',
      export: 'ungranted',
      manageContacts: 'ungranted',
    }

    const OAUTH_SCOPES = {
      gmail: {
        manageLabels: 'gmail.labels',
        manageFolders: 'gmail.labels',
        manageRules: 'gmail.settings.basic',
        importMail: 'gmail.insert',
        trash: 'gmail.modify',
        permanentDelete: 'gmail.modify',
      },
      outlook: {
        manageRules: 'Mail.ReadWrite',
        manageFolders: 'Mail.ReadWrite',
        trash: 'Mail.ReadWrite',
      },
    }

    function createEmptyState() {
      return {
        accounts: [],
        permissions: {},
        safety: {
          pauseWrites: false,
          hideSecrets: true,
          cacheHeaders: true,
        },
      }
    }

    function loadLocalFallback() {
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('winkoo.mail.settings.v2') : null
        if (!raw) return createEmptyState()
        const parsed = JSON.parse(raw)
        return {
          accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
          permissions: parsed.permissions && typeof parsed.permissions === 'object' ? parsed.permissions : {},
          safety: { ...createEmptyState().safety, ...(parsed.safety || {}) },
        }
      } catch {
        return createEmptyState()
      }
    }

    function saveLocalFallback(next) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('winkoo.mail.settings.v2', JSON.stringify(next))
        }
      } catch {
        // ignore storage quota errors
      }
    }

    function MailIcon(props) {
      const size = props?.size || 16
      return jsx.jsxs('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.9,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        children: [
          jsx.jsx('rect', { x: 3, y: 5, width: 18, height: 14, rx: 2.5 }),
          jsx.jsx('path', { d: 'm3.5 7 8.5 6 8.5-6' }),
        ],
      })
    }

    function createMailSettingsSection(ctx) {
      return function MailSettingsSection() {
        const [data, setData] = React.useState(loadLocalFallback)
        const [activeId, setActiveId] = React.useState(() => (loadLocalFallback().accounts[0]?.id || null))
        const [showAdd, setShowAdd] = React.useState(false)
        const [selectedProvider, setSelectedProvider] = React.useState(FEATURED_PROVIDERS[2])
        const [emailInput, setEmailInput] = React.useState('')
        const [secretInput, setSecretInput] = React.useState('')
        const [showAdvanced, setShowAdvanced] = React.useState(false)
        const [usePasswordFallback, setUsePasswordFallback] = React.useState(false)
        const [advHost, setAdvHost] = React.useState('')
        const [advPort, setAdvPort] = React.useState('993')
        const [notice, setNotice] = React.useState('')

        const formRef = React.useMemo(() => {
          try {
            return ctx.configForms?.get?.(SETTINGS_NS) || null
          } catch {
            return null
          }
        }, [])

        const persist = React.useCallback((next) => {
          setData(next)
          saveLocalFallback(next)
          try {
            if (formRef && typeof formRef.set === 'function') {
              formRef.set('mailState', next)
            }
          } catch {
            // Host config may be read-only in some deployments
          }
        }, [formRef])

        const showToast = (msg) => {
          setNotice(msg)
          setTimeout(() => setNotice(prev => (prev === msg ? '' : prev)), 2600)
        }

        const activeAccount = data.accounts.find(a => a.id === activeId) || data.accounts[0] || null
        const currentPerms = activeAccount
          ? { ...DEFAULT_PERMS, ...(data.permissions[activeAccount.id] || {}) }
          : { ...DEFAULT_PERMS }

        const handlePickProvider = (p) => {
          setSelectedProvider(p)
          setUsePasswordFallback(false)
          setAdvHost(p.host || '')
          setAdvPort(String(p.port || 993))
        }

        const handleOAuthLogin = async () => {
          if (selectedProvider.id === 'gmail') {
            try {
              const connectorRemote = ctx.remote?.connectorAccounts
                || ctx.get?.('remote.connectorAccounts')
                || ctx.get?.('remote')?.connectorAccounts
              if (connectorRemote && typeof connectorRemote.start === 'function') {
                await connectorRemote.start('mail:local', 'google-login')
                showToast('已打开 Google 登录授权页面，请在浏览器中完成确认')
                return
              }
              showToast('未检测到连接服务，请到「连接 → 邮件」点击 Google 登录授权')
              return
            } catch (err) {
              showToast(`启动 Google 登录失败：${err?.message || err}`)
              return
            }
          }
          const providerName = selectedProvider.id === 'gmail' ? 'Google' : 'Microsoft'
          showToast(`当前环境未启用 ${providerName} 一键登录，请点「改用应用专用密码」`)
        }

        const handleAddAccount = async () => {
          const email = emailInput.trim().toLowerCase()
          if (!email || !email.includes('@')) {
            showToast('请输入有效的邮箱地址')
            return
          }
          const id = email.replace(/[^a-z0-9]+/g, '-').slice(0, 32)
          const account = {
            id,
            email,
            providerId: selectedProvider.id,
            providerLabel: selectedProvider.label,
            authMode: selectedProvider.authMode,
            grantedScopes: selectedProvider.authMode === 'oauth2' ? ['read', 'draft', 'send'] : [],
            enabled: true,
            host: advHost || selectedProvider.host,
            port: Number(advPort || selectedProvider.port || 993),
          }

          if (secretInput.trim()) {
            try {
              const creds = ctx.get?.('remote')?.credentials || ctx.remote?.credentials
              if (creds && typeof creds.set === 'function') {
                await creds.set(`winkoo-mail/account/${id}`, secretInput.trim())
              }
            } catch {
              // Ignore if credentials bridge unavailable
            }
          }

          const next = {
            ...data,
            accounts: [...data.accounts.filter(a => a.id !== id), account],
            permissions: {
              ...data.permissions,
              [id]: { ...DEFAULT_PERMS },
            },
          }
          persist(next)
          setActiveId(id)
          setEmailInput('')
          setSecretInput('')
          setShowAdd(false)
          showToast(`已添加 ${email}`)
        }

        const handleRemoveAccount = (id) => {
          const remaining = data.accounts.filter(a => a.id !== id)
          const nextPerms = { ...data.permissions }
          delete nextPerms[id]
          persist({ ...data, accounts: remaining, permissions: nextPerms })
          setActiveId(remaining[0]?.id || null)
          showToast('已移除邮箱')
        }

        const handleSetPerm = (capKey, value) => {
          if (!activeAccount) return
          const nextPerms = {
            ...data.permissions,
            [activeAccount.id]: {
              ...currentPerms,
              [capKey]: value,
            },
          }
          persist({ ...data, permissions: nextPerms })
        }

        const handleAddPermission = (capKey) => {
          if (!activeAccount) return
          const neededScope = activeAccount.authMode === 'oauth2'
            ? OAUTH_SCOPES[activeAccount.providerId]?.[capKey]
            : null
          const granted = activeAccount.grantedScopes || []
          if (neededScope && !granted.includes(neededScope)) {
            const ok = typeof window !== 'undefined'
              ? window.confirm(`「${activeAccount.email}」需要先补充授权（${neededScope}）才能开启此功能。完成后将默认设为「请求」，是否继续模拟解锁？`)
              : true
            if (!ok) return
            const updatedAccounts = data.accounts.map(a => (
              a.id === activeAccount.id
                ? { ...a, grantedScopes: [...granted, neededScope] }
                : a
            ))
            persist({
              ...data,
              accounts: updatedAccounts,
              permissions: {
                ...data.permissions,
                [activeAccount.id]: { ...currentPerms, [capKey]: 'ask' },
              },
            })
            showToast('已补充授权并设为「请求」')
            return
          }
          handleSetPerm(capKey, 'ask')
          showToast('已添加，默认设为「请求」')
        }

        const handleToggleSafety = (key) => {
          persist({
            ...data,
            safety: { ...data.safety, [key]: !data.safety[key] },
          })
        }

        const pageContent = jsx.jsxs('div', {
          className: 'wm_root',
          children: [
            jsx.jsx(SettingsPageHeader, {
              title: '邮件',
              description: '管理你的邮箱账户与每项操作的访问权限。',
            }),

            notice ? jsx.jsx('div', { className: 'wm_toast', children: notice }) : null,

            // Account switcher bar
            jsx.jsxs('div', {
              className: 'wm_accounts_bar',
              children: [
                data.accounts.map(acct => jsx.jsx('button', {
                  type: 'button',
                  className: `wm_acct_pill ${activeAccount?.id === acct.id ? 'wm_acct_pill_active' : ''}`,
                  onClick: () => setActiveId(acct.id),
                  children: acct.email,
                }, acct.id)),
                jsx.jsx('button', {
                  type: 'button',
                  className: 'wm_add_btn',
                  onClick: () => setShowAdd(v => !v),
                  children: showAdd ? '收起' : '+ 添加邮箱',
                }),
                activeAccount ? jsx.jsx('button', {
                  type: 'button',
                  className: 'wm_remove_link',
                  onClick: () => handleRemoveAccount(activeAccount.id),
                  children: '移除当前邮箱',
                }) : null,
              ],
            }),

            // Add Email Wizard
            showAdd ? jsx.jsxs('div', {
              className: 'wm_group_card wm_add_panel',
              children: [
                jsx.jsx('div', { className: 'wm_panel_subtitle', children: '选择你的邮箱' }),
                jsx.jsx('div', {
                  className: 'wm_provider_grid',
                  children: FEATURED_PROVIDERS.map(p => jsx.jsxs('button', {
                    type: 'button',
                    className: `wm_provider_tile ${selectedProvider.id === p.id ? 'wm_provider_tile_active' : ''}`,
                    onClick: () => handlePickProvider(p),
                    children: [
                      jsx.jsx('span', { className: 'wm_provider_dot', style: { background: p.color } }),
                      jsx.jsx('span', { children: p.label }),
                    ],
                  }, p.id)),
                }),
                jsx.jsxs('div', {
                  className: 'wm_guide wm_guide_row',
                  children: [
                    jsx.jsx('span', { children: selectedProvider.guide }),
                    selectedProvider.helpUrl
                      ? jsx.jsx('a', {
                          className: 'wm_guide_link',
                          href: selectedProvider.helpUrl,
                          target: '_blank',
                          rel: 'noreferrer',
                          children: '去获取授权码 ↗',
                        })
                      : null,
                  ],
                }),
                jsx.jsxs('div', {
                  className: 'wm_form_grid',
                  children: [
                    jsx.jsxs('label', {
                      className: 'wm_field',
                      children: [
                        jsx.jsx('span', { children: '邮箱地址' }),
                        jsx.jsx('input', {
                          type: 'email',
                          className: 'wm_input',
                          placeholder: 'you@example.com',
                          value: emailInput,
                          onChange: e => setEmailInput(e.target.value),
                        }),
                      ],
                    }),
                    (selectedProvider.authMode !== 'oauth2' || usePasswordFallback)
                      ? jsx.jsxs('label', {
                          className: 'wm_field',
                          children: [
                            jsx.jsx('span', { children: '授权码 / 专用密码' }),
                            jsx.jsx('input', {
                              type: 'password',
                              className: 'wm_input',
                              placeholder: '安全保存，不会明文显示',
                              value: secretInput,
                              onChange: e => setSecretInput(e.target.value),
                            }),
                          ],
                        })
                      : null,
                  ],
                }),
                (selectedProvider.authMode === 'oauth2' && !usePasswordFallback)
                  ? jsx.jsxs('div', {
                      className: 'wm_oauth_actions',
                      children: [
                        jsx.jsx('button', {
                          type: 'button',
                          className: 'wm_primary_btn',
                          onClick: handleOAuthLogin,
                          children: selectedProvider.oauthLoginLabel || '登录并授权',
                        }),
                        jsx.jsx('button', {
                          type: 'button',
                          className: 'wm_text_btn',
                          onClick: () => setUsePasswordFallback(true),
                          children: '改用应用专用密码',
                        }),
                      ],
                    })
                  : null,
                jsx.jsxs('div', {
                  className: 'wm_adv_toggle',
                  children: [
                    jsx.jsx('button', {
                      type: 'button',
                      className: 'wm_text_btn',
                      onClick: () => setShowAdvanced(v => !v),
                      children: showAdvanced ? '隐藏高级设置' : '高级设置（可选）',
                    }),
                  ],
                }),
                showAdvanced ? jsx.jsxs('div', {
                  className: 'wm_form_grid',
                  children: [
                    jsx.jsxs('label', {
                      className: 'wm_field',
                      children: [
                        jsx.jsx('span', { children: '收信服务器地址' }),
                        jsx.jsx('input', {
                          className: 'wm_input',
                          value: advHost,
                          placeholder: selectedProvider.host || 'mail.example.com',
                          onChange: e => setAdvHost(e.target.value),
                        }),
                      ],
                    }),
                    jsx.jsxs('label', {
                      className: 'wm_field',
                      children: [
                        jsx.jsx('span', { children: '端口' }),
                        jsx.jsx('input', {
                          className: 'wm_input',
                          value: advPort,
                          onChange: e => setAdvPort(e.target.value),
                        }),
                      ],
                    }),
                  ],
                }) : null,
                jsx.jsx('div', {
                  className: 'wm_form_actions',
                  children: jsx.jsx('button', {
                    type: 'button',
                    className: 'wm_primary_btn',
                    onClick: handleAddAccount,
                    children: '添加邮箱',
                  }),
                }),
              ],
            }) : null,

            // 4 Permission Groups matching the screenshot UX
            PERMISSION_GROUPS.map(group => jsx.jsxs('div', {
              className: 'wm_group',
              children: [
                jsx.jsx('h3', { className: 'wm_group_title', children: group.title }),
                jsx.jsx('div', {
                  className: 'wm_group_card',
                  children: group.items.map(item => {
                    const state = currentPerms[item.key] || 'ungranted'
                    const isUngranted = state === 'ungranted'
                    return jsx.jsxs('div', {
                      className: `wm_row ${isUngranted ? 'wm_row_muted' : ''}`,
                      children: [
                        jsx.jsxs('div', {
                          className: 'wm_row_info',
                          children: [
                            jsx.jsx('div', { className: 'wm_row_label', children: item.label }),
                            isUngranted
                              ? jsx.jsx('div', { className: 'wm_row_sub', children: '需要获得更多访问权限' })
                              : null,
                          ],
                        }),
                        isUngranted
                          ? jsx.jsx('button', {
                              type: 'button',
                              className: 'wm_link_add',
                              disabled: !activeAccount,
                              onClick: () => handleAddPermission(item.key),
                              children: '添加',
                            })
                          : jsx.jsxs('select', {
                              className: 'wm_select',
                              disabled: !activeAccount,
                              value: state,
                              onChange: e => handleSetPerm(item.key, e.target.value),
                              children: [
                                jsx.jsx('option', { value: 'allow', children: '允许' }),
                                jsx.jsx('option', { value: 'ask', children: '请求' }),
                                jsx.jsx('option', { value: 'deny', children: '禁止' }),
                              ],
                            }),
                      ],
                    }, item.key)
                  }),
                }),
              ],
            }, group.id)),

            // Bottom simple Safety Protection card
            jsx.jsxs('div', {
              className: 'wm_group',
              children: [
                jsx.jsx('h3', { className: 'wm_group_title', children: '安全保护' }),
                jsx.jsxs('div', {
                  className: 'wm_group_card',
                  children: [
                    jsx.jsxs('div', {
                      className: 'wm_row',
                      children: [
                        jsx.jsxs('div', {
                          className: 'wm_row_info',
                          children: [
                            jsx.jsx('div', { className: 'wm_row_label', children: '暂停所有发送与修改' }),
                            jsx.jsx('div', { className: 'wm_row_sub', children: '开启后所有邮箱临时仅允许查看' }),
                          ],
                        }),
                        jsx.jsx('input', {
                          type: 'checkbox',
                          className: 'wm_switch',
                          checked: Boolean(data.safety.pauseWrites),
                          onChange: () => handleToggleSafety('pauseWrites'),
                        }),
                      ],
                    }),
                    jsx.jsxs('div', {
                      className: 'wm_row',
                      children: [
                        jsx.jsxs('div', {
                          className: 'wm_row_info',
                          children: [
                            jsx.jsx('div', { className: 'wm_row_label', children: '自动隐藏验证码和密码' }),
                            jsx.jsx('div', { className: 'wm_row_sub', children: '读取邮件内容时自动打码敏感信息' }),
                          ],
                        }),
                        jsx.jsx('input', {
                          type: 'checkbox',
                          className: 'wm_switch',
                          checked: Boolean(data.safety.hideSecrets),
                          onChange: () => handleToggleSafety('hideSecrets'),
                        }),
                      ],
                    }),
                    jsx.jsxs('div', {
                      className: 'wm_row',
                      children: [
                        jsx.jsxs('div', {
                          className: 'wm_row_info',
                          children: [
                            jsx.jsx('div', { className: 'wm_row_label', children: '本地保存邮件标题以加快搜索' }),
                            jsx.jsx('div', { className: 'wm_row_sub', children: '仅保存标题和摘要，不保存完整正文' }),
                          ],
                        }),
                        jsx.jsx('input', {
                          type: 'checkbox',
                          className: 'wm_switch',
                          checked: Boolean(data.safety.cacheHeaders),
                          onChange: () => handleToggleSafety('cacheHeaders'),
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        })

        return jsx.jsx(SettingsPage, { children: pageContent })
      }
    }

    function apply(ctx) {
      const MailSettingsSection = createMailSettingsSection(ctx)
      ctx.effect(
        () => ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'mail',
          order: 28,
          label: () => '邮件',
          locale: LOCALE_NS,
        }, MailSettingsSection)),
        'mail: settings section',
      )
      ctx.effect(
        () => ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: 'mail',
        }, MailIcon)),
        'mail: settings icon',
      )
      const settingsMeta = ctx.get?.('settingsMeta')
      if (settingsMeta && typeof settingsMeta.register === 'function') {
        ctx.effect(
          () => settingsMeta.register({
            id: 'mail',
            group: 'integrations',
            order: 28,
            keywords: () => ['邮件', '邮箱', 'Mail', 'Gmail', 'Outlook', 'QQ'],
          }),
          'mail: settings meta',
        )
      }
    }

    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
  meta: () => ({
    stylesheets: {
      'mail-settings.css': {
        text: () => `
.wm_root{display:flex;flex-direction:column;gap:18px;padding-bottom:28px}
.wm_toast{padding:9px 14px;border-radius:10px;background:var(--dsw-alias-bg-layer-3,rgba(15,23,42,.06));color:var(--dsw-alias-label-primary,#111827);font-size:13px}
.wm_accounts_bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.wm_acct_pill{border:.5px solid var(--dsw-alias-border-l2,#e5e7eb);background:var(--dsw-specific-settings-control-bg,#fff);color:var(--dsw-alias-label-primary,#111827);padding:7px 14px;border-radius:999px;font-size:13px;cursor:pointer}
.wm_acct_pill_active{border-color:var(--dsw-alias-link,#2563eb);background:rgba(37,99,235,.08);color:var(--dsw-alias-link,#2563eb);font-weight:500}
.wm_add_btn{border:.5px dashed var(--dsw-alias-border-l2,#cbd5e1);background:transparent;color:var(--dsw-alias-label-primary,#111827);padding:7px 14px;border-radius:999px;font-size:13px;cursor:pointer}
.wm_remove_link{margin-left:auto;border:0;background:transparent;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:12px;cursor:pointer}
.wm_group{display:flex;flex-direction:column;gap:8px}
.wm_group_title{margin:0;padding:0 4px;font-size:13px;font-weight:500;color:var(--dsw-alias-label-tertiary,#6b7280)}
.wm_group_card{background:var(--dsw-specific-settings-group-bg,#f5f5f5);border:.5px solid var(--dsw-alias-border-l2,rgba(0,0,0,.06));border-radius:var(--dsw-radius-lg,16px);padding:2px 18px;display:flex;flex-direction:column}
.wm_row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:15px 0;min-height:54px}
.wm_row+.wm_row{border-top:.5px solid var(--dsw-alias-border-l2,rgba(0,0,0,.07))}
.wm_row_info{display:flex;flex-direction:column;gap:2px;min-width:0}
.wm_row_label{font-size:14px;font-weight:400;color:var(--dsw-alias-label-primary,#111827);line-height:20px}
.wm_row_sub{font-size:12px;color:var(--dsw-alias-label-tertiary,#6b7280);line-height:17px}
.wm_row_muted .wm_row_label{color:var(--dsw-alias-label-tertiary,#6b7280)}
.wm_select{border:0;background:transparent;color:var(--dsw-alias-label-primary,#111827);font:inherit;font-size:14px;padding:4px 6px;border-radius:8px;cursor:pointer;text-align:right}
.wm_select:hover{background:rgba(0,0,0,.04)}
.wm_select:disabled{opacity:.5;cursor:default}
.wm_link_add{border:0;background:transparent;color:var(--dsw-alias-link,#2563eb);font:inherit;font-size:14px;font-weight:500;cursor:pointer;padding:4px 6px;border-radius:8px}
.wm_link_add:hover:not(:disabled){background:rgba(37,99,235,.08)}
.wm_link_add:disabled{opacity:.45;cursor:default}
.wm_switch{width:18px;height:18px;cursor:pointer;accent-color:var(--dsw-alias-link,#2563eb)}
.wm_add_panel{padding:16px 18px;gap:12px}
.wm_panel_subtitle{font-size:13px;font-weight:500;color:var(--dsw-alias-label-primary,#111827)}
.wm_provider_grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(108px,1fr));gap:8px}
.wm_provider_tile{display:flex;align-items:center;gap:7px;padding:9px 10px;border-radius:10px;border:.5px solid var(--dsw-alias-border-l2,#e2e8f0);background:var(--dsw-specific-settings-control-bg,#fff);color:var(--dsw-alias-label-primary,#111827);font-size:13px;cursor:pointer}
.wm_provider_tile_active{border-color:var(--dsw-alias-link,#2563eb);box-shadow:0 0 0 1px var(--dsw-alias-link,#2563eb)}
.wm_provider_dot{width:8px;height:8px;border-radius:999px;flex:none}
.wm_guide{font-size:12px;color:var(--dsw-alias-label-tertiary,#6b7280);background:rgba(0,0,0,.03);padding:8px 10px;border-radius:8px}
.wm_guide_row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.wm_guide_link{color:var(--dsw-alias-link,#2563eb);text-decoration:none;font-weight:500;white-space:nowrap}
.wm_guide_link:hover{text-decoration:underline}
.wm_oauth_actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.wm_form_grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
.wm_field{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dsw-alias-label-tertiary,#6b7280)}
.wm_input{padding:8px 10px;border-radius:8px;border:.5px solid var(--dsw-alias-border-l2,#cbd5e1);background:var(--dsw-specific-settings-control-bg,#fff);color:var(--dsw-alias-label-primary,#111827);font-size:13px}
.wm_adv_toggle{display:flex;justify-content:flex-start}
.wm_text_btn{border:0;background:transparent;color:var(--dsw-alias-link,#2563eb);font-size:12px;cursor:pointer;padding:0}
.wm_form_actions{display:flex;justify-content:flex-end}
.wm_primary_btn{border:0;background:var(--dsw-alias-link,#2563eb);color:#fff;padding:8px 16px;border-radius:9px;font-size:13px;font-weight:500;cursor:pointer}
        `,
      },
    },
  }),
})
