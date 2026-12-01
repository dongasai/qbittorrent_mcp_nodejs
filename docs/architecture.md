# 架构与运行时行为

本文回答「这套服务器内部怎么运作」。使用方式见根 [README](../README.md)，
字段含义见 [tools-reference.md](tools-reference.md)，API 坑位见 [api-notes.md](api-notes.md)。

## 1. 两个入口，一套内核

```
CLI  qbitmcp ──┐
               ├── tools/index.js（27 个 def + handler）
MCP  qbitmcp-mcp ┘        │
                          └── QbitService → QbitClient → qBittorrent Web API v2
```

| 文件 | 职责 |
| --- | --- |
| `src/cli.js` | argv 解析、JSON 输入、stdout 纯 JSON、退出码 |
| `src/index.js` | shebang 入口，调用 `runStdio()`，stdin 关闭时退出 |
| `src/server.js` | `createServer()` 注册工具 + instructions；`runStdio()` 连 `StdioServerTransport` |
| `src/tools/index.js` | 唯一注册表；`tools` 数组 + `findTool(name)` |
| `src/qbit/service.js` | 单例 client、`connect()` 登录门、`info()` 不回显密码、`close()` 登出 |
| `src/qbit/client.js` | 登录/cookie/请求/重登；`getJSON` / `getText` / `postForm` / `postMultipart` |

关键约束：**CLI 与 MCP 必须共用注册表**。新增工具只改 `src/tools/`，两个入口自动生效。
不要给 CLI 单独维护一份工具清单。

## 2. 会话生命周期

`QbitClient` 用全局 `fetch`，不引第三方 HTTP 库。

1. `QbitService.connect()`：若 `client.session` 已存在则复用；否则 new `QbitClient` 并 `login()`。
2. `login()`：`POST /api/v2/auth/login`，表单 `username` / `password`。
   - 4.x：返回 `200 + "Ok." + Set-Cookie: SID=...`
   - 5.x：返回 `204 + 空体 + Set-Cookie: QBT_SID_<WebUI端口>=...`
   - 解析时按 cookie 名识别：`SID` 或 `/^QBT_SID_/` 都接受，存为 `{name, value}`。
   - 成功后立即 `GET /app/version` 并缓存到 `client.version`。
3. 每次请求带 `Referer` + `Origin`（qB 对同源有校验），登录态带 `Cookie: <name>=<value>`。
4. 任意已认证请求返回 `401` / `403`：清空会话 → `login()` → **重放原请求一次**
   （`retry:false` 防止死循环）。
5. 登录本身返回 `403`：判定为失败次数过多被封 IP，给出专门提示，不重试。
6. `close()` / MCP `onclose` / CLI `finally`：尽力 `POST /auth/logout`，失败静默忽略。

`verifySSL=false` 且 URL 为 https 时，会设置进程级 `NODE_TLS_REJECT_UNAUTHORIZED=0`
并向 **stderr** 告警。这是 Node 内置 fetch 的限制，不是按请求关闭校验。

## 3. 错误边界

| 层 | 失败表现 |
| --- | --- |
| `QbitClient` | 抛 `QbitError`，携带 `{status, body, path}` |
| 工具 handler | `catch` 后返回 MCP 结果：`{content:[{type:'text',text:'中文前缀: ...'}], isError:true}` |
| CLI | 解析该结果 → stdout `{"ok":false,"error":"..."}`，`process.exitCode=1` |

两条通道都不把异常冒泡给调用方，避免 MCP 会话被中断或 CLI 输出非 JSON。

写操作里 `delete_torrents` 额外做了破坏性防护：`confirm` 在 schema 上是
`z.literal(true)`，MCP 侧由 SDK 校验、CLI 侧由 handler 的中文提示兜底。

## 4. CLI 输入解析顺序

`extractGlobals()` 先剥离全局选项（`--url` / `--username` / `--password` / `--timeout` /
`--insecure` / `--compact` / `--json` / `--stdin`），剩余参数按以下规则解析：

1. `--stdio` 或 `mcp` → 转 MCP stdio 模式。
2. `tools` / `--tools` / `--list` → 输出 27 个工具的 JSON Schema（用 `zodToJsonSchema(z.object(shape))`）。
3. `call <name>` 或 `<name>` → 确定工具。
4. JSON 来源优先级：`--json '<对象>'` > `--json -` / `--stdin`（读 stdin） >
   无位置参数且 stdin 非 TTY 时自动读管道。
5. JSON 负载提取工具名与参数，兼容 `tool` / `name` / `method:"tools/call"` 四种形状。
6. `--key value` 逐参数覆盖 JSON 里的同名字段。参数名在 kebab / snake / camel 之间互通；
   类型按 zod schema 转型；布尔标志无需值。全局 `--url` 必须**精确匹配**，
   否则会吃掉 `add_torrent` / `add_trackers` 的 `--urls`（实测踩过）。
7. `add_torrent --file <path>` 是 CLI 专属糖：读文件 → base64 → `torrent_base64`。

输出：成功直接 `JSON.stringify(工具结果)`；失败 `{ok:false,error}`。stdout 绝不写诊断文本。

## 5. 参数与数据口径

- `hashes` 全部用 `normalizeHashes()` 归一化为 `|` 分隔字符串，支持数组输入与 `all`。
- 全局限速 `/transfer/*` 是 **bytes/s，0=不限速**；种子限速 `/torrents/set*Limit` 同为 bytes/s。
- 分享限额 `-2`=用全局、`-1`=不限；`preferences` 的限速是 KiB/s 且 `-1`=不限。
- 种子列表字段用 v5 官方口径 `dlspeed` / `upspeed`；`files.progress` 是 0..1。
- 写工具成功响应统一包成 `{success:true, action, ...}`，因为 qB 多数写端点返回空体。

## 6. 测试结构

| 文件 | 覆盖 |
| --- | --- |
| `test/mock-qbit-server.js` | 按官方文档复刻的 Web API；未登录 403；4.x/5.x cookie 可选；写端点记录 `writeLog` |
| `test/tools.test.js` | 12 个只读工具、错误路径、自动重登、敏感字段打码 |
| `test/write-and-cli.test.js` | 15 个写工具的下发参数 + CLI 子进程端到端 |
| `test/stdio-e2e.test.js` | MCP stdio 握手、`tools/list`、`tools/call`、instructions |

`npm test` 共 43 项。Node 18+；npm 默认 cache 若只读，需设 `npm_config_cache` 到可写目录。
