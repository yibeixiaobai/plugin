import test from 'node:test'
import assert from 'node:assert/strict'
import { PROVIDER_PRESETS, detectPresetByEmail } from '../lib/presets.js'

test('detectPresetByEmail matches major providers and falls back to custom', () => {
  assert.ok(PROVIDER_PRESETS.length >= 14)
  assert.equal(detectPresetByEmail('alice@gmail.com').id, 'gmail')
  assert.equal(detectPresetByEmail('alice@gmail.com').preferredAdapter, 'gmail')
  assert.equal(detectPresetByEmail('bob@outlook.com').id, 'outlook')
  assert.equal(detectPresetByEmail('bob@outlook.com').preferredAdapter, 'graph')
  assert.equal(detectPresetByEmail('12345@qq.com').id, 'qq')
  assert.equal(detectPresetByEmail('user@163.com').id, '163')
  assert.equal(detectPresetByEmail('user@icloud.com').id, 'icloud')
  assert.equal(detectPresetByEmail('user@fastmail.com').id, 'fastmail')
  assert.equal(detectPresetByEmail('user@feishu.cn').id, 'feishu')
  assert.equal(detectPresetByEmail('user@unknown-corp.local').id, 'custom')
  assert.ok(detectPresetByEmail('alice@gmail.com').helpUrl.startsWith('https://'))
  assert.ok(detectPresetByEmail('12345@qq.com').helpUrl.startsWith('https://'))
  assert.ok(detectPresetByEmail('alice@gmail.com').oauthLoginLabel?.zh.includes('Google'))
  assert.ok(detectPresetByEmail('bob@outlook.com').oauthLoginLabel?.zh.includes('Microsoft'))
})
