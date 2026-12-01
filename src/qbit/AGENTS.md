[根目录](../../AGENTS.md) > [src](../AGENTS.md) > **qbit**

# src/qbit — qBittorrent 客户端层

## 模块职责

封装 qBittorrent Web API v2 的连接、认证、请求重放、错误归一化，以及种子字段映射、格式化和枚举语义。对上层工具提供稳定的 `QbitService.connect()` / `client.getJSON|postForm|postMultipart` 接口。

## 入口与启动

- 无独立进程入口；由 `src/server.js` / `src/cli.js` 通过 `QbitService` 使用。
- `QbitService.connect()` 懒登录，首次调用时创建 `QbitClient` 并 `login()`。

## 对外接口

| 导出 | 文件 | 说明 |
| --- | --- | --- |
| `QbitClient`, `QbitError` | `client.js` | 登录、GET/POST、401/403 重登重放、连接信息 `describe()` |
| `QbitService` | `service.js` | 单例 client、`connect()`、`info()`、`close()` |
| `mapTorrent`, `buildListQuery` | `torrent.js` | `/torrents/info` 字段映射与查询参数构造 |
| `formatBytes/Speed/Duration/Timestamp/Percent`, `limitLevel`, `sortTrackers` | `format.js` | 可读格式化 |
| `TRACKER_STATUS`, `FILE_PRIORITY`, `PIECE_STATE`, `trackerStatus/filePriority/pieceState` | `enums.js` | 枚举语义 |

## 关键依赖与配置

- 全局 `fetch` + `AbortSignal.timeout`；无第三方 HTTP 库。
- `verifySSL=false` 且 https 时会设置 `NODE_TLS_REJECT_UNAUTHORIZED='0'`（进程级，stderr 告警）。
- 请求自动带 `Referer`/`Origin` 为 `baseUrl`，满足 qBittorrent 同源校验。

## 数据模型

- **会话**：`{name,value}`，识别 `SID`（4.x）或 `QBT_SID_*`（5.x）。
- **Torrent 映射**：v5 字段 `dlspeed/upspeed/dl_limit/up_limit/progress(0..1)` → 输出含 `formatted_*`、`progress_percentage`、`finished/stalled` 等。
- **限速口径**：`/transfer/*` 与 torrent `dl_limit/up_limit` 为 bytes/s；preferences 口径见 `docs/api-notes.md`。

## 测试与质量

- 通过 `test/tools.test.js` 覆盖登录、SID 失效重登、4.x SID 兼容、连接失败/凭据错误。
- `test/mock-qbit-server.js` 提供 mock 行为基线。

## 常见问题 (FAQ)

- **5.x 登录返回 204 空体？** 正常；client 以 Set-Cookie 中的 `SID`/`QBT_SID_*` 判定登录成功，不依赖 `Ok.` 文本。
- **Docker 映射端口 401？** qB 5.x 校验 Host 头端口；用容器 IP、host 网络或对齐 WebUI 端口，见 `docs/api-notes.md`。

## 相关文件清单

| 文件 | 职责 |
| --- | --- |
| [`client.js`](client.js) | Web API 客户端、认证、重登重放、HTTP 错误包装 |
| [`service.js`](service.js) | 单例连接生命周期 |
| [`torrent.js`](torrent.js) | 种子字段映射与列表查询构造 |
| [`format.js`](format.js) | 字节/速度/时长/时间戳/百分比格式化 |
| [`enums.js`](enums.js) | tracker/文件优先级/片段状态语义 |

## 变更记录 (Changelog)

- **2026-12-01T04:49:46+0000** — init-architect 创建模块文档。
