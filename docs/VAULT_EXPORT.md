# 随身记录同步接口

`POST /api/vault/export` 提供只读全量明文快照，供 MyApp 或本地程序拉取留档。账号、密码、笔记、设置及原始扩展字段全部保留，与界面的明文 JSON 导出使用同一个结构生成函数。

## 启用与认证

客户端仅提供随身记录主密码，不需要 Token、管理 Cookie、隐私 Cookie 或新增环境变量。部署代码后即可使用。

服务端使用数据库按 `updated_at DESC, id DESC` 排序的首条密文验证主密码：AES-GCM 解密及完整性校验成功后，才继续解密其余记录。首条明文直接用于最终快照，不重复解密。数据库只存密文，服务端不额外保存密码或密码校验值。

请求头使用主密码 UTF-8 字节的标准 Base64 编码：

```http
POST /api/vault/export
Accept: application/json
X-Vault-Password: <主密码UTF-8字节的标准Base64>
```

无请求体。主密码只从 `X-Vault-Password` 读取，不支持请求体或 URL 参数。编码值上限为 8192 字符，必须使用包含所需填充符的标准 Base64；解码后按 UTF-8 解析并去除首尾空白，与网页解锁规则一致。Base64 只是传输编码，生产环境使用 HTTPS。

服务端执行顺序：按 IP 限流 → 解码密码头 → 读取密文 → 解密首条以验证主密码 → 解密其余记录 → 返回快照。首条无法解密时立即终止。

## 成功返回

HTTP `200`，结构与下载文件一致，不额外包裹 `success` 或 `data`：

```json
{
  "schemaVersion": 1,
  "exportedAt": "2026-12-03T07:00:00.000Z",
  "entries": [
    {
      "type": "note",
      "description": "示例笔记",
      "detail": "笔记正文",
      "id": 1,
      "created_at": "2026-12-01 10:00:00",
      "updated_at": "2026-12-03 10:00:00"
    }
  ]
}
```

`entries` 为数据库全部条目解密后的原始对象，包括 `account`、`note`、`settings`，不经过 MyApp 字段映射，不受搜索、Tab 或分类筛选影响。账号条目包含明文 `password`，设置条目包含 Tab 与账号分类，原有 `source`、扩展字段和时间保留。导出时间为 UTC；条目时间沿用数据库原值。

接收方可用“来源导航站 + 条目 `id`”作为幂等标识。该接口是全量快照，不提供双向写入、增量游标或删除事件。

## 失败返回

| HTTP 状态 | 含义 |
| --- | --- |
| `400` | 密码头缺失、为空、编码无效或超过 8192 字符 |
| `401` | 首条密文验证失败：主密码错误或该记录损坏，code 为 MASTER_PASSWORD_INVALID |
| `405` | 请求方法不是 POST（跨域预检由全局中间件处理） |
| `409` | 随身记录为空，无法验证主密码，请先保存至少一条记录 |
| `422` | 主密码已验证通过，但任一条密文、载荷无法解密解析 |
| `429` | 请求按 IP 限流：每分钟 10 次，超限后暂停 60 秒；遵守 Retry-After |
| `500` | 数据库或其他内部错误 |

密码校验失败示例（HTTP 401）：

```json
{
  "success": false,
  "code": "MASTER_PASSWORD_INVALID",
  "error": "主密码不正确或验证记录无法解密"
}
```

密码匹配但解密失败示例（HTTP 422）：

```json
{
  "success": false,
  "code": "DECRYPTION_FAILED",
  "error": "主密码验证通过，但部分记录无法解密"
}
```

任何条目失败都会使整个请求失败，不返回部分明文。现有存储没有独立的密码校验值，因此首条密文损坏与密码错误无法区分，都会返回 `401`。空库没有验证材料，返回 `409`，不会将任意密码当作验证成功。

## Node.js 接入

客户端直接使用用户输入的主密码：

```js
import { writeFile } from 'node:fs/promises'

async function exportVault(password) {
  if (!password?.trim()) throw new Error('请提供随身记录主密码')
  const response = await fetch('https://nav.10085.fun/api/vault/export', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'X-Vault-Password': Buffer.from(password.trim(), 'utf8').toString('base64')
    }
  })
  const snapshot = await response.json()
  if (!response.ok) throw new Error(snapshot.error || `HTTP ${response.status}`)
  await writeFile('vault.json', JSON.stringify(snapshot, null, 2), { mode: 0o600 })
  return snapshot
}
```

## 数据与运行时

数据库仍只保存 salt、IV 和密文；本接口在请求内临时接触主密码和明文，不将其写入数据库或应用日志。所有接口响应均设置 `Cache-Control: no-store`。客户端不要记录密码请求头或完整明文响应。调用方保存的 JSON 包含明文密码。

加密格式仍为 PBKDF2-SHA256（160000 次）和 AES-256-GCM；Cloudflare 原生 PBKDF2 拒绝该次数时使用 `@noble/hashes` 兼容派生，保持现有数据可读。全量解密需要逐条派生密钥，部署时应确保有足够 CPU 额度；免费方案的 CPU 限额不适合该计算量，数据较多时也应检查付费方案的配置限额。参考 [Cloudflare PBKDF2 限制说明](https://github.com/cloudflare/workerd/issues/1346) 与 [Workers 资源限制](https://developers.cloudflare.com/workers/platform/limits/)。

回归测试：`npm run test:vault-export`（Node.js 22.18+，使用内存 SQLite，不接触线上数据）。
