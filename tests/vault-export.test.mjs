import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { after, mock, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'

const directory = await mkdtemp(join(tmpdir(), 'navigation-vault-export-'))
const output = join(directory, 'route.mjs')
const bundle = await build({
  entryPoints: ['functions/api/vault/export.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'browser',
  target: 'es2020'
})
await writeFile(output, bundle.outputFiles[0].contents)
const { onRequest } = await import(pathToFileURL(output).href)
after(() => rm(directory, { recursive: true, force: true }))

const password = 'test-only-main-passphrase'
const passwordHeader = (value) => Buffer.from(value, 'utf8').toString('base64')
function createVerifier(value) {
  const salt = randomBytes(16)
  const digest = pbkdf2Sync(value.trim(), salt, 160000, 32, 'sha256')
  return `pbkdf2-sha256$160000$${salt.toString('base64')}$${digest.toString('base64')}`
}
const verifier = createVerifier(password)
const payloads = [
  { type: 'account', accountKind: 'normal', title: '账号', username: 'fixture-user', password: 'fixture-secret', note: '备注\n第二行', source: { system: 'myapp', type: 'ACCOUNT', id: 'fixture:1' }, hiddenField: { retained: true } },
  { type: 'account', accountKind: 'gpt', title: 'GPT', username: 'fixture-gpt', password: 'gpt-secret', status: 'ACTIVE' },
  { type: 'note', description: '笔记', detail: '完整正文\n第二行', summary: '', contentFormat: 'MARKDOWN', importance: 'HIGH', privateNote: false },
  { type: 'settings', visibleTabs: ['account'], accountCategories: ['测试', '空分类'] }
]

async function encrypt(payload, index, passphrase = password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 160000, hash: 'SHA-256' }, baseKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload)))
  return {
    id: index + 1,
    salt: Buffer.from(salt).toString('base64'),
    iv: Buffer.from(iv).toString('base64'),
    ciphertext: Buffer.from(ciphertext).toString('base64'),
    created_at: '2026-12-01 10:00:00',
    updated_at: `2026-12-03 10:00:0${index}`
  }
}

const fixtures = await Promise.all(payloads.map((payload, index) => encrypt(payload, index)))

function database(t, entries = fixtures) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  sqlite.exec(`CREATE TABLE password_vault_entries (
    id INTEGER PRIMARY KEY, salt TEXT, iv TEXT, ciphertext TEXT, created_at TEXT, updated_at TEXT
  )`)
  const insert = sqlite.prepare('INSERT INTO password_vault_entries VALUES (?, ?, ?, ?, ?, ?)')
  for (const entry of entries) insert.run(entry.id, entry.salt, entry.iv, entry.ciphertext, entry.created_at, entry.updated_at)
  const db = {
    prepares: 0,
    vaultReads: 0,
    prepare(sql) {
      db.prepares += 1
      if (/SELECT .*FROM password_vault_entries/i.test(sql)) db.vaultReads += 1
      let values = []
      const statement = {
        bind(...parameters) { values = parameters; return statement },
        async run() { return sqlite.prepare(sql).run(...values) },
        async first() { return sqlite.prepare(sql).get(...values) || null },
        async all() { return { results: sqlite.prepare(sql).all(...values) } }
      }
      return statement
    }
  }
  return db
}

async function request(db, options = {}) {
  const headers = { 'X-Vault-Password': passwordHeader(options.password ?? password), ...options.headers }
  const method = options.method || 'POST'
  const response = await onRequest({
    request: new Request('https://example.com/api/vault/export', { method, headers, ...(options.body ? { body: options.body } : {}) }),
    env: { DB: db, VAULT_MASTER_PASSWORD_VERIFIER: verifier, ...options.env }
  })
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  return { response, data: await response.json() }
}

test('未配置校验值和 GET 不能访问数据库；无效配置返回 503', async (t) => {
  const db = database(t)
  assert.equal((await request(db, { env: { VAULT_MASTER_PASSWORD_VERIFIER: '' } })).response.status, 503)
  const result = await request(db, { method: 'GET' })
  assert.equal(result.response.status, 405)
  assert.equal(result.response.headers.get('Allow'), 'POST')
  assert.equal(db.prepares, 0)
  for (const value of ['invalid', verifier.replace('$160000$', '$999999$'), verifier.replace(/\$[^$]+$/, '$AAAA')]) {
    assert.equal((await request(db, { env: { VAULT_MASTER_PASSWORD_VERIFIER: value } })).response.status, 503)
  }
  assert.equal(db.vaultReads, 0)
})

test('主密码不匹配时返回 401，在读取或解密记录前终止', async (t) => {
  const db = database(t)
  const decrypt = mock.method(crypto.subtle, 'decrypt', () => { throw new Error('Must not decrypt') })
  t.after(() => decrypt.mock.restore())
  const { response, data } = await request(db, { password: 'wrong-passphrase' })
  assert.equal(response.status, 401)
  assert.equal(data.code, 'MASTER_PASSWORD_INVALID')
  assert.equal(data.entries, undefined)
  assert.equal(db.vaultReads, 0)
  assert.equal(decrypt.mock.callCount(), 0)
})

test('正确主密码返回与下载文件相同的完整原始字段，数据库保持密文', async (t) => {
  const db = database(t)
  const { response, data } = await request(db, { password: `  ${password}  ` })
  assert.equal(response.status, 200)
  assert.deepEqual(Object.keys(data), ['schemaVersion', 'exportedAt', 'entries'])
  assert.equal(data.schemaVersion, 1)
  assert.ok(Number.isFinite(Date.parse(data.exportedAt)))
  assert.deepEqual(data.entries, payloads.map((payload, index) => ({
    ...payload, id: fixtures[index].id, created_at: fixtures[index].created_at, updated_at: fixtures[index].updated_at
  })).reverse())
  assert.ok(!JSON.stringify(data).includes(password))
  assert.deepEqual((await db.prepare('SELECT * FROM password_vault_entries ORDER BY id').all()).results.map((entry) => entry.ciphertext), fixtures.map((entry) => entry.ciphertext))
})

test('密码验证通过但后续密文损坏或非对象载荷时，不返回部分明文', async (t) => {
  const corruptPayload = await encrypt(null, 10)
  const cases = [
    [[{ ...fixtures[0], ciphertext: 'AAAA' }, ...fixtures.slice(1)], {}],
    [[corruptPayload], {}]
  ]
  for (const [entries, options] of cases) {
    const { response, data } = await request(database(t, entries), options)
    assert.equal(response.status, 422)
    assert.equal(data.code, 'DECRYPTION_FAILED')
    assert.equal(data.entries, undefined)
    assert.ok(!JSON.stringify(data).includes('fixture-secret'))
  }
})

test('原生 PBKDF2 拒绝 160000 次迭代时仍能解密现有浏览器密文', async (t) => {
  const stub = mock.method(crypto.subtle, 'deriveBits', () => {
    throw new DOMException('PBKDF2 iteration limit', 'NotSupportedError')
  })
  t.after(() => stub.mock.restore())
  const { response, data } = await request(database(t, [fixtures[0]]))
  assert.equal(response.status, 200)
  assert.deepEqual(data.entries[0], { ...payloads[0], id: fixtures[0].id, created_at: fixtures[0].created_at, updated_at: fixtures[0].updated_at })
  assert.equal(stub.mock.callCount(), 2)
})

test('缺失、无效编码或空白密码头返回 400，请求体密码不能替代请求头', async (t) => {
  for (const value of ['', '!!', 'AB==', '/w==', passwordHeader('  '), 'A'.repeat(8196)]) {
    const db = database(t)
    const result = await request(db, {
      headers: { 'X-Vault-Password': value },
      body: JSON.stringify({ masterPassword: password })
    })
    assert.equal(result.response.status, 400)
    assert.equal(db.vaultReads, 0)
  }
})

test('空库仍先验证主密码，正确密码返回空快照', async (t) => {
  const db = database(t, [])
  assert.equal((await request(db, { password: 'wrong-passphrase' })).response.status, 401)
  assert.equal(db.vaultReads, 0)
  const { response, data } = await request(db)
  assert.equal(response.status, 200)
  assert.deepEqual(data.entries, [])
})

test('中文、空格和特殊字符的密码可从头部解码并验证', async (t) => {
  const unicodePassword = '中文主密码 % +/ 测试'
  const entry = await encrypt(payloads[0], 0, unicodePassword)
  const { response, data } = await request(database(t, [entry]), {
    password: unicodePassword,
    env: { VAULT_MASTER_PASSWORD_VERIFIER: createVerifier(unicodePassword) }
  })
  assert.equal(response.status, 200)
  assert.equal(data.entries[0].username, 'fixture-user')
})

test('所有请求均受 IP 限流，超限后返回 Retry-After', async (t) => {
  const db = database(t)
  for (let index = 0; index < 10; index += 1) {
    assert.equal((await request(db, { headers: { 'X-Vault-Password': '' } })).response.status, 400)
  }
  const blocked = await request(db)
  assert.equal(blocked.response.status, 429)
  assert.ok(Number(blocked.response.headers.get('Retry-After')) > 0)
})

test('本地生成脚本输出的校验值可直接用于接口，不输出主密码', async (t) => {
  const generated = spawnSync(process.execPath, ['scripts/create-vault-password-verifier.mjs'], { input: password, encoding: 'utf8' })
  assert.equal(generated.status, 0)
  assert.equal(generated.stderr, '')
  assert.ok(!generated.stdout.includes(password))
  const { response } = await request(database(t, []), { env: { VAULT_MASTER_PASSWORD_VERIFIER: generated.stdout.trim() } })
  assert.equal(response.status, 200)
})
