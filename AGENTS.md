# AGENTS.md

## 项目愿景

qbitmcp-nodejs 是 qBittorrent Web API v2 的 **CLI + MCP 服务器**（Node.js 实现）。同一套 28 个工具、同一份注册表，同时服务两种入口：命令行 `qbitmcp`（stdout 只输出 JSON）和 MCP stdio `qbitmcp-mcp`（供 Claude Code / OpenCode / DSH 等客户端拉起）。目标是让人和模型都能用一致、可预测的 JSON 接口查询与管理 qBittorrent。

## 架构总览

- **分层**：`cli.js` / `index.js`（入口）→ `server.js`（MCP 装配）→ `tools/*`（28 个工具定义+handler）→ `qbit/service.js`（单例连接）→ `qbit/client.js`（Web API v2 客户端，登录/重登/请求）。
- **共享注册表**：`src/tools/index.js` 是唯一工具清单，CLI 与 MCP 共用，避免行为分叉。
- **会话管理**：client 识别 qBittorrent 4.x `SID` 与 5.x `QBT_SID_*` cookie；401/403 时自动重登并重放原请求一次。
- **输出约定**：工具成功返回 JSON 文本；失败 MCP 返回 `isError`，CLI 返回 `{"ok":false,"error":"..."}` + 退出码 1；诊断走 stderr。
- **依赖极简**：运行时仅 `@modelcontextprotocol/sdk`、`zod`、`zod-to-json-schema`；HTTP 使用全局 `fetch`。

## 模块结构图

```mermaid
graph TD
    A["(根) qbitmcp-nodejs"] --> B["src"];
    B --> C["src/qbit"];
    B --> D["src/tools"];
    A --> E["docs"];
    A --> F["test"];
    A --> G[".agents"];

    click B "./src/AGENTS.md" "查看 src 模块文档"
    click C "./src/qbit/AGENTS.md" "查看 src/qbit 模块文档"
    click D "./src/tools/AGENTS.md" "查看 src/tools 模块文档"
    click E "./docs/AGENTS.md" "查看 docs 模块文档"
    click F "./test/AGENTS.md" "查看 test 模块文档"
```

## 模块索引

| 模块路径 | 职责 | 入口/关键文件 | 测试 |
| --- | --- | --- | --- |
| [`src/`](src/AGENTS.md) | CLI/MCP 入口、服务器装配、配置加载 | `cli.js`, `index.js`, `server.js`, `config.js` | `test/write-and-cli.test.js`, `test/stdio-e2e.test.js` |
| [`src/qbit/`](src/qbit/AGENTS.md) | qBittorrent Web API 客户端、服务层、字段映射与格式化 | `client.js`, `service.js`, `torrent.js`, `format.js`, `enums.js` | 通过工具测试间接覆盖 |
| [`src/tools/`](src/tools/AGENTS.md) | 28 个 MCP/CLI 工具定义、注册表与公共辅助 | `index.js`, `helpers.js`, `list_torrents.js`, `write-*.js` | `test/tools.test.js`, `test/write-and-cli.test.js` |
| [`docs/`](docs/AGENTS.md) | 架构、工具参考、API 实测坑位与 CLI 使用文档 | `architecture.md`, `tools-reference.md`, `api-notes.md` | 无（静态文档） |
| [`test/`](test/AGENTS.md) | mock qBittorrent + 工具/CLI/stdio 集成测试 | `mock-qbit-server.js`, `*.test.js` | `npm test` |

## 运行与开发

```bash
npm install                  # 安装依赖
cp .env.example .env         # 填写 QBITTORRENT_URL/USERNAME/PASSWORD
npm test                     # node --test "test/**/*.test.js"（44 项）
npm run cli -- tools         # CLI 列出工具
npm run start                # 启动 MCP stdio 服务器
npm run inspect              # MCP Inspector 调试
```

环境变量（`.env` 或进程环境，环境变量优先）：`QBITTORRENT_URL`、`QBITTORRENT_USERNAME`、`QBITTORRENT_PASSWORD`、`QBITTORRENT_TIMEOUT`（ms，默认 30000）、`QBITTORRENT_VERIFY_SSL`（默认 true）。

## 测试策略

- **框架**：Node 内置 `node:test` + `node:assert/strict`，无额外测试框架依赖。
- **Mock**：`test/mock-qbit-server.js` 模拟 qBittorrent Web API（登录/SID 失效/写端点记录 `writeLog`），测试不依赖真实 qBittorrent。
- **分层覆盖**：
  - `tools.test.js`：InMemoryTransport 挂 MCP server，逐工具断言只读输出、错误处理、SID 重登、4.x/5.x cookie 兼容。
  - `write-and-cli.test.js`：写操作端点参数断言 + CLI 子进程（参数转型、JSON/stdin、--file、退出码）。
  - `stdio-e2e.test.js`：`node src/index.js` 子进程握手、tools/list、tools/call、instructions 下发。
- **当前基线**：44 个测试（README 记录）；运行 `npm test` 验证。

## 编码规范

- ESM（`"type":"module"`），Node >= 18，全局 `fetch`。
- 工具定义与 handler 成对导出（`def` + `handler`），通过 `src/tools/index.js` 统一注册。
- 输入用 zod schema 声明；CLI 通过 `zodToJsonSchema` 暴露 schema，并按 schema 做参数转型。
- 错误不抛给 MCP 上层：工具返回 `toError(...)` / `isError`；CLI 捕获后输出 `{"ok":false,"error":"..."}`。
- 写操作成功统一包装 `writeResult(action, extra)`；破坏性操作（`delete_torrents`）要求显式 `confirm=true`。
- 不提交 `.env`、`node_modules/`、`*.log`（见 `.gitignore`）。

## AI 使用指引

- **改工具**：先看 `src/tools/index.js` 注册表与对应工具文件；只读工具参考 `list_torrents.js`，写操作参考 `write-actions.js`/`write-torrent.js`。改完跑 `npm test`。
- **改 API 行为**：先查 `docs/api-notes.md` 与 `qbit_wiki/WebUI-API-(qBittorrent-5.0).md`（若本地存在）；注意 v5 字段名（`dlspeed/upspeed`）、限速口径（bytes/s vs KiB/s）、cookie 命名。
- **不要**在文档/日志里写入真实密码、宿主 IP 等敏感信息；示例用 `<host>:<port>` 占位。
- **危险操作**：`delete_torrents` 不可逆，测试/调试时避免对真实种子执行；`set_global_limits`/`set_torrent_location` 等写操作会影响真实 qBittorrent。
- **发版**：version/tag/README 版本信息三处同步（如适用），git 侧可自行提交、打 tag、push。
- **你没有 npm 发布能力**：不要尝试 `npm publish`，也不要靠重试/换 registry 绕过。原因不是 token 权限，
  而是本账号开启了 **auth-and-writes 2FA**：publish 的 PUT 会先返回 401，npm 转而要求浏览器交互式
  web 认证（日志里表现为 `web auth opening url pair` + `GET /-/v1/done?authId=...` 轮询），
  这一步只能由人在浏览器里点，agent 无法完成，所以命令行侧最终落成 404 `E404`。
  可用 `curl -H "Authorization: Bearer <token>" https://registry.npmjs.org/-/whoami` 快速判断 token 是否有效；
  有效说明卡在 2FA，不是 token 坏了。
  npm 发布只能由**人工**执行：`npm publish --registry https://registry.npmjs.org/ --access public`，按提示完成浏览器认证。
  你的职责止于：版本号/tag/push 齐备，并明确告诉用户「npm 侧未发布、需要你人工发」。

## 变更记录 (Changelog)

- **2026-12-04T09:05:00+0800** — 发布 0.2.2：`set_file_priority` 上线（28 工具 = 12 只读 + 16 写）；版本号与 tag 同步。
- **2026-12-04T08:58:00+0800** — 新增写工具 `set_file_priority`（`POST /torrents/filePrio`），工具总数 28（12 只读 + 16 写）；同步 mock、测试（44 项全过）与全部文档计数。
- **2026-12-02T01:36:09+0800** — 发布 0.2.1：`list_torrents` 默认 `limit=100`；CLI 子命令 `--help` 输出参数 schema/入参示例。
- **2026-12-01T04:49:46+0000** — init-architect 初始化：生成根 AGENTS.md、`src/`/`src/qbit/`/`src/tools/`/`test/` 模块 AGENTS.md、`.agents/index.json`；更新 `docs/AGENTS.md` 变更记录；全仓扫描覆盖率见 `.agents/index.json`。
