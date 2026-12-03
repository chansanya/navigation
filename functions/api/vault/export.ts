import { consumeRateLimit, getVaultEntries } from '../../db'
import { createErrorResponse, createRateLimitKey, createRateLimitResponse, HttpError } from '../../security'
import { decryptVaultEntry, readVaultPassword } from '../../services/vault-export'
import { createVaultExport } from '../../../shared/vault-export'

interface Env {
  DB: D1Database
}

const exportRateLimit = { limit: 10, windowMs: 60 * 1000, blockMs: 60 * 1000 }

async function handleExport(request: Request, env: Env) {
  if (request.method !== 'POST') {
    return Response.json({ success: false, error: '仅支持 POST 请求' }, { status: 405, headers: { Allow: 'POST' } })
  }

  const rateLimitKey = await createRateLimitKey('vault_export', request)
  const rateLimit = await consumeRateLimit(env.DB, rateLimitKey, exportRateLimit)
  if (!rateLimit.allowed) return createRateLimitResponse(rateLimit.retryAfterSeconds)

  const password = readVaultPassword(request.headers.get('X-Vault-Password'))
  const encryptedEntries = await getVaultEntries(env.DB)
  if (encryptedEntries.length === 0) throw new HttpError(409, '随身记录为空，无法验证主密码；请先保存至少一条记录')

  const entries: Record<string, unknown>[] = []
  try {
    entries.push(await decryptVaultEntry(encryptedEntries[0], password))
  } catch {
    return Response.json({ success: false, code: 'MASTER_PASSWORD_INVALID', error: '主密码不正确或验证记录无法解密' }, { status: 401 })
  }
  try {
    for (let index = 1; index < encryptedEntries.length; index += 1) {
      entries.push(await decryptVaultEntry(encryptedEntries[index], password))
    }
  } catch {
    return Response.json({ success: false, code: 'DECRYPTION_FAILED', error: '主密码验证通过，但部分记录无法解密' }, { status: 422 })
  }
  return Response.json(createVaultExport(entries))
}

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  let response: Response
  try {
    response = await handleExport(request, env)
  } catch (error) {
    response = createErrorResponse(error, '随身记录导出失败')
  }
  response.headers.set('Cache-Control', 'no-store')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  return response
}
