import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { getBridgePaths } from '../lib/config.js'
import { createRequest, ERROR_CODES } from '../lib/protocol.js'
import { AdaptiveTransport, FileIpcTransport } from '../lib/transport/index.js'

async function makeTempPaths() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ae-bridge-test-'))
  return { dir, paths: getBridgePaths(dir) }
}

function startMockIpcWorker(paths, handler) {
  let stopped = false
  const timer = setInterval(async () => {
    if (stopped) return
    try {
      const files = await readdir(paths.requestsDir)
      for (const file of files) {
        if (!file.startsWith('req_') || !file.endsWith('.json')) continue
        const reqPath = path.join(paths.requestsDir, file)
        const raw = await readFile(reqPath, 'utf8')
        await rm(reqPath, { force: true })
        const req = JSON.parse(raw)
        const res = handler(req)
        const resPath = path.join(paths.responsesDir, `res_${req.id}.json`)
        await writeFile(resPath, JSON.stringify(res), 'utf8')
      }
    } catch {
      // Directory may not exist yet
    }
  }, 20)
  return () => {
    stopped = true
    clearInterval(timer)
  }
}

test('FileIpcTransport completes round-trip atomically', async () => {
  const { dir, paths } = await makeTempPaths()
  const stop = startMockIpcWorker(paths, req => ({ ok: true, id: req.id, data: { echo: req.action } }))
  try {
    const ipc = new FileIpcTransport({ paths, pollMs: 15 })
    const res = await ipc.send(createRequest('ping_ae', {}, { timeoutMs: 2000 }))
    assert.equal(res.ok, true)
    assert.equal(res.transport, 'ipc')
    assert.equal(res.data.echo, 'ping_ae')
  } finally {
    stop()
    await rm(dir, { recursive: true, force: true })
  }
})

test('FileIpcTransport times out cleanly and cleans request file', async () => {
  const { dir, paths } = await makeTempPaths()
  try {
    const ipc = new FileIpcTransport({ paths, pollMs: 15 })
    await assert.rejects(
      () => ipc.send(createRequest('ping_ae', {}, { timeoutMs: 80 })),
      err => err.code === ERROR_CODES.TIMEOUT,
    )
    const remaining = await readdir(paths.requestsDir)
    assert.equal(remaining.length, 0)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('AdaptiveTransport prefers healthy CEP and falls back to File IPC when offline', async () => {
  const { dir, paths } = await makeTempPaths()
  const stopIpc = startMockIpcWorker(paths, req => ({ ok: true, id: req.id, data: { via: 'ipc-mock' } }))

  const token = 'test-secret-token'
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json')
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.statusCode = 401
      res.end(JSON.stringify({ ok: false }))
      return
    }
    if (req.url === '/health') {
      res.end(JSON.stringify({ ok: true, transport: 'cep' }))
      return
    }
    if (req.url === '/execute') {
      let body = ''
      req.on('data', chunk => { body += chunk })
      req.on('end', () => {
        const parsed = JSON.parse(body)
        res.end(JSON.stringify({ ok: true, id: parsed.id, data: { via: 'cep-mock' } }))
      })
      return
    }
    res.statusCode = 404
    res.end('{}')
  })

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  await writeFile(paths.cepEndpointFile, JSON.stringify({ host: '127.0.0.1', port, token }))

  try {
    const transport = new AdaptiveTransport({ paths, mode: 'auto', ipcOptions: { pollMs: 15 } })

    const res1 = await transport.send(createRequest('ping_ae', {}, { timeoutMs: 2000 }))
    assert.equal(res1.transport, 'cep')
    assert.equal(res1.data.via, 'cep-mock')

    // Close CEP server and ensure seamless fallback to File IPC
    await new Promise(resolve => server.close(resolve))
    const res2 = await transport.send(createRequest('ping_ae', {}, { timeoutMs: 2000 }))
    assert.equal(res2.transport, 'ipc')
    assert.equal(res2.data.via, 'ipc-mock')
  } finally {
    stopIpc()
    await rm(dir, { recursive: true, force: true })
  }
})
