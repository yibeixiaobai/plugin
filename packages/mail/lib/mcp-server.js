import readline from 'node:readline'
import { MailService } from './mail-service.js'
import { detectVaultBackend } from './vault.js'
import { normalizeError } from './protocol.js'

const SERVER_INFO = { name: 'winkoo-mail', version: '1.0.0' }

export function buildToolDefinitions() {
  return [
    {
      name: 'mail_list_accounts',
      description: 'List configured email accounts, protocol adapters, and active permission presets.',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'mail_get_account_permissions',
      description: 'Inspect the effective 3-layer permission policy for an account.',
      inputSchema: {
        type: 'object',
        properties: { accountId: { type: 'string' } },
        required: ['accountId'],
      },
    },
    {
      name: 'mail_doctor',
      description: 'Check mail environment, vault backend, index stats, and emergency lock status.',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'mail_list_folders',
      description: 'List folders or labels for an email account.',
      inputSchema: {
        type: 'object',
        properties: { accountId: { type: 'string' } },
      },
    },
    {
      name: 'mail_list_messages',
      description: 'List messages in a folder (snippets wrapped as untrusted email content).',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          limit: { type: 'number', default: 20 },
          query: { type: 'string' },
        },
      },
    },
    {
      name: 'mail_search_messages',
      description: 'Search messages within an account or across the local metadata index if accountId is omitted.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string' },
          query: { type: 'string' },
          limit: { type: 'number', default: 20 },
        },
        required: ['query'],
      },
    },
    {
      name: 'mail_get_message',
      description: 'Fetch a single email message body and attachment metadata (wrapped in untrusted_email_content).',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          messageId: { type: 'string' },
        },
        required: ['messageId'],
      },
    },
    {
      name: 'mail_get_thread',
      description: 'Fetch all messages in a conversation thread.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          threadId: { type: 'string' },
        },
        required: ['threadId'],
      },
    },
    {
      name: 'mail_get_attachment_info',
      description: 'List attachment metadata (filename, contentType, size) for a message.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          messageId: { type: 'string' },
        },
        required: ['messageId'],
      },
    },
    {
      name: 'mail_download_attachment',
      description: 'Download a safe email attachment to local storage (blocked executable extensions rejected).',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          messageId: { type: 'string' },
          attachmentId: { type: 'string' },
          filename: { type: 'string' },
          targetDir: { type: 'string' },
          sizeBytes: { type: 'number' },
        },
        required: ['messageId', 'attachmentId', 'filename'],
      },
    },
    {
      name: 'mail_list_drafts',
      description: 'List saved drafts for an account.',
      inputSchema: {
        type: 'object',
        properties: { accountId: { type: 'string' }, limit: { type: 'number', default: 20 } },
      },
    },
    {
      name: 'mail_create_draft',
      description: 'Create a new draft email (preferred default workflow).',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          to: { type: 'array', items: { type: 'string' } },
          cc: { type: 'array', items: { type: 'string' } },
          bcc: { type: 'array', items: { type: 'string' } },
          subject: { type: 'string' },
          text: { type: 'string' },
          html: { type: 'string' },
          threadId: { type: 'string' },
        },
        required: ['subject'],
      },
    },
    {
      name: 'mail_update_draft',
      description: 'Update an existing draft email.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          draftId: { type: 'string' },
          to: { type: 'array', items: { type: 'string' } },
          subject: { type: 'string' },
          text: { type: 'string' },
          html: { type: 'string' },
        },
        required: ['draftId'],
      },
    },
    {
      name: 'mail_delete_draft',
      description: 'Delete a draft email.',
      inputSchema: {
        type: 'object',
        properties: { accountId: { type: 'string' }, draftId: { type: 'string' } },
        required: ['draftId'],
      },
    },
    {
      name: 'mail_send_message',
      description: 'Send a new email. Requires send capability and explicit confirm: true when policy requires confirmation.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          to: { type: 'array', items: { type: 'string' } },
          cc: { type: 'array', items: { type: 'string' } },
          bcc: { type: 'array', items: { type: 'string' } },
          subject: { type: 'string' },
          text: { type: 'string' },
          html: { type: 'string' },
          confirm: { type: 'boolean' },
        },
        required: ['to', 'subject'],
      },
    },
    {
      name: 'mail_reply_message',
      description: 'Reply or reply-all to an email. Requires reply capability and confirm: true when policy requires confirmation.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          messageId: { type: 'string' },
          body: { type: 'string' },
          html: { type: 'string' },
          replyAll: { type: 'boolean', default: false },
          confirm: { type: 'boolean' },
        },
        required: ['messageId', 'body'],
      },
    },
    {
      name: 'mail_forward_message',
      description: 'Forward an email to recipients. Requires forward capability and confirm: true when policy requires confirmation.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          messageId: { type: 'string' },
          to: { type: 'array', items: { type: 'string' } },
          cc: { type: 'array', items: { type: 'string' } },
          body: { type: 'string' },
          includeAttachments: { type: 'boolean', default: false },
          confirm: { type: 'boolean' },
        },
        required: ['messageId', 'to'],
      },
    },
    {
      name: 'mail_set_flags',
      description: 'Mark messages as read/unread or starred/unstarred.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          messageIds: { type: 'array', items: { type: 'string' } },
          unread: { type: 'boolean' },
          starred: { type: 'boolean' },
        },
        required: ['messageIds'],
      },
    },
    {
      name: 'mail_move_messages',
      description: 'Move messages to a target folder.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          messageIds: { type: 'array', items: { type: 'string' } },
          targetFolder: { type: 'string' },
        },
        required: ['messageIds', 'targetFolder'],
      },
    },
    {
      name: 'mail_archive_messages',
      description: 'Archive messages.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          messageIds: { type: 'array', items: { type: 'string' } },
        },
        required: ['messageIds'],
      },
    },
    {
      name: 'mail_trash_messages',
      description: 'Move messages to Trash (recoverable).',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          messageIds: { type: 'array', items: { type: 'string' } },
        },
        required: ['messageIds'],
      },
    },
    {
      name: 'mail_delete_messages',
      description: 'Permanently delete messages (irreversible; requires permanentDelete capability and confirm: true).',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          messageIds: { type: 'array', items: { type: 'string' } },
          confirm: { type: 'boolean' },
        },
        required: ['messageIds'],
      },
    },
    {
      name: 'mail_manage_folder',
      description: 'Create, rename, or delete a folder/label.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          action: { type: 'string', enum: ['create', 'rename', 'delete'] },
          folderId: { type: 'string' },
          name: { type: 'string' },
        },
        required: ['action'],
      },
    },
    {
      name: 'mail_manage_rule',
      description: 'List, create, or delete server-side mail filters/rules.',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          action: { type: 'string', enum: ['list', 'create', 'delete'] },
          ruleId: { type: 'string' },
          criteria: { type: 'object' },
          ruleAction: { type: 'object' },
          confirm: { type: 'boolean' },
        },
        required: ['action'],
      },
    },
    {
      name: 'mail_unsubscribe',
      description: 'Extract List-Unsubscribe header for a message (requires unsubscribe capability and confirm: true).',
      inputSchema: {
        type: 'object',
        properties: {
          accountId: { type: 'string' },
          folder: { type: 'string', default: 'INBOX' },
          messageId: { type: 'string' },
          confirm: { type: 'boolean' },
        },
        required: ['messageId'],
      },
    },
    {
      name: 'mail_list_templates',
      description: 'List reusable email templates.',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'mail_save_template',
      description: 'Create or update a reusable email template.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          subject: { type: 'string' },
          body: { type: 'string' },
        },
        required: ['name'],
      },
    },
  ]
}

export class MailMcpServer {
  constructor(options = {}) {
    this.service = options.service || new MailService(options)
    this.tools = buildToolDefinitions()
  }

  async callTool(name, args = {}) {
    switch (name) {
      case 'mail_list_accounts': return this.service.listAccountsSummary()
      case 'mail_get_account_permissions': return this.service.permissions.getAccountPolicy(args.accountId)
      case 'mail_doctor': {
        const [summary, backend, indexStats] = await Promise.all([
          this.service.listAccountsSummary(),
          detectVaultBackend(),
          this.service.index.getStats(),
        ])
        return { nodeVersion: process.version, vaultBackend: backend, index: indexStats, ...summary }
      }
      case 'mail_list_folders': return this.service.listFolders(args, 'mcp')
      case 'mail_list_messages': return this.service.listMessages(args, 'mcp')
      case 'mail_search_messages': return this.service.searchMessages(args, 'mcp')
      case 'mail_get_message': return this.service.getMessage(args, 'mcp')
      case 'mail_get_thread': return this.service.getThread(args, 'mcp')
      case 'mail_get_attachment_info': return this.service.getAttachmentInfo(args, 'mcp')
      case 'mail_download_attachment': return this.service.downloadAttachment(args, 'mcp')
      case 'mail_list_drafts': return this.service.listDrafts(args, 'mcp')
      case 'mail_create_draft': return this.service.createDraft(args, 'mcp')
      case 'mail_update_draft': return this.service.updateDraft(args, 'mcp')
      case 'mail_delete_draft': return this.service.deleteDraft(args, 'mcp')
      case 'mail_send_message': return this.service.sendMessage(args, 'mcp')
      case 'mail_reply_message': return this.service.replyMessage(args, 'mcp')
      case 'mail_forward_message': return this.service.forwardMessage(args, 'mcp')
      case 'mail_set_flags': return this.service.setFlags(args, 'mcp')
      case 'mail_move_messages': return this.service.moveMessages(args, 'mcp')
      case 'mail_archive_messages': return this.service.archiveMessages(args, 'mcp')
      case 'mail_trash_messages': return this.service.trashMessages(args, 'mcp')
      case 'mail_delete_messages': return this.service.deleteMessages(args, 'mcp')
      case 'mail_manage_folder': return this.service.manageFolder(args, 'mcp')
      case 'mail_manage_rule': return this.service.manageRule(args, 'mcp')
      case 'mail_unsubscribe': return this.service.unsubscribe(args, 'mcp')
      case 'mail_list_templates': return this.service.listTemplates()
      case 'mail_save_template': return this.service.saveTemplate(args)
      default:
        throw new Error(`Unknown tool: ${name}`)
    }
  }

  async handleMessage(msg) {
    const { id, method, params } = msg || {}
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      }
    }
    if (method === 'notifications/initialized' || id === undefined) {
      return null
    }
    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} }
    }
    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: this.tools } }
    }
    if (method === 'tools/call') {
      const toolName = params?.name
      const toolArgs = params?.arguments || {}
      try {
        const result = await this.callTool(toolName, toolArgs)
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
            isError: false,
          },
        }
      } catch (rawErr) {
        const err = normalizeError(rawErr)
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(err.toJSON(), null, 2) }],
            isError: true,
          },
        }
      }
    }
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    }
  }

  startStdio() {
    const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
    rl.on('line', async (line) => {
      const trimmed = line.trim()
      if (!trimmed) return
      let msg
      try {
        msg = JSON.parse(trimmed)
      } catch {
        process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n')
        return
      }
      const response = await this.handleMessage(msg)
      if (response) {
        process.stdout.write(JSON.stringify(response) + '\n')
      }
    })
  }
}
