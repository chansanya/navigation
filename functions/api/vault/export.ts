import { consumeRateLimit, getVaultEntries } from '../../db'
import { createErrorResponse, createRateLimitKey, createRateLimitResponse, HttpError } from '../../security'
import { decryptVaultExport, readVaultPassword, verifyVaultPassword } from '../../services/vault-export'

interface Env {
  DB: D1Database
  VAULT_MASTER_PASSWORD_VERIFIER?: string
}

const exportRateLimit = { limit: 10, windowMs: 60 * 1000, blockMs: 60 * 1000 }

async function handleExport(request: Request, env: Env) {
  if (request.method !== 'POST') {
    return Response.json({ success: false, error: '仅支持 POST 请求' }, { status: 405, headers: { Allow: 'POST' } })
  }

  const verifier = env.VAULT_MASTER_PASSWORD_VERIFIER || ''
  if (!verifier) throw new HttpError(503, '未配置主密码校验值')

  const rateLimitKey = await createRateLimitKey('vault_export', request)
  const rateLimit = await consumeRateLimit(env.DB, rateLimitKey, exportRateLimit)
  if (!rateLimit.allowed) return createRateLimitResponse(rateLimit.retryAfterSeconds)

  const password = readVaultPassword(request.headers.get('X-Vault-Password'))
  if (!await verifyVaultPassword(password, verifier)) {
    return Response.json({ success: false, code: 'MASTER_PASSWORD_INVALID', error: '主密码不正确' }, { status: 401 })
  }

  const encryptedEntries = await getVaultEntries(env.DB)
  let payload: Awaited<ReturnType<typeof decryptVaultExport>>
  try {
    payload = await decryptVaultExport(encryptedEntries, password)
  } catch {
    return Response.json({ success: false, code: 'DECRYPTION_FAILED', error: '主密码验证通过，但部分记录无法解密' }, { status: 422 })
  }
  return Response.json(payload)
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
