# 随身记录同步接口

`POST /api/vault/export` 提供只读全量明文快照，供 MyApp 或本地程序拉取留档。账号、密码、笔记、设置及原始扩展字段全部保留，与界面的明文 JSON 导出使用同一个结构生成函数。

## 启用与认证

客户端仅提供随身记录主密码，不需要 Token、管理 Cookie 或隐私 Cookie。服务端先验证主密码校验值，匹配后才读取和解密记录。

服务端配置 Pages secret `VAULT_MASTER_PASSWORD_VERIFIER`，保存加盐派生的不可逆校验值，不保存主密码原文。首次启用时，使用当前能正确解锁随身记录的主密码在本地生成：

```bash
read -r -s -p "随身记录主密码: " vault_password
printf '\n'
printf '%s' "$vault_password" | npm run --silent vault:verifier
unset vault_password
```

将输出的校验值填入下列命令的交互式输入，然后部署：

```bash
npx wrangler pages secret put VAULT_MASTER_PASSWORD_VERIFIER --project-name navigation
./release.sh --deploy
```

校验值格式为 `pbkdf2-sha256$160000$<16字节盐的Base64>$<32字节派生结果的Base64>`。未配置或格式无效时接口返回 `503`。修改主密码时需同步更新校验值；首次请求不会自动初始化校验值。

本地开发在 `.dev.vars` 配置同名变量。也可以通过 `./release.sh --set-env` 同步本地已配置的环境变量。

请求头使用主密码 UTF-8 字节的标准 Base64 编码：

```http
POST /api/vault/export
Accept: application/json
X-Vault-Password: <主密码UTF-8字节的标准Base64>
```

无请求体。主密码只从 `X-Vault-Password` 读取，不支持请求体或 URL 参数。编码值上限为 8192 字符，必须使用包含所需填充符的标准 Base64；解码后按 UTF-8 解析并去除首尾空白，与网页解锁规则一致。Base64 只是传输编码，生产环境使用 HTTPS。

服务端执行顺序：按 IP 限流 → 解码密码头 → 校验主密码 → 读取全部密文 → 逐条解密 → 返回快照。主密码不匹配时不会读取或尝试解密记录。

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
| `401` | 主密码与预存校验值不匹配，code 为 MASTER_PASSWORD_INVALID |
| `405` | 请求方法不是 POST（跨域预检由全局中间件处理） |
| `422` | 主密码已验证通过，但任一条密文、载荷无法解密解析 |
| `429` | 请求按 IP 限流：每分钟 10 次，超限后暂停 60 秒；遵守 Retry-After |
| `500` | 数据库或其他内部错误 |
| `503` | VAULT_MASTER_PASSWORD_VERIFIER 未配置或配置无效 |

密码校验失败示例（HTTP 401）：

```json
{
  "success": false,
  "code": "MASTER_PASSWORD_INVALID",
  "error": "主密码不正确"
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

任何条目失败都会使整个请求失败，不返回部分明文。空库仍先验证主密码；匹配后返回 HTTP `200` 和 `entries: []`。

## Node.js 接入

客户端从用户输入或自己的环境变量读取主密码；导航站服务端只配置不可逆校验值：

```js
import { writeFile } from 'node:fs/promises'

const password = process.env.VAULT_MASTER_PASSWORD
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
```

## 数据与运行时

数据库仍只保存 salt、IV 和密文，服务端单独保存加盐密码校验值；本接口在请求内临时接触主密码和明文，不将其写入数据库或应用日志。所有接口响应均设置 `Cache-Control: no-store`。客户端不要记录密码请求头或完整明文响应。调用方保存的 JSON 包含明文密码。

加密格式仍为 PBKDF2-SHA256（160000 次）和 AES-256-GCM；Cloudflare 原生 PBKDF2 拒绝该次数时使用 `@noble/hashes` 兼容派生，保持现有数据可读。全量解密需要逐条派生密钥，部署时应确保有足够 CPU 额度；免费方案的 CPU 限额不适合该计算量，数据较多时也应检查付费方案的配置限额。参考 [Cloudflare PBKDF2 限制说明](https://github.com/cloudflare/workerd/issues/1346) 与 [Workers 资源限制](https://developers.cloudflare.com/workers/platform/limits/)。

回归测试：`npm run test:vault-export`（Node.js 22.18+，使用内存 SQLite，不接触线上数据）。
