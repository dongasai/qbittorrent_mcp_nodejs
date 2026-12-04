# qbitmcp-nodejs

qBittorrent Web API v2 的 **CLI + MCP 服务器**（Node.js 实现）。同一套 28 个工具，
两种入口共享底层客户端：

| 入口 | 命令 | 用途 |
| --- | --- | --- |
| CLI | `qbitmcp` | 命令行直接操作，**stdout 只输出 JSON**，输入也可以是 JSON |
| MCP | `qbitmcp-mcp` | stdio 传输，供 Claude Code / OpenCode / DSH 等 MCP 客户端拉起 |

只读工具与 `qbit_laravel` 的 Laravel 版 MCP 一一对应；写操作按 qBittorrent 5.0 Web API
补齐。

## npm发布
```
npm whoami
npm publish --registry https://registry.npmjs.org/ --access public
```

## 安装

```bash
npm i -g qbitmcp-nodejs
# 或从源码
npm install && npm link
```

安装后可用 `qbitmcp`（CLI）与 `qbitmcp-mcp`（MCP stdio）两个命令。
`qbitmcp --stdio` 也等价于 `qbitmcp-mcp`。

```bash
cp .env.example .env   # 填写 URL / 用户名 / 密码
npm test               # 44 个测试（含 CLI 与 stdio 端到端）
```

## CLI 用法

### 1. 逐工具子命令

```bash
qbitmcp get_server_info
qbitmcp list_torrents --filter downloading --limit 10 --reverse
qbitmcp get_torrent_properties --hash <hash> --include-files=false
qbitmcp pause_torrents --hashes <hash>
qbitmcp delete_torrents --hashes <hash> --confirm
```

参数名支持 `--api-key`、`--api_key` 和 `--apiKey` 三种写法；布尔值可直接写 `--confirm`
（等价 `--confirm=true`），也可用 `--no-force-start`。字符串/数字/布尔按工具的
inputSchema 自动转型。

### 2. 通用 call + JSON 输入

```bash
qbitmcp call set_global_limits --json '{"download_limit_bytes":1048576}'
qbitmcp --json '{"tool":"list_torrents","arguments":{"limit":2}}'
echo '{"name":"get_server_info","arguments":{}}' | qbitmcp
echo '{"tool":"get_server_info","arguments":{}}' | qbitmcp --json -
```

JSON 负载支持四种形状，任选其一：

- `{"tool":"<name>","arguments":{...}}`
- `{"name":"<name>","arguments":{...}}`
- MCP 风格 `{"method":"tools/call","params":{"name":"<name>","arguments":{...}}}`
- 工具名已在命令行时，直接传裸参数对象 `{"filter":"downloading"}`

`add_torrent` 的 `.torrent` 文件可用 `--file <本地路径>`，CLI 会读取并转成
`torrent_base64`（MCP 侧只接受 base64 字符串，不读本地文件）。

### 3. 输出约定

- 成功：stdout **直接是工具结果的 JSON 对象**（不是 `{"data":...}` 包装）；
- 失败：stdout 是 `{"ok":false,"error":"..."}`，退出码 `1`；
- 诊断/提示一律走 stderr；`--compact` 输出单行 JSON（默认缩进 2 空格）；
- `qbitmcp tools` 输出 28 个工具的 JSON Schema 列表，`--help` 输出 JSON 用法说明。

全局选项：`--url`、`--username`、`--password`、`--timeout`、`--insecure`、
`--compact`，可放在子命令前后任意位置。

## 工具（28 个）

### 只读（12 个，与 Laravel 版对齐）

| 工具 | 用途 |
| --- | --- |
| `get_server_info` | 应用版本、Web API 版本、构建信息、默认保存路径 |
| `get_app_preferences` | 偏好设置分组；敏感字段（WebUI/SMTP/DDNS/代理密码）打码 |
| `get_global_limits` | 全局上传/下载限速（bytes/s，0=不限速）与档位 |
| `get_main_data` | 全局传输统计、连接状态、种子/分类/标签计数 |
| `list_torrents` | 种子列表，支持 filter/category/tag/sort/reverse/limit/offset/hashes |
| `get_torrent_properties` | 属性 + Trackers + 文件列表（可 `include_files:false` 关闭） |
| `get_torrent_trackers` | Tracker 列表、状态语义、层级排序 |
| `get_torrent_web_seeds` | Web Seed（HTTP 源）列表 |
| `get_torrent_contents` | 文件列表，含大小/进度/优先级，支持分页 |
| `get_torrent_piece_states` | 片段状态（0 未下载 / 1 下载中 / 2 已下载）及下载比例 |
| `get_torrent_piece_hashes` | 片段 SHA1 哈希列表，支持分页 |
| `get_torrent_peers_data` | Peer 列表、客户端、flags 位掩码解析、传输统计 |

### 写操作（16 个）

| 工具 | 用途 |
| --- | --- |
| `pause_torrents` / `resume_torrents` | 批量暂停 / 继续（hashes 用 `\|` 分隔或 `all`） |
| `recheck_torrents` / `reannounce_torrents` | 重新校验 / 重新向 tracker 宣告 |
| `delete_torrents` | 删除种子；**不可逆，必须显式 `confirm=true`**；默认不删文件 |
| `add_torrent` | 用 `urls`（magnet/http）或 `torrent_base64` 添加，支持限速/分类/标签等 |
| `set_global_limits` | 全局限速，bytes/s，0=不限速；至少给一个参数 |
| `toggle_speed_limits` | 切换备选速度限制模式，返回切换后状态 |
| `set_torrent_limits` | 种子限速 + 分享限额（-2=用全局，-1=不限） |
| `set_torrent_category` | 设置分类（空字符串清除） |
| `manage_tags` | 批量加/删标签，可同时给 `add_tags` 与 `remove_tags` |
| `set_torrent_flags` | 强制开始/超级做种/自动管理，或 toggle 顺序下载与首尾优先 |
| `set_torrent_location` | 修改保存路径，可 `move=true` 同时移动文件 |
| `rename_torrent` | 改种子显示名（不改磁盘文件名） |
| `add_trackers` | 追加 tracker（一行一个或数组） |
| `set_file_priority` | 设置种子内文件优先级（0=不下载,1=正常,6=高,7=最高） |

写接口成功时 qBittorrent 多数返回 `200 + 空体`，本实现统一包装成
`{"success":true,"action":"...",...}`；失败与只读工具一样返回中文可读错误。

## MCP 客户端配置

```json
{
  "mcpServers": {
    "qbittorrent": {
      "command": "qbitmcp-mcp",
      "env": {
        "QBITTORRENT_URL": "http://<host>:<port>/",
        "QBITTORRENT_USERNAME": "admin",
        "QBITTORRENT_PASSWORD": "你的密码"
      }
    }
  }
}
```

未全局安装时把 `command` 换成 `node`，`args` 写 `["<项目目录>/src/index.js"]`。
配置也可写在启动目录或包目录的 `.env`；已存在的环境变量优先于 `.env`。

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `QBITTORRENT_URL` | `http://localhost:8080` | WebUI 地址，不带 `/api/v2` |
| `QBITTORRENT_USERNAME` | 空 | 用户名 |
| `QBITTORRENT_PASSWORD` | 空 | 密码 |
| `QBITTORRENT_TIMEOUT` | `30000` | 单请求超时（毫秒） |
| `QBITTORRENT_VERIFY_SSL` | `true` | `false` 时（仅 https）关闭证书校验并在 stderr 告警 |

## 与 Laravel 版的差异（重要）

- **`list_torrents` 用正确的 v5 字段名**：官方是 `dlspeed` / `upspeed`，
  Laravel 版读 `dl_speed` / `up_speed`（恒为 0）。
- **限速 `-1` / `0` 都视为不限速**，同时保留原始数值字段便于区分。
- **peers 走 `/sync/torrentPeers`**：`/torrents/peers` 端点不存在（404）。
- **`files.progress` 是 0..1 小数**，Laravel 版会再除 100，进度小 100 倍。
- **限速两套口径**：`preferences.dl_limit/up_limit` 是 KiB/s 且 `-1`=不限；
  `/transfer/info` 的 `dl_rate_limit/up_rate_limit` 是 bytes/s 且 `0`=不限。
  本实现字段名带单位后缀。
- **`get_torrent_properties` 的 trackers 非空**：真实调用 `/torrents/trackers` 并排序。

## 实现要点

- 零额外 HTTP 依赖：全局 `fetch`，带 `Referer`/`Origin`（qB 对同源有校验）。
- **会话 cookie 两代都认**：4.x 是 `SID`，5.x 是 `QBT_SID_<WebUI端口>`；
  5.x 登录成功是 `204 + 空体 + Set-Cookie`，4.x 是 `200 + "Ok."`。
- 会话失效（服务重启）自动重登并**重放原请求一次**。
- `/torrents/add` 是唯一需要 multipart 的端点，CLI 的 `--file` 会转成 base64 再走 multipart。
- CLI 与 MCP 共用 `src/tools/index.js` 注册表与 `QbitService`，行为不会分叉。
- 所有失败都不抛给上层：MCP 返回 `isError`，CLI 返回 `{"ok":false,...}` + 退出码 1。

## 真机验证记录（qBittorrent 5.3.0 / WebAPI 2.16.2）

在一次性 linuxserver/qbittorrent 容器上实测（容器已清理）：

- 12 个只读工具全部返回真实数据；本地构造的单文件种子加入后，属性/文件/片段/哈希/peers
  数据一致。
- 12 个写操作工具逐项调用成功，`writeLog` 核对过实际下发的端点与参数。
- CLI 的 `--json`、stdin 管道、`--file`、布尔/数字转型、错误退出码均实测通过。
- 定位过的问题：只认 `SID` cookie 在 5.x 会报「未获得会话 cookie」；改为识别
  `SID` / `QBT_SID_*` 后通过。

### 踩坑：Docker 端口映射与 Host 头校验

qBittorrent 5.x 会校验 `Host` 头的端口。容器 `8080` 映射成宿主端口时，用映射端口访问
会 `401 Unauthorized`，只有 `Host: 127.0.0.1:8080` 才通过。解法：

- 直接用容器 IP 访问（端口与 WebUI 一致）；
- 或 `--network host`；
- 或对齐 WebUI 端口（`ServerDomains` / `HostHeaderValidation=false` 在实测中不足以
  放行端口不一致的请求）。

## 测试

```bash
npm test
```

- `test/mock-qbit-server.js`：mock Web API（登录/SID 失效/写端点记录 `writeLog`）。
- `test/tools.test.js`：12 个只读工具的 InMemoryTransport 断言。
- `test/write-and-cli.test.js`：写操作 + CLI 子进程端到端。
- `test/stdio-e2e.test.js`：MCP stdio 子进程握手与调用。

## 目录结构

```
src/
  index.js            MCP stdio 可执行入口（bin: qbitmcp-mcp）
  cli.js              CLI 可执行入口（bin: qbitmcp）
  server.js           McpServer 装配 + instructions
  config.js           .env / 环境变量加载
  qbit/
    client.js         Web API 客户端（登录、重登、表单/multipart）
    service.js        单例服务（连接信息、登出）
    format.js         字节/时长/百分比格式化
    torrent.js        torrent 字段映射与列表查询构造
    enums.js          tracker 状态、文件优先级、片段状态语义
  tools/
    index.js          28 个工具的注册表（CLI 与 MCP 共用）
    helpers.js        输出与错误包装
    *.js              每个工具一个文件或按域分组
test/
  mock-qbit-server.js 假 qBittorrent 服务（含写端点）
  tools.test.js       只读工具集成测试
  write-and-cli.test.js 写操作 + CLI 端到端
  stdio-e2e.test.js   MCP stdio 端到端
docs/
  AGENTS.md           docs 索引与写作约定
  architecture.md     分层结构、会话登录与重登、错误边界
  tools-reference.md  28 个工具的参数与输出字段表
  api-notes.md        Web API 实测坑位与两套限速口径
```
