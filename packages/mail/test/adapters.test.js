import test from 'node:test'
import assert from 'node:assert/strict'
import { GmailAdapter } from '../lib/adapters/gmail.js'
import { GraphAdapter } from '../lib/adapters/graph.js'

test('GmailAdapter normalizes profile, folders, and message body via mock fetch', async () => {
  const mockFetch = async (url) => {
    if (url.endsWith('/profile')) {
      return { ok: true, status: 200, json: async () => ({ emailAddress: 'alice@gmail.com', messagesTotal: 42 }) }
    }
    if (url.endsWith('/labels')) {
      return { ok: true, status: 200, json: async () => ({ labels: [{ id: 'INBOX', name: 'INBOX', type: 'system', messagesUnread: 3, messagesTotal: 42 }] }) }
    }
    if (url.includes('/messages/m1')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'm1',
          threadId: 't1',
          labelIds: ['INBOX', 'UNREAD'],
          snippet: 'Hello world',
          payload: {
            mimeType: 'text/plain',
            headers: [
              { name: 'Subject', value: 'Welcome' },
              { name: 'From', value: 'sender@example.com' },
              { name: 'To', value: 'alice@gmail.com' },
            ],
            body: { data: Buffer.from('Body content').toString('base64url') },
          },
        }),
      }
    }
    return { ok: true, status: 204, json: async () => null }
  }

  const adapter = new GmailAdapter({
    account: { id: 'g1', email: 'alice@gmail.com', adapter: 'gmail' },
    getSecret: async () => ({ accessToken: 'tok-123' }),
    fetchImpl: mockFetch,
  })

  const conn = await adapter.testConnection()
  assert.equal(conn.ok, true)
  assert.equal(conn.email, 'alice@gmail.com')

  const folders = await adapter.listFolders()
  assert.equal(folders[0].id, 'INBOX')

  const msg = await adapter.getMessage({ messageId: 'm1' })
  assert.equal(msg.subject, 'Welcome')
  assert.equal(msg.text, 'Body content')
  assert.equal(msg.unread, true)
})

test('GraphAdapter normalizes profile, folders, and message list via mock fetch', async () => {
  const mockFetch = async (url) => {
    if (url.includes('/me?$select=')) {
      return { ok: true, status: 200, json: async () => ({ mail: 'bob@outlook.com', displayName: 'Bob' }) }
    }
    if (url.includes('/messages?')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          value: [{
            id: 'gm1',
            conversationId: 'c1',
            subject: 'Quarterly Plan',
            from: { emailAddress: { address: 'boss@company.com' } },
            toRecipients: [{ emailAddress: { address: 'bob@outlook.com' } }],
            receivedDateTime: '2026-12-25T00:00:00Z',
            bodyPreview: 'See attached',
            isRead: false,
            hasAttachments: true,
          }],
        }),
      }
    }
    if (url.includes('/me/mailFolders')) {
      return { ok: true, status: 200, json: async () => ({ value: [{ id: 'f1', displayName: 'Inbox', unreadItemCount: 5, totalItemCount: 100 }] }) }
    }
    return { ok: true, status: 204, json: async () => ({}) }
  }

  const adapter = new GraphAdapter({
    account: { id: 'ms1', email: 'bob@outlook.com', adapter: 'graph' },
    getSecret: async () => ({ accessToken: 'ms-tok' }),
    fetchImpl: mockFetch,
  })

  const conn = await adapter.testConnection()
  assert.equal(conn.ok, true)
  assert.equal(conn.email, 'bob@outlook.com')

  const list = await adapter.listMessages({ folder: 'inbox', limit: 10 })
  assert.equal(list.items.length, 1)
  assert.equal(list.items[0].subject, 'Quarterly Plan')
  assert.equal(list.items[0].hasAttachments, true)
})
