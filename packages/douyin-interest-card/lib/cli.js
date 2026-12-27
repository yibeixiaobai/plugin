import { spawn } from 'node:child_process'
import { access } from 'node:fs/promises'
import { constants as fsConstants, existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { CLI_BIN_NAME, MAX_OUTPUT_BYTES, TIMEOUTS_MS } from './config.js'

const isWindows = process.platform === 'win32'

export function binName(base) {
  if (!isWindows) return base
  if (base === 'npx' || base === 'npm' || base === CLI_BIN_NAME) {
    return `${base}.cmd`
  }
  return base
}

export function quoteCmdArg(arg) {
  const str = String(arg)
  if (/[\0\r\n]/.test(str)) {
    throw new Error('Command argument contains forbidden control characters.')
  }
  if (str === '') return '""'
  if (/^[A-Za-z0-9_./:=@+-]+$/.test(str)) return str
  // Escape cmd.exe special characters by wrapping in double quotes and escaping embedded quotes.
  return `"${str.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`
}

export function resolveBundledNpmScript(base, execPath = process.execPath, checkExists = existsSync, isElectron = Boolean(process.versions?.electron)) {
  if (isElectron) return null
  if (base !== 'npm' && base !== 'npx') return null
  const scriptName = `${base}-cli.js`
  const candidates = [
    join(dirname(execPath), 'node_modules', 'npm', 'bin', scriptName),
    join(dirname(execPath), '..', 'lib', 'node_modules', 'npm', 'bin', scriptName),
  ]
  for (const candidate of candidates) {
    if (checkExists(candidate)) return candidate
  }
  return null
}

export function buildSpawnInvocation(command, args, options = {}) {
  const platform = options.platform ?? process.platform
  if (platform !== 'win32' || !/\.(cmd|bat)$/i.test(command)) {
    return { command, args, windowsVerbatimArguments: false }
  }

  const base = basename(command).replace(/\.(cmd|bat)$/i, '').toLowerCase()
  const bundledScript = resolveBundledNpmScript(base, options.execPath, options.checkExists, options.isElectron)
  if (bundledScript) {
    return {
      command: options.execPath ?? process.execPath,
      args: [bundledScript, ...args],
      windowsVerbatimArguments: false,
    }
  }

  const comspec = options.comspec ?? process.env.COMSPEC ?? 'cmd.exe'
  const cmdLine = [quoteCmdArg(command), ...args.map(quoteCmdArg)].join(' ')
  return {
    command: comspec,
    args: ['/d', '/s', '/c', `"${cmdLine}"`],
    windowsVerbatimArguments: true,
  }
}

export function sanitizeOutput(text) {
  if (!text) return ''
  return String(text)
    .replace(/([?&](?:cookie|sessionid|passport_csrf_token|access_token)=)[^&\s"'<>]+/gi, '$1***')
    .replace(/(Set-Cookie|Cookie)\s*:\s*[^\r\n]+/gi, '$1: [REDACTED]')
}

export function appendWithCap(current, chunk, maxBytes = MAX_OUTPUT_BYTES) {
  const next = current + chunk
  if (Buffer.byteLength(next, 'utf8') <= maxBytes) return next
  return next.slice(-Math.floor(maxBytes / 2))
}

export function extractJsonObject(raw) {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  try {
    const direct = JSON.parse(trimmed)
    if (direct && typeof direct === 'object') return direct
  } catch {
    // Fall through to scanning for embedded JSON object (e.g. npm warnings before JSON).
  }

  const lines = trimmed.split(/\r?\n/)
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim()
    if (!line.startsWith('{') || !line.endsWith('}')) continue
    try {
      const parsed = JSON.parse(line)
      if (parsed && typeof parsed === 'object') return parsed
    } catch {
      // Keep scanning
    }
  }

  const firstBrace = trimmed.indexOf('{')
  const lastBrace = trimmed.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    let start = lastBrace
    while (start >= firstBrace) {
      start = trimmed.lastIndexOf('{', start)
      if (start === -1) break
      try {
        const parsed = JSON.parse(trimmed.slice(start, lastBrace + 1))
        if (parsed && typeof parsed === 'object' && 'ok' in parsed) return parsed
      } catch {
        // Try earlier brace
      }
      start -= 1
    }
  }
  return null
}

export function spawnCommand(command, args, options = {}) {
  const timeoutMs = options.timeoutMs ?? TIMEOUTS_MS.default
  const signal = options.signal

  return new Promise((resolve) => {
    let settled = false
    let stdout = ''
    let stderr = ''
    let timer

    const finish = (result) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      if (signal && onAbort) signal.removeEventListener('abort', onAbort)
      resolve(result)
    }

    let child
    let inv = { command, args, windowsVerbatimArguments: false }
    try {
      inv = buildSpawnInvocation(command, args)
      child = spawn(inv.command, inv.args, {
        cwd: options.cwd,
        env: options.env ? { ...process.env, ...options.env } : process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,
        windowsHide: true,
        ...(inv.windowsVerbatimArguments ? { windowsVerbatimArguments: true } : {}),
      })
    } catch (error) {
      finish({
        exitCode: null,
        stdout: '',
        stderr: sanitizeOutput(`${error?.message || String(error)} (cmd=${inv.command})`),
        spawnError: error?.code || 'SPAWN_ERROR',
        timedOut: false,
        aborted: false,
      })
      return
    }

    const onAbort = signal
      ? () => {
          child.kill('SIGTERM')
          setTimeout(() => {
            try { child.kill('SIGKILL') } catch {}
          }, 1500).unref?.()
          finish({
            exitCode: null,
            stdout: sanitizeOutput(stdout),
            stderr: sanitizeOutput(stderr),
            spawnError: null,
            timedOut: false,
            aborted: true,
          })
        }
      : null

    if (signal) {
      if (signal.aborted) {
        onAbort()
        return
      }
      signal.addEventListener('abort', onAbort, { once: true })
    }

    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        child.kill('SIGTERM')
        setTimeout(() => {
          try { child.kill('SIGKILL') } catch {}
        }, 1500).unref?.()
        finish({
          exitCode: null,
          stdout: sanitizeOutput(stdout),
          stderr: sanitizeOutput(stderr),
          spawnError: null,
          timedOut: true,
          aborted: false,
        })
      }, timeoutMs)
      timer.unref?.()
    }

    child.stdout?.on('data', (chunk) => {
      stdout = appendWithCap(stdout, chunk.toString('utf8'))
    })
    child.stderr?.on('data', (chunk) => {
      stderr = appendWithCap(stderr, chunk.toString('utf8'))
    })

    child.on('error', (error) => {
      finish({
        exitCode: null,
        stdout: sanitizeOutput(stdout),
        stderr: sanitizeOutput(stderr || error?.message || String(error)),
        spawnError: error?.code || 'SPAWN_ERROR',
        timedOut: false,
        aborted: false,
      })
    })

    child.on('close', (code) => {
      finish({
        exitCode: code,
        stdout: sanitizeOutput(stdout),
        stderr: sanitizeOutput(stderr),
        spawnError: null,
        timedOut: false,
        aborted: false,
      })
    })
  })
}

async function isExecutable(filePath) {
  try {
    await access(filePath, isWindows ? fsConstants.F_OK : fsConstants.X_OK)
    return true
  } catch {
    return false
  }
}

export async function resolveCliBinary(runner = spawnCommand) {
  const localName = binName(CLI_BIN_NAME)
  const pathCheck = await runner(localName, ['--version'], { timeoutMs: TIMEOUTS_MS.probe })
  if (!pathCheck.spawnError && pathCheck.exitCode === 0) {
    return {
      found: true,
      command: localName,
      version: (pathCheck.stdout || pathCheck.stderr || '').trim().split(/\r?\n/)[0] || null,
      source: 'path',
    }
  }

  const npmCheck = await runner(binName('npm'), ['prefix', '-g'], { timeoutMs: TIMEOUTS_MS.probe })
  if (!npmCheck.spawnError && npmCheck.exitCode === 0) {
    const prefix = npmCheck.stdout.trim().split(/\r?\n/).filter(Boolean).pop()
    if (prefix) {
      const candidate = isWindows
        ? join(prefix, localName)
        : join(prefix, 'bin', localName)
      if (await isExecutable(candidate)) {
        const verCheck = await runner(candidate, ['--version'], { timeoutMs: TIMEOUTS_MS.probe })
        return {
          found: true,
          command: candidate,
          version: (verCheck.stdout || verCheck.stderr || '').trim().split(/\r?\n/)[0] || null,
          source: 'npm-global-prefix',
        }
      }
    }
  }

  return {
    found: false,
    command: localName,
    version: null,
    source: null,
  }
}

export async function runCliJson(args, options = {}) {
  const runner = options.runner ?? spawnCommand
  const command = options.command ?? binName(CLI_BIN_NAME)
  const startedAt = Date.now()
  const finalArgs = args.includes('--json') ? args : [...args, '--json']

  const res = await runner(command, finalArgs, {
    timeoutMs: options.timeoutMs ?? TIMEOUTS_MS.default,
    cwd: options.cwd,
    env: options.env,
    signal: options.signal,
  })

  const durationMs = Date.now() - startedAt
  if (res.aborted) {
    return {
      ok: false,
      error: {
        code: 'CANCELLED',
        message: 'Command was cancelled.',
      },
      meta: { durationMs, command: finalArgs[0] || '' },
    }
  }
  if (res.timedOut) {
    return {
      ok: false,
      error: {
        code: 'TIMEOUT',
        message: `Command timed out after ${options.timeoutMs ?? TIMEOUTS_MS.default}ms.`,
      },
      meta: { durationMs, command: finalArgs[0] || '' },
    }
  }
  if (res.spawnError === 'ENOENT') {
    return {
      ok: false,
      error: {
        code: 'CLI_NOT_FOUND',
        message: `Could not find ${CLI_BIN_NAME}. Install it first using install_interest_card_cli.`,
      },
      meta: { durationMs, command: finalArgs[0] || '' },
    }
  }
  if (res.spawnError) {
    return {
      ok: false,
      error: {
        code: res.spawnError,
        message: res.stderr || `Failed to spawn ${command}.`,
      },
      meta: { durationMs, command: finalArgs[0] || '' },
    }
  }

  const parsed = extractJsonObject(res.stdout) || extractJsonObject(res.stderr)
  if (parsed && typeof parsed.ok === 'boolean') {
    return {
      ...parsed,
      meta: {
        ...(parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {}),
        durationMs,
        exitCode: res.exitCode,
      },
    }
  }

  return {
    ok: res.exitCode === 0,
    ...(res.exitCode === 0
      ? { data: { rawOutput: res.stdout.trim() } }
      : {
          error: {
            code: 'INVALID_JSON_OUTPUT',
            message: res.stderr.trim() || res.stdout.trim() || `CLI exited with code ${res.exitCode}.`,
          },
        }),
    meta: { durationMs, exitCode: res.exitCode },
  }
}
