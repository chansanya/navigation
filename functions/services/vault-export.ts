import { pbkdf2Async } from '@noble/hashes/pbkdf2.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { VAULT_KDF_ITERATIONS, type EncryptedVaultEntry } from '../../shared/vault-export'
import { HttpError } from '../security'

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

function fromBase64(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0))
}

function canonicalBase64(value: string) {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('Invalid base64')
  }
  const binary = atob(value)
  if (btoa(binary) !== value) throw new Error('Invalid base64')
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

export function readVaultPassword(value: string | null) {
  if (!value || value.length > 8192) throw new HttpError(400, '请通过 X-Vault-Password 提供有效的主密码编码')
  let password: string
  try {
    password = decoder.decode(canonicalBase64(value)).trim()
  } catch {
    throw new HttpError(400, 'X-Vault-Password 必须为主密码 UTF-8 的标准 Base64 编码')
  }
  if (!password) throw new HttpError(400, '主密码不能为空')
  return password
}

async function deriveKeyBytes(password: string, salt: Uint8Array) {
  const passwordBytes = encoder.encode(password)
  try {
    const baseKey = await crypto.subtle.importKey('raw', toArrayBuffer(passwordBytes), 'PBKDF2', false, ['deriveBits'])
    try {
      return new Uint8Array(await crypto.subtle.deriveBits({
        name: 'PBKDF2',
        salt: toArrayBuffer(salt),
        iterations: VAULT_KDF_ITERATIONS,
        hash: 'SHA-256'
      }, baseKey, 256))
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'NotSupportedError') throw error
      // Workers 生产环境可能限制原生 PBKDF2 次数；保持与浏览器现有密文完全兼容。
      return await pbkdf2Async(sha256, passwordBytes, salt, { c: VAULT_KDF_ITERATIONS, dkLen: 32 })
    }
  } finally {
    passwordBytes.fill(0)
  }
}

async function deriveExportKey(password: string, salt: Uint8Array) {
  const keyBytes = await deriveKeyBytes(password, salt)
  try {
    return await crypto.subtle.importKey('raw', toArrayBuffer(keyBytes), 'AES-GCM', false, ['decrypt'])
  } finally {
    keyBytes.fill(0)
  }
}

export async function decryptVaultEntry(entry: EncryptedVaultEntry, password: string): Promise<Record<string, unknown>> {
  const salt = fromBase64(entry.salt)
  const iv = fromBase64(entry.iv)
  if (salt.length !== 16 || iv.length !== 12) throw new Error('Invalid encrypted entry')
  const key = await deriveExportKey(password, salt)
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toArrayBuffer(iv) }, key, toArrayBuffer(fromBase64(entry.ciphertext)))
  const payload: unknown = JSON.parse(decoder.decode(plaintext))
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Invalid vault payload')
  return {
    ...payload,
    id: entry.id,
    created_at: entry.created_at,
    updated_at: entry.updated_at
  }
}
