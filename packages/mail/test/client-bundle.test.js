import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const CLIENT_PATH = fileURLToPath(new URL('../lib/client.js', import.meta.url))
const ALLOWED_EXTERNALS = new Set([
  'react',
  'react/jsx-runtime',
  '@winkoo/client-ui-primitives',
])

test('client.js matches Winkoo __ModuleLoader__.load contract with zero jargon leaks', async () => {
  const source = await readFile(CLIENT_PATH, 'utf8')
  let loaded = null
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(mod) {
          loaded = mod
        },
      },
    },
  }
  vm.runInNewContext(source, sandbox)
  assert.ok(loaded, 'Expected window.__ModuleLoader__.load to be called')
  assert.equal(loaded.id, '@winkoo-market/mail')
  assert.equal(typeof loaded.factory, 'function')
  assert.equal(typeof loaded.meta, 'function')

  const requested = []
  const modExports = loaded.factory((spec) => {
    requested.push(spec)
    assert.ok(ALLOWED_EXTERNALS.has(spec), `Unexpected external module: ${spec}`)
    return {}
  })
  assert.equal(typeof modExports.apply, 'function')
  assert.ok(Array.isArray(modExports.inject))

  const meta = loaded.meta()
  assert.ok(meta.stylesheets['mail-settings.css'])

  // Ensure user-facing UI contains required Chinese labels and no engineering jargon
  for (const label of ['读取权限', '写入和删除权限', '整理与规则', '后台与安全操作', '需要获得更多访问权限', '允许', '请求', '禁止', '添加', '安全保护', '使用 Google 账号登录', '使用 Microsoft 账号登录', '去获取授权码']) {
    assert.ok(source.includes(label), `Missing expected UI label: ${label}`)
  }
  for (const jargon of ['imap-smtp', 'vaultBackend', 'index.sqlite', 'secretRef', 'Layer 1']) {
    assert.ok(!source.includes(jargon), `Found forbidden jargon in client UI: ${jargon}`)
  }
})
