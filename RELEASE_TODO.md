# 本版本待发布事项

```bash
npm ci
npx vue-tsc --noEmit
npm run test:vault-export
npm run build
bash -n release.sh
git diff --check
```

原因：新增 PBKDF2 兼容依赖、只读明文导出 API 与回归测试；测试使用 Node.js 22.18+。

```bash
npx wrangler pages secret put VAULT_MASTER_PASSWORD_VERIFIER --project-name navigation
./release.sh --deploy
```

原因：先按 `docs/VAULT_EXPORT.md` 通过标准输入生成当前主密码的加盐校验值，再交互式配置该 secret 并部署；未配置或格式无效时接口返回 503。也可在 `.dev.vars` 配置后用现有 `./release.sh --set-env` 同步。无需 Token 或数据库迁移，服务端不保存主密码原文。

发布前检查 Pages Functions 的 CPU 额度能覆盖主密码校验与逐条全量解密；兼容派生不适合免费方案的 CPU 限额。发布后验证缺失密码头返回 400、错误主密码返回 401、密码匹配但数据解密失败返回 422，正确请求返回与界面导出相同结构的快照。
