import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { EncryptedFileVault, SecretVault } from '../lib/vault.js'
import { getMailPaths } from '../lib/config.js'

test('EncryptedFileVault encrypts, decrypts, deletes, and detects tampering', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'winkoo-mail-vault-'))
  try {
    const paths = getMailPaths(dir)
    const vault = new EncryptedFileVault(paths)
    await vault.set('acct-1', JSON.stringify({ pass: 'super-secret-code' }))

    const rawDisk = await readFile(paths.vaultFile, 'utf8')
    assert.ok(!rawDisk.includes('super-secret-code'), 'Secret must not appear in plaintext on disk')

    const got = await vault.get('acct-1')
    assert.equal(JSON.parse(got).pass, 'super-secret-code')

    // Tamper with ciphertext
    const env = JSON.parse(rawDisk)
    const tampered = Buffer.from(env.data, 'base64')
    tampered[0] ^= 0xff
    env.data = tampered.toString('base64')
    await writeFile(paths.vaultFile, JSON.stringify(env))

    await assert.rejects(() => vault.get('acct-1'), /Failed to decrypt vault/)

    // Clean delete test on fresh file
    await rm(paths.vaultFile, { force: true })
    await vault.set('acct-2', 'token-xyz')
    assert.equal(await vault.delete('acct-2'), true)
    assert.equal(await vault.get('acct-2'), null)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('SecretVault uses Winkoo credentials service when injected', async () => {
  const store = new Map()
  const mockCreds = {
    get: async k => store.get(k) ?? null,
    set: async (k, v) => { store.set(k, v) },
    unset: async k => { store.delete(k) },
  }
  const vault = new SecretVault({ credentialsService: mockCreds })
  assert.equal(await vault.getBackend(), 'winkoo')
  await vault.setSecret('ref-1', { accessToken: 'tok' })
  assert.deepEqual(await vault.getSecret('ref-1'), { accessToken: 'tok' })
  await vault.deleteSecret('ref-1')
  assert.equal(await vault.getSecret('ref-1'), null)
})
