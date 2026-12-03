export const VAULT_KDF_ITERATIONS = 160000

export interface EncryptedVaultEntry {
  id?: number
  salt: string
  iv: string
  ciphertext: string
  created_at?: string
  updated_at?: string
}

export function createVaultExport(entries: Record<string, unknown>[]) {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    entries
  }
}
