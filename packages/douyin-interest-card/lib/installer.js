import {
  CLI_PACKAGE_SPEC,
  OFFICIAL_REGISTRY,
  TIMEOUTS_MS,
  getNodeVersionInfo,
  resolveChannel,
} from './config.js'
import { binName, extractJsonObject, spawnCommand } from './cli.js'

export function buildInstallArgs(options = {}) {
  const channel = resolveChannel(options.channel)
  const args = [
    '-y',
    '--registry',
    OFFICIAL_REGISTRY,
    `--@open-dy:registry=${OFFICIAL_REGISTRY}`,
    CLI_PACKAGE_SPEC,
    'install',
    '--skip-login',
  ]
  if (channel) {
    args.push('--channel', channel)
  }
  args.push('--json')
  return args
}

export async function installInterestCardCli(options = {}) {
  const node = getNodeVersionInfo()
  if (!node.ok) {
    return {
      ok: false,
      error: {
        code: 'NODE_VERSION_TOO_LOW',
        message: `Node.js ${node.required} is required, but detected ${node.version}.`,
        hint: 'Please upgrade Node.js to 22 or newer and retry installation.',
      },
    }
  }

  const runner = options.runner ?? spawnCommand
  const args = buildInstallArgs({ channel: options.channel })
  const startedAt = Date.now()
  const res = await runner(binName('npx'), args, {
    timeoutMs: options.timeoutMs ?? TIMEOUTS_MS.install,
    signal: options.signal,
  })
  const durationMs = Date.now() - startedAt

  if (res.aborted) {
    return {
      ok: false,
      error: { code: 'CANCELLED', message: 'Installation was cancelled.' },
      meta: { durationMs },
    }
  }
  if (res.timedOut) {
    return {
      ok: false,
      error: {
        code: 'INSTALL_TIMEOUT',
        message: 'CLI installation timed out. Check network access to https://registry.npmjs.org/.',
      },
      meta: { durationMs },
    }
  }

  const parsed = extractJsonObject(res.stdout) || extractJsonObject(res.stderr)
  if (parsed && typeof parsed.ok === 'boolean') {
    if (!parsed.ok && parsed.error?.details?.installCommand) {
      return {
        ...parsed,
        error: {
          ...parsed.error,
          hint: 'Global install permission may be missing. Send error.details.installCommand verbatim to the user to run in their own terminal, then rerun install.',
        },
        meta: { durationMs, exitCode: res.exitCode, channel: resolveChannel(options.channel) },
      }
    }
    return {
      ...parsed,
      meta: { durationMs, exitCode: res.exitCode, channel: resolveChannel(options.channel) },
    }
  }

  return {
    ok: false,
    error: {
      code: res.spawnError || 'INSTALL_FAILED',
      message: res.stderr.trim() || res.stdout.trim() || `npx exited with code ${res.exitCode}.`,
      hint: 'Ensure https://registry.npmjs.org/ is reachable and retry.',
    },
    meta: { durationMs, exitCode: res.exitCode },
  }
}
