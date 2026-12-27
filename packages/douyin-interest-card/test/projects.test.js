import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createBlankInterestCard,
  formatProjectsMarkdown,
  listInterestCards,
  pullInterestCard,
  validatePullTargetDir,
} from '../lib/projects.js'
import { readEntrySkill } from '../lib/skill-reader.js'

test('formatProjectsMarkdown caps output and renders clickable markdown links', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({
    id: `card-${i + 1}`,
    name: `兴趣卡 ${i + 1}`,
    url: `https://creator.douyin.com/card/${i + 1}`,
    updatedAtText: '今天 10:00',
  }))
  const md = formatProjectsMarkdown(items, 10)
  const lines = md.split('\n')
  assert.equal(lines.length, 10)
  assert.equal(lines[0], '1. [兴趣卡 1](https://creator.douyin.com/card/1)（今天 10:00）')
  assert.equal(lines[9], '10. [兴趣卡 10](https://creator.douyin.com/card/10)（今天 10:00）')
})

test('listInterestCards handles empty list guidance', async () => {
  const mockRunner = async () => ({
    exitCode: 0,
    stdout: JSON.stringify({ ok: true, data: { projects: [] } }),
    stderr: '',
    spawnError: null,
    timedOut: false,
    aborted: false,
  })
  const res = await listInterestCards({ runner: mockRunner, command: 'interest-card-cli' })
  assert.equal(res.ok, true)
  assert.equal(res.data.isEmpty, true)
  assert.equal(res.data.markdownList, '')
})

test('validatePullTargetDir blocks path traversal and non-empty directories', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dy-card-test-'))
  try {
    const trav = await validatePullTargetDir('../escape', root)
    assert.equal(trav.ok, false)
    assert.equal(trav.code, 'PATH_TRAVERSAL_BLOCKED')

    const nonEmpty = join(root, 'existing')
    await mkdir(nonEmpty)
    await writeFile(join(nonEmpty, 'a.txt'), 'hi')
    const check = await validatePullTargetDir('existing', root)
    assert.equal(check.ok, false)
    assert.equal(check.code, 'TARGET_DIR_NOT_EMPTY')

    const pullRes = await pullInterestCard({
      id: 'valid-id-1',
      targetDir: 'existing',
      cwd: root,
      command: 'interest-card-cli',
    })
    assert.equal(pullRes.ok, false)
    assert.equal(pullRes.error.code, 'TARGET_DIR_NOT_EMPTY')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('createBlankInterestCard requires explicit confirmation', async () => {
  const blocked = await createBlankInterestCard({ confirmed: false, command: 'interest-card-cli' })
  assert.equal(blocked.ok, false)
  assert.equal(blocked.error.code, 'CONFIRMATION_REQUIRED')
})

test('readEntrySkill enforces allowed root and SKILL.md basename', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dy-skill-test-'))
  try {
    const skillDir = join(root, 'douyin-interest-card-cli')
    await mkdir(skillDir, { recursive: true })
    const skillFile = join(skillDir, 'SKILL.md')
    await writeFile(skillFile, '# Official Entry Skill\nHello')

    const okRes = await readEntrySkill({ entrySkillPath: skillFile, allowedRoots: [root] })
    assert.equal(okRes.ok, true)
    assert.match(okRes.data.content, /Official Entry Skill/)

    const badName = await readEntrySkill({ entrySkillPath: join(skillDir, 'OTHER.md'), allowedRoots: [root] })
    assert.equal(badName.ok, false)
    assert.equal(badName.error.code, 'INVALID_SKILL_PATH')

    const forbidden = await readEntrySkill({ entrySkillPath: skillFile, allowedRoots: [join(root, 'other')] })
    assert.equal(forbidden.ok, false)
    assert.equal(forbidden.error.code, 'SKILL_PATH_FORBIDDEN')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
