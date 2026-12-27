import test from 'node:test'
import assert from 'node:assert/strict'
import { buildInstallArgs, installInterestCardCli } from '../lib/installer.js'
import { OFFICIAL_REGISTRY } from '../lib/config.js'
import { buildSpawnInvocation, extractJsonObject, quoteCmdArg, sanitizeOutput } from '../lib/cli.js'

test('buildInstallArgs includes official dual registries and default channel doc', () => {
  const args = buildInstallArgs()
  assert.ok(args.includes('--registry'))
  assert.ok(args.includes(OFFICIAL_REGISTRY))
  assert.ok(args.includes(`--@open-dy:registry=${OFFICIAL_REGISTRY}`))
  assert.ok(args.includes('--skip-login'))
  assert.ok(args.includes('--json'))
  const idx = args.indexOf('--channel')
  assert.notEqual(idx, -1)
  assert.equal(args[idx + 1], 'doc')
})

test('buildInstallArgs omits --channel when explicitly empty', () => {
  const args = buildInstallArgs({ channel: '' })
  assert.equal(args.includes('--channel'), false)
})

test('installInterestCardCli preserves error.details.installCommand verbatim', async () => {
  const installCommand = 'npm install -g --registry https://registry.npmjs.org/ @open-dy/interest-card-cli@beta'
  const mockRunner = async () => ({
    exitCode: 1,
    stdout: JSON.stringify({
      ok: false,
      error: {
        code: 'EACCES',
        message: 'Permission denied',
        details: { installCommand },
      },
    }),
    stderr: '',
    spawnError: null,
    timedOut: false,
    aborted: false,
  })

  const res = await installInterestCardCli({ runner: mockRunner, channel: 'doc' })
  assert.equal(res.ok, false)
  assert.equal(res.error.details.installCommand, installCommand)
  assert.match(res.error.hint, /installCommand/i)
})

test('installInterestCardCli handles npm warning lines before JSON output', async () => {
  const mockRunner = async () => ({
    exitCode: 0,
    stdout: 'npm warn deprecated foo@1.0.0\n{"ok":true,"data":{"cli":{"version":"0.2.0-beta.1"},"entrySkill":"/Users/test/.agents/skills/douyin-interest-card-cli/SKILL.md"}}',
    stderr: '',
    spawnError: null,
    timedOut: false,
    aborted: false,
  })
  const res = await installInterestCardCli({ runner: mockRunner })
  assert.equal(res.ok, true)
  assert.equal(res.data.cli.version, '0.2.0-beta.1')
})

test('extractJsonObject and sanitizeOutput handle noisy logs and secrets', () => {
  const parsed = extractJsonObject('warn line\n{"ok":true,"data":{"n":1}}\n')
  assert.deepEqual(parsed, { ok: true, data: { n: 1 } })
  const cleaned = sanitizeOutput('Cookie: sessionid=secret123\nhttps://x.test?access_token=abc&ok=1')
  assert.equal(cleaned.includes('secret123'), false)
  assert.equal(cleaned.includes('abc'), false)
})

test('buildSpawnInvocation avoids Windows EINVAL for .cmd shims', () => {
  const npmInv = buildSpawnInvocation('npx.cmd', ['-y', '--registry', 'https://registry.npmjs.org/', 'pkg'], {
    platform: 'win32',
    execPath: 'C:\\Program Files\\nodejs\\node.exe',
    checkExists: p => p.endsWith('npx-cli.js'),
  })
  assert.equal(npmInv.command, 'C:\\Program Files\\nodejs\\node.exe')
  assert.match(npmInv.args[0], /npx-cli\.js$/)
  assert.equal(npmInv.windowsVerbatimArguments, false)

  const shimInv = buildSpawnInvocation('C:\\Users\\demo\\AppData\\Roaming\\npm\\interest-card-cli.cmd', ['login', '--json'], {
    platform: 'win32',
    comspec: 'C:\\Windows\\System32\\cmd.exe',
    checkExists: () => false,
  })
  assert.equal(shimInv.command, 'C:\\Windows\\System32\\cmd.exe')
  assert.equal(shimInv.args[0], '/d')
  assert.equal(shimInv.args[1], '/s')
  assert.equal(shimInv.args[2], '/c')
  assert.equal(shimInv.windowsVerbatimArguments, true)

  const electronInv = buildSpawnInvocation('npx.cmd', ['-y', 'pkg'], {
    platform: 'win32',
    isElectron: true,
    comspec: 'C:\\Windows\\System32\\cmd.exe',
    execPath: 'C:\\Apps\\Winkoo.exe',
    checkExists: () => true,
  })
  assert.equal(electronInv.command, 'C:\\Windows\\System32\\cmd.exe')
  assert.equal(electronInv.windowsVerbatimArguments, true)
  assert.throws(() => quoteCmdArg('bad\narg'))
})
