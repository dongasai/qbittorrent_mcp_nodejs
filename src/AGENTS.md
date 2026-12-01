[根目录](../AGENTS.md) > **src**

# src — 核心实现

## 模块职责

CLI 与 MCP 双入口的全部实现代码：配置加载、MCP 服务器装配、qBittorrent Web API 客户端、27 个工具定义与注册。

## 入口与启动

| 入口 | 命令/路径 | 说明 |
| --- | --- | --- |
| MCP stdio | `src/index.js` (`bin: qbitmcp-mcp`) | `runStdio()` 启动 McpServer + StdioServerTransport；stdin 关闭时退出 |
| CLI | `src/cli.js` (`bin: qbitmcp`) | 子命令/`--json`/stdin 管道解析，stdout 只输出 JSON，退出码 0/1 |
| 服务器装配 | `src/server.js` | `createServer(settings)` 注册全部工具；`runStdio()` 启动 stdio |

`qbitmcp --stdio` / `qbitmcp mcp` 等价于 MCP 入口。

## 对外接口

- **MCP 工具**：27 个（12 只读 + 15 写），见 [`tools/AGENTS.md`](tools/AGENTS.md) 与根 `README.md`。
- **CLI**：`qbitmcp tools`、`qbitmcp <tool> [--key value]`、`qbitmcp call <tool> --json ...`、管道 JSON。
- **配置**：`config.js` 从环境变量或 `.env` 加载 `QBITTORRENT_*`。

## 关键依赖与配置

- 运行时依赖：`@modelcontextprotocol/sdk`、`zod`、`zod-to-json-schema`。
- Node >= 18，ESM，使用全局 `fetch`。
- 配置键：`QBITTORRENT_URL`、`QBITTORRENT_USERNAME`、`QBITTORRENT_PASSWORD`、`QBITTORRENT_TIMEOUT`、`QBITTORRENT_VERIFY_SSL`。

## 数据模型

- 无本地持久化数据模型；数据来自 qBittorrent Web API v2。
- 核心运行时对象：`QbitClient`（会话 cookie、请求、重登）、`QbitService`（单例 client 生命周期）、工具 `def`（name/title/description/inputSchema/annotations）+ `handler(args, {service})`。

## 测试与质量

- 由 `test/tools.test.js`、`test/write-and-cli.test.js`、`test/stdio-e2e.test.js` 覆盖。
- Mock 服务：`test/mock-qbit-server.js`。

## 常见问题 (FAQ)

- **CLI 和 MCP 行为不一致？** 先检查是否绕过了 `src/tools/index.js` 注册表；两入口必须共用同一套工具定义。
- **登录 403 / “未获得会话 cookie”？** 检查 qBittorrent 版本 cookie 名（`SID` vs `QBT_SID_*`）、Host 头端口校验、凭据与 IP 封禁；见 `docs/api-notes.md`。

## 相关文件清单

| 文件 | 职责 |
| --- | --- |
| [`cli.js`](cli.js) | CLI 参数解析、JSON 输入、工具调用、stdout/stderr/退出码约定 |
| [`index.js`](index.js) | MCP stdio 可执行入口 |
| [`server.js`](server.js) | McpServer 装配、工具注册、instructions |
| [`config.js`](config.js) | `.env` 加载与配置归一化 |
| [`qbit/`](qbit/AGENTS.md) | Web API 客户端与数据映射 |
| [`tools/`](tools/AGENTS.md) | 工具定义与 handler |

## 变更记录 (Changelog)

- **2026-12-01T04:49:46+0000** — init-architect 创建模块文档。
