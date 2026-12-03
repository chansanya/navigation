# 本版本待发布事项

```bash
npx vue-tsc --noEmit
npm run test:vault-export
npm run build
bash -n release.sh
git diff --check
```

原因：移除旧 MyApp 同步界面、配套接口与配置，验证随身记录和只读导出接口仍可用；测试使用 Node.js 22.18+。

```bash
./release.sh --deploy
```

原因：部署前端及 Pages Functions，移除旧 MyApp 拉取和推送功能。无需环境变量变更或数据库迁移，也不需要同步远程 secret。

发布后确认随身记录工具栏不再显示“同步 MyApp”，记录新增、编辑、分类、明文 JSON 下载及 `POST /api/vault/export` 仍正常。
