# Nav

基于 Vue 3 + Cloudflare Pages Functions + D1 的现代化个人导航站。首页公开访问，管理员通过令牌登录后可管理站点、外观、快捷方式、Cloudflare 项目同步和用户投稿审核。

## 功能特性

- 公开浏览导航站，按分类展示站点卡片
- 顶部站点搜索，支持跨全部分类按名称和描述搜索
- 搜索主页，支持搜索引擎切换和 D1 持久化快捷方式
- 管理员令牌认证后可新增、编辑、删除站点和分类
- 标准远程 MCP 支持“分类查询 → 站点预览 → 确认写入”的快速添加流程，以及站点搜索与预览确认修改流程
- 新增、编辑、推荐和审核收录都会检测重复 URL，避免重复站点入库
- Cloudflare Pages/Workers 项目同步，已存在 URL 自动识别
- 未认证访客可在首页和搜索页右下角提交推荐站点，管理员审核后收录
- 隐私空间分类，需连续点击标题后隐私入口 6 次并输入隐私密码后解锁
- 外观设置支持站点标题、主页 Logo、主题、图片/视频/粒子背景、顶部栏/菜单/卡片颜色、透明度和字重
- 全局预设可保存标题、Logo、主题、图片/视频/粒子背景和外观配置
- 站点图标支持代理加载、主题默认图标、GitHub/Cloudflare 品牌 SVG 优先显示

## 技术栈

- Vue 3 + TypeScript + Vite
- Pinia + Vue Router
- Cloudflare Pages Functions
- Cloudflare D1
- particles.js

## 项目文档

- [在线文档（VuePress / GitHub Pages）](https://chansanya.github.io/navigation/)
- [快速上手](docs/QUICKSTART.md)
- [部署指南](docs/DEPLOY.md)
- [本版本待发布事项](RELEASE_TODO.md)

## 快速开始

```bash
npm install
```

首次使用 Wrangler 或需要执行远程 D1/Pages 操作时，先登录 Cloudflare：

```bash
npx wrangler login
npx wrangler whoami
```

创建 D1 数据库：

```bash
npx wrangler d1 create navigation_db
```

复制 `wrangler.toml.example` 为本地 `wrangler.toml`，将返回的 `database_id` 写入 `wrangler.toml` 后初始化数据库：

```bash
npx wrangler d1 execute navigation_db --local --file=./db/schema.sql
npx wrangler d1 execute navigation_db --remote --file=./db/schema.sql
```

本地环境变量写在 `.dev.vars`，该文件不提交；示例见 `.dev.vars.example`。

启动开发服务：

```bash
npm run dev
npm run pages:dev
```

构建：

```bash
npm run build
```

部署：

```bash
npm run pages:deploy
```

也可以使用根目录发布脚本分步执行：

```bash
./release.sh --init-db
./release.sh --migrate
./release.sh --set-env
./release.sh --deploy
```

`--init-db` 用于首次初始化远程库；已有远程库升级新功能时，优先使用独立迁移脚本，例如：

```bash
./release.sh --migrate --migration db/migrations/20260625_add_password_vault_entries.sql
./release.sh --migrate --migration db/migrations/20260626_add_api_rate_limits.sql
```

常规发布：

```bash
./release.sh --all
```

`--all` 只会执行环境变量设置和部署，不会初始化数据库，也不会自动执行迁移。

导出本地 D1 SQLite 数据为可导入 SQL：

```bash
npm run export:local-db
```

默认输出到 `scripts/sql/local-data.sql`，生成的 SQL 可直接用于 Wrangler 远程 D1 执行。

从远程 D1 导出数据并同步到本地：

```bash
npm run export:remote-db
npm run sync:local-db
```

默认输出到 `scripts/sql/remote-data.sql`。

## Cloudflare Pages 配置

部署后在 Pages 项目中配置：

- D1 绑定：`DB`
- 环境变量：`ADMIN_TOKEN`
- 可选 MCP 写入密钥：`MCP_API_TOKEN`
- 可选隐私密码：`PRIVATE_PASSWORD`
- 可选 Cloudflare 同步：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`
- 可选 MyApp 同步：`MYAPP_BASE_URL`、`MYAPP_EXPORT_KEY`、`MYAPP_PAYLOAD_KEY_PREFIX`、`MYAPP_SYNC_SOURCE`

## 密钥说明

- `ADMIN_TOKEN` 是管理密钥。管理员在 `/sites` 点击认证入口后输入它，认证后才能审核投稿、同步 Cloudflare 项目、导入书签、新增站点、进入编辑模式和打开外观设置。
- `PRIVATE_PASSWORD` 是隐私模式密钥。用户在站点页标题后方隐藏区域连续点击 6 次后输入它，解锁后才能查看和管理 `隐私空间` 分类。
- `MCP_API_TOKEN` 是远程 MCP 专用 Bearer Token，只允许通过预览确认流程向已有公开分类添加或修改站点。不要与 `ADMIN_TOKEN` 或 `PRIVATE_PASSWORD` 复用。
- 这两个密钥用途不同，建议设置为不同的高强度字符串。不要把真实密钥写入公开仓库。

## 数据库表

- `sites`：正式收录站点
- `categories`：分类列表，包含固定分类 `隐私空间`
- `settings`：全局设置和预设
- `shortcuts`：搜索主页快捷方式
- `site_submissions`：公开投稿，审核通过后复制进 `sites`
- `password_vault_entries`：随身记录密文数据

## 使用说明

### 普通访问

- `/` 为搜索主页，可搜索 Web，也可打开快捷方式
- `/sites` 为导航主页，可浏览和搜索站点
- 未认证时右下角推荐图标可提交精品站点推荐，需要填写邮箱
- 推荐提交会自动检测已收录和待审核 URL，重复时不允许提交

### 管理站点

1. 访问 `/sites`
2. 点击顶部认证按钮并输入 `ADMIN_TOKEN`
3. 认证后可审核投稿、同步 Cloudflare 项目、导入书签、新增站点
4. 右侧站点面板标题后方可进入或退出编辑模式，退出编辑按钮会以醒目颜色显示
5. 编辑模式下可编辑、删除、排序站点和分类
6. 点击卡片星标可加入或移除搜索页快捷方式，快捷方式会缓存可用 favicon 并在加载失败时显示字母图标
7. 新增和编辑站点会自动检测重复 URL，重复时不允许保存

### 隐私空间

- 在站点页标题后面的隐藏区域连续点击 6 次
- 输入 `PRIVATE_PASSWORD`
- 解锁后会显示 `隐私空间` 分类和 `退出隐私模式`
- 只有隐私模式下才能查看、添加、编辑、删除隐私空间站点
- 管理认证且进入隐私模式后，可打开随身记录；网页在浏览器内解密，D1 只保存密文；只读同步接口在主密码校验通过后于服务端临时解密
- 随身记录支持账号、记录两类内容；账号分为普通账户和 GPT 类账户，只有普通账户维护账号分类；旧版账单密文会在解锁后自动清理
- 随身记录的 Tab 显示/隐藏和账号分类设置会作为加密内部记录保存，可跨设备同步
- 随身记录可通过后端环境变量配置的 MyApp 地址、导出 Key、payload key 前缀和同步来源同步数据，同步前会先预览并选择记录
- MyApp 同步会按来源标记更新已有记录，兼容旧版去前缀 source id，避免重复导入同一条数据
- MyApp 拉取适配 `schemaVersion = 4`，主路径读取 `notes`、`accounts`；`accounts[].fields.accountType` 会保存为账号分类，旧版 `codeAccounts` 仅作为兼容 fallback
- 随身记录也支持“同步到 MyApp”：本地账号和记录会先提交到 MyApp 被动同步预检，确认选中的新增、更新或冲突项后才写入 MyApp

## MCP 管理站点

部署并配置 `MCP_API_TOKEN` 后，可通过标准 Streamable HTTP MCP 接入：

- Endpoint：`https://<你的域名>/mcp`
- Header：`Authorization: Bearer <MCP_API_TOKEN>`
- `list_site_categories`：列出已有公开分类
- `search_sites`：按关键词搜索已有公开站点
- `preview_site`：校验 URL 和分类、检测重复并抓取站点信息，不写数据库
- `add_site`：使用 `preview_site` 返回的 10 分钟短期凭证确认写入
- `preview_update_site`：预览对已有站点的修改内容，生成 10 分钟短期确认凭证
- `update_site`：使用 `preview_update_site` 返回的凭证确认写入修改

客户端应先查询分类或搜索站点，再预览操作，并在用户确认预览内容后调用写入工具。MCP 不允许访问“隐私空间”、创建分类或删除站点。未配置 `MCP_API_TOKEN` 时，`/mcp` 返回 `503`。

管理员在 `/sites` 认证登录后，可点击右上角“接入文档”按钮打开 MCP 接入弹窗，直接读取并复制当前接入地址、`MCP_API_TOKEN` 与客户端 JSON 配置。

仓库同时提供了跨 Agent 通用的专属 Skill（[skills/navigation-site](skills/navigation-site/SKILL.md)），可按需复制到 Antigravity、Claude Code、Codex、Cursor、Gemini CLI 等客户端的技能目录使用（或运行 `npx skills add chansanya/navigation --skill navigation-site`）。

## API 概览

MCP 端点：

- `GET/POST /mcp`，使用独立 Bearer Token 认证

公开端点：

- `GET /api/sites`
- `GET /api/sites/check-url`
- `GET /api/categories`
- `GET /api/settings`
- `GET /api/shortcuts`
- `POST /api/sites/extract`
- `POST /api/submissions`
- `POST /api/privacy/verify`
- `GET /api/icon-proxy`

公开抓取相关端点会限制 URL、响应大小、内容类型和请求频率，可能返回 `400`、`413`、`415` 或 `429`。

管理端点：

- `POST /api/auth/verify`
- `GET /api/mcp/config`
- `POST /api/sites`
- `PUT /api/sites/:id`
- `DELETE /api/sites/:id`
- `POST /api/categories`
- `PUT /api/categories/:id`
- `DELETE /api/categories/:id`
- `PUT /api/settings`
- `POST /api/shortcuts`
- `DELETE /api/shortcuts/:id`
- `GET /api/submissions`
- `PUT /api/submissions/:id`
- `GET /api/cloudflare/projects`
- `GET /api/vault`
- `POST /api/vault`
- `PUT /api/vault/:id`
- `DELETE /api/vault/:id`
- `POST /api/integrations/myapp/sync`
- `POST /api/integrations/myapp/passive/preview`
- `POST /api/integrations/myapp/passive/confirm`

管理员登录和隐私模式都使用服务端签名的 `HttpOnly` Cookie，会话密钥不会写入 localStorage 或 sessionStorage。

随身记录另提供只读同步接口 `POST /api/vault/export`：通过 `X-Vault-Password` 请求头传入主密码 UTF-8 字节的标准 Base64，不需要 Token 或 Cookie。后端先验证主密码与 `VAULT_MASTER_PASSWORD_VERIFIER` 匹配，再解密并返回与明文 JSON 导出一致的 `schemaVersion`、`exportedAt`、`entries`。校验值未配置时接口关闭；详见[随身记录同步接口](docs/VAULT_EXPORT.md)。

管理员令牌、隐私密码、公开自动解析和图标代理均有 D1 轻量限流保护。MCP 使用独立高熵 Bearer Token，日志不会记录 Token、预览凭证或网页正文。

URL 重复检测会规范化 http/https URL，忽略末尾 `/`、域名大小写和默认端口差异。

## 编辑器提示

项目为了兼容 Vetur，将 `tsconfig.json` 的 `moduleResolution` 设置为 `node`。如果 VSCode 仍提示找不到 `vue`，重启 TS Server 或重新打开窗口。
