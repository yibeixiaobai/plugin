import { spawn } from 'node:child_process'
import { getFlavor, getPythonCommand } from './config.js'

export function setupDeps(options = {}) {
  const flavor = options.flavor ?? getFlavor()
  const python = options.python ?? getPythonCommand()
  const pkg = flavor === 'capcut' ? 'pyCapCut' : 'pyJianYingDraft'

  return new Promise((resolve) => {
    const child = spawn(python, ['-m', 'pip', 'install', '--upgrade', pkg], { stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', d => { stdout += d.toString('utf8') })
    child.stderr.on('data', d => { stderr += d.toString('utf8') })
    child.on('error', (err) => {
      resolve({ ok: false, package: pkg, error: err.message })
    })
    child.on('close', (code) => {
      resolve({
        ok: code === 0,
        package: pkg,
        exitCode: code,
        output: (stdout + '\n' + stderr).trim().slice(-1500),
      })
    })
  })
}
