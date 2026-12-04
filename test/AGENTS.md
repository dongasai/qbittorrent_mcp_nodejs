[根目录](../AGENTS.md) > **test**

# test — 集成测试

## 模块职责

提供 mock qBittorrent Web API 和端到端/集成测试，验证 28 个工具、CLI 行为、MCP stdio 传输、认证重登与错误处理。

## 入口与启动

```bash
npm test   # node --test "test/**/*.test.js"
```

## 对外接口

- 无对外库接口；测试文件由 Node test runner 发现执行。

## 关键依赖与配置

- `node:test`、`node:assert/strict`、`node:child_process`。
- `@modelcontextprotocol/sdk` 的 `InMemoryTransport`、`Client`、`StdioClientTransport`。
- 测试通过环境变量注入 mock 服务地址，不读取真实 `.env` 凭据。

## 数据模型

- `mock-qbit-server.js` 导出 `startMockQbit()`、`TORRENT_HASH` 等；记录 `hits`/`writeLog` 供断言。
- Mock 覆盖登录、SID 失效、种子列表/属性/trackers/files/pieces/peers、写端点回显。

## 测试与质量

| 文件 | 覆盖 |
| --- | --- |
| `mock-qbit-server.js` | 假 qBittorrent Web API（含写端点 writeLog） |
| `tools.test.js` | 12 个只读工具、tools/list、错误处理、SID 重登、4.x cookie 兼容 |
| `write-and-cli.test.js` | 16 类写操作断言 + CLI 子进程（JSON/stdin/--file/转型/退出码） |
| `stdio-e2e.test.js` | MCP stdio 子进程握手、tools/list、tools/call、instructions |

## 常见问题 (FAQ)

- **测试依赖真实 qBittorrent 吗？** 不依赖；全部使用本地 mock server。
- **新增工具要加测试吗？** 应加：至少覆盖成功路径、关键参数映射、错误/确认保护（如适用）。

## 相关文件清单

| 文件 | 职责 |
| --- | --- |
| [`mock-qbit-server.js`](mock-qbit-server.js) | Mock Web API 与断言辅助 |
| [`tools.test.js`](tools.test.js) | 只读工具集成测试 |
| [`write-and-cli.test.js`](write-and-cli.test.js) | 写操作 + CLI 端到端 |
| [`stdio-e2e.test.js`](stdio-e2e.test.js) | MCP stdio 端到端 |

## 变更记录 (Changelog)

- **2026-12-01T04:49:46+0000** — init-architect 创建模块文档。
