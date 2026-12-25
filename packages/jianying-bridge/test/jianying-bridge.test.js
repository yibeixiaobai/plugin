import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { backupDraft, cloneTemplateDraft, listDrafts, readDraftSummary } from '../lib/runtime.js'
import { McpStdioServer } from '../lib/mcp-server.js'
import { listTools } from '../lib/tools.js'

test('listDrafts, readDraftSummary, backupDraft, and cloneTemplateDraft work offline', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'jianying-bridge-test-'))
  const draftsDir = path.join(root, 'drafts')
  const tplDir = path.join(draftsDir, 'TemplateA')
  await mkdir(tplDir, { recursive: true })
  await writeFile(path.join(tplDir, 'draft_content.json'), JSON.stringify({
    duration: 5_000_000,
    fps: 30,
    canvas_config: { width: 1080, height: 1920 },
    tracks: [{ type: 'video', segments: [{}] }],
    materials: { videos: [{}], audios: [], texts: [{ content: 'TITLE_PLACEHOLDER' }] },
  }), 'utf8')

  const listing = await listDrafts(draftsDir)
  assert.equal(listing.exists, true)
  assert.equal(listing.drafts.length, 1)
  assert.equal(listing.drafts[0].name, 'TemplateA')

  const summary = await readDraftSummary('TemplateA', draftsDir)
  assert.equal(summary.durationUs, 5_000_000)
  assert.equal(summary.trackCount, 1)
  assert.equal(summary.materialCounts.videos, 1)

  const backup = await backupDraft('TemplateA', draftsDir, { backupsDir: path.join(root, 'backups') })
  assert.ok(backup.backupPath.includes('TemplateA_'))

  const cloned = await cloneTemplateDraft({
    templateName: 'TemplateA',
    newName: 'Video01',
    draftsDir,
    replacements: { TITLE_PLACEHOLDER: 'Hello Jianying' },
  })
  assert.equal(cloned.replacedKeys, 1)
  const clonedJson = await readFile(path.join(draftsDir, 'Video01', 'draft_content.json'), 'utf8')
  assert.ok(clonedJson.includes('Hello Jianying'))
})

test('McpStdioServer handles initialize and tools/list', async () => {
  const server = new McpStdioServer()
  const init = await server.handleRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  assert.equal(init.result.serverInfo.name, '@winkoo-market/jianying-bridge')
  const list = await server.handleRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
  assert.equal(list.result.tools.length, listTools().length)
})
