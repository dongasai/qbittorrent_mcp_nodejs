[根目录](../../AGENTS.md) > [src](../AGENTS.md) > **tools**

# src/tools — 工具注册表与实现

## 模块职责

定义 28 个 qBittorrent MCP/CLI 工具（12 只读 + 16 写操作），统一输出格式与错误包装，并通过单一注册表供 MCP server 和 CLI 共用。

## 入口与启动

- 无独立入口；由 `src/server.js` 注册到 McpServer，由 `src/cli.js` 通过 `findTool()` 查找调用。
- `index.js` 导出 `tools` 数组与 `findTool(name)`。

## 对外接口

| 类别 | 工具 | 实现文件 |
| --- | --- | --- |
| 只读 | `get_server_info`, `get_app_preferences`, `get_global_limits`, `get_main_data`, `list_torrents`, `get_torrent_peers_data`, `get_torrent_properties`, `get_torrent_trackers`, `get_torrent_web_seeds`, `get_torrent_contents`, `get_torrent_piece_states`, `get_torrent_piece_hashes` | 对应 `get_*.js` / `list_torrents.js` |
| 写-批量动作 | `pause_torrents`, `resume_torrents`, `recheck_torrents`, `reannounce_torrents`, `delete_torrents` | `write-actions.js` |
| 写-传输 | `set_global_limits`, `toggle_speed_limits` | `write-transfer.js` |
| 写-种子属性 | `set_torrent_limits`, `set_torrent_category`, `manage_tags`, `set_torrent_flags`, `set_torrent_location`, `rename_torrent`, `add_trackers`, `set_file_priority` | `write-torrent.js` |
| 写-添加 | `add_torrent` | `add-torrent.js` |

公共辅助：`helpers.js`（`toText/toError/READ_ONLY/WRITE/writeResult/normalizeHashes`）。

## 关键依赖与配置

- `zod` 定义 inputSchema；CLI 侧用 `zod-to-json-schema` 暴露 schema。
- 工具 handler 签名：`async handler(args, { service })`，通过 `service.connect()` 获取已登录 client。

## 数据模型

- 工具模块约定导出：`def`（`name,title,description,annotations,inputSchema`）和 `handler`。
- 写结果统一：`{success:true, action, ...}`；错误：MCP `isError` + 文本。
- hashes 归一化：支持数组、`|`/`,` 分隔字符串，`all` 表示全部。

## 测试与质量

- `test/tools.test.js`：只读工具 MCP 调用断言、错误与重登。
- `test/write-and-cli.test.js`：写操作端点/参数断言、CLI 转型与退出码。
- `test/stdio-e2e.test.js`：stdio 子进程握手与调用。

## 常见问题 (FAQ)

- **新增工具怎么接入？** 新建工具文件导出 `def`+`handler`，在 `index.js` 注册；不要只改 CLI 或只改 MCP。
- **delete_torrents 为什么总失败？** 必须显式 `confirm=true`；这是防误删保护。
- **add_torrent 传文件？** MCP 传 `torrent_base64`；CLI 可用 `--file <path>` 自动转 base64。

## 相关文件清单

| 文件 | 职责 |
| --- | --- |
| [`index.js`](index.js) | 工具注册表与 `findTool` |
| [`helpers.js`](helpers.js) | 输出/错误包装、注解常量、hashes 归一化 |
| [`list_torrents.js`](list_torrents.js) | 种子列表过滤/排序/分页 |
| [`get_*.js`](.) | 只读查询工具 |
| [`write-actions.js`](write-actions.js) | 暂停/继续/校验/宣告/删除 |
| [`write-transfer.js`](write-transfer.js) | 全局限速与备选模式 |
| [`write-torrent.js`](write-torrent.js) | 种子属性/标签/标志/路径/重命名/trackers |
| [`add-torrent.js`](add-torrent.js) | 添加种子（urls 或 base64 multipart） |

## 变更记录 (Changelog)

- **2026-12-01T04:49:46+0000** — init-architect 创建模块文档。
