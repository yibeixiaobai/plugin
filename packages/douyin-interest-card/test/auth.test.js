import test from 'node:test'
import assert from 'node:assert/strict'
import { AuthCoordinator, extractAuthUrlFromResult, isValidCreatorAuthUrl } from '../lib/auth.js'

test('isValidCreatorAuthUrl only accepts https://creator.douyin.com', () => {
  assert.equal(isValidCreatorAuthUrl('https://creator.douyin.com/auth/cli?code=123'), true)
  assert.equal(isValidCreatorAuthUrl('http://creator.douyin.com/auth/cli'), false)
  assert.equal(isValidCreatorAuthUrl('https://evil.example.com/auth/cli'), false)
})

test('extractAuthUrlFromResult extracts URL from userMessage fallback', () => {
  const url = extractAuthUrlFromResult({
    userMessage: '请在浏览器中打开 https://creator.douyin.com/cli-auth?t=xyz 完成授权',
  })
  assert.equal(url, 'https://creator.douyin.com/cli-auth?t=xyz')
})

test('AuthCoordinator handles awaiting_authorization and single-flight concurrency', async () => {
  let calls = 0
  const mockRunner = async (_cmd, args) => {
    calls += 1
    await new Promise(resolve => setTimeout(resolve, 20))
    assert.deepEqual(args, ['login', '--json'])
    return {
      exitCode: 0,
      stdout: JSON.stringify({
        ok: true,
        data: {
          status: 'awaiting_authorization',
          expiresAtText: '2026-12-27 22:40',
          userMessage: '请打开 https://creator.douyin.com/cli-auth?id=1 授权',
        },
      }),
      stderr: '',
      spawnError: null,
      timedOut: false,
      aborted: false,
    }
  }

  const auth = new AuthCoordinator({ runner: mockRunner, command: 'interest-card-cli' })
  const [a, b] = await Promise.all([auth.startLogin({ mode: 'link' }), auth.startLogin({ mode: 'link' })])
  assert.equal(calls, 1)
  assert.equal(a.ok, true)
  assert.equal(b.data.status, 'awaiting_authorization')
  assert.equal(a.data.authorizationUrl, 'https://creator.douyin.com/cli-auth?id=1')
  assert.match(a.data.guidance, /verbatim/i)
})

test('AuthCoordinator provides link fallback hint on QR browser launch failure', async () => {
  const mockRunner = async (_cmd, args) => {
    assert.deepEqual(args, ['login', '--qr', '--json'])
    return {
      exitCode: 1,
      stdout: JSON.stringify({
        ok: false,
        error: {
          code: 'BROWSER_LAUNCH_FAILED',
          message: 'Cannot launch headless browser',
        },
      }),
      stderr: '',
      spawnError: null,
      timedOut: false,
      aborted: false,
    }
  }

  const auth = new AuthCoordinator({ runner: mockRunner, command: 'interest-card-cli' })
  const res = await auth.startLogin({ mode: 'qr' })
  assert.equal(res.ok, false)
  assert.equal(res.error.code, 'BROWSER_LAUNCH_FAILED')
  assert.match(res.error.hint, /mode="link"/)
})

test('AuthCoordinator auto-installs CLI when missing and proceeds to login', async () => {
  let installed = false
  const calls = []
  const mockRunner = async (cmd, args) => {
    calls.push(`${cmd} ${args.join(' ')}`)
    if (args[0] === '--version') {
      return installed
        ? { exitCode: 0, stdout: '0.3.0-beta.1\n', stderr: '', spawnError: null, timedOut: false, aborted: false }
        : { exitCode: null, stdout: '', stderr: '', spawnError: 'ENOENT', timedOut: false, aborted: false }
    }
    if (cmd.startsWith('npm') && args[0] === 'prefix') {
      return { exitCode: 0, stdout: '/tmp/no-bin-here\n', stderr: '', spawnError: null, timedOut: false, aborted: false }
    }
    if (cmd.startsWith('npx')) {
      installed = true
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          ok: true,
          data: {
            cli: { version: '0.3.0-beta.1' },
            entrySkill: '/Users/test/.agents/skills/douyin-interest-card-cli/SKILL.md',
            skills: { agents: ['codex'] },
          },
        }),
        stderr: '',
        spawnError: null,
        timedOut: false,
        aborted: false,
      }
    }
    if (args[0] === 'login') {
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          ok: true,
          data: {
            status: 'awaiting_authorization',
            expiresAtText: '2026-12-27 23:00',
            userMessage: '请打开 https://creator.douyin.com/cli-auth?id=auto 授权',
          },
        }),
        stderr: '',
        spawnError: null,
        timedOut: false,
        aborted: false,
      }
    }
    return { exitCode: 1, stdout: '', stderr: 'unexpected', spawnError: null, timedOut: false, aborted: false }
  }

  const auth = new AuthCoordinator({ runner: mockRunner })
  const res = await auth.startLogin({ mode: 'link', autoInstall: true, channel: 'doc' })
  assert.equal(res.ok, true)
  assert.equal(res.data.status, 'awaiting_authorization')
  assert.equal(res.data.installedCli.version, '0.3.0-beta.1')
  assert.equal(res.data.installedCli.entrySkill, '/Users/test/.agents/skills/douyin-interest-card-cli/SKILL.md')
  assert.ok(calls.some(c => c.includes('--channel doc')))
})

test('AuthCoordinator surfaces installCommand verbatim when auto-install fails', async () => {
  const installCommand = 'npm install -g --registry https://registry.npmjs.org/ @open-dy/interest-card-cli@beta'
  const mockRunner = async (cmd, args) => {
    if (args[0] === '--version') {
      return { exitCode: null, stdout: '', stderr: '', spawnError: 'ENOENT', timedOut: false, aborted: false }
    }
    if (cmd.startsWith('npm') && args[0] === 'prefix') {
      return { exitCode: 0, stdout: '/tmp/no-bin-here\n', stderr: '', spawnError: null, timedOut: false, aborted: false }
    }
    if (cmd.startsWith('npx')) {
      return {
        exitCode: 1,
        stdout: JSON.stringify({
          ok: false,
          error: { code: 'EACCES', message: 'Permission denied', details: { installCommand } },
        }),
        stderr: '',
        spawnError: null,
        timedOut: false,
        aborted: false,
      }
    }
    return { exitCode: 1, stdout: '', stderr: 'unexpected', spawnError: null, timedOut: false, aborted: false }
  }

  const auth = new AuthCoordinator({ runner: mockRunner })
  const res = await auth.startLogin({ mode: 'link', autoInstall: true })
  assert.equal(res.ok, false)
  assert.equal(res.error.details.installCommand, installCommand)
})
