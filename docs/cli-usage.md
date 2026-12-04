# qbitmcp 命令行使用文档

`qbitmcp` 是 qBittorrent Web API v2 的命令行工具，stdout 只输出 JSON，便于终端使用和脚本集成。

## 安装

```bash
npm i -g qbitmcp-nodejs
```

安装后可用 `qbitmcp` 命令。也可在源码目录直接运行：

```bash
node src/cli.js <tool> ...
npm run cli -- <tool> ...
```

## 配置

通过环境变量或 `.env` 文件配置连接信息（环境变量优先）：

```dotenv
QBITTORRENT_URL=http://<host>:<port>/
QBITTORRENT_USERNAME=admin
QBITTORRENT_PASSWORD=your-password
QBITTORRENT_TIMEOUT=30000
QBITTORRENT_VERIFY_SSL=true
```

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `QBITTORRENT_URL` | `http://localhost:8080` | WebUI 地址，不带 `/api/v2` |
| `QBITTORRENT_USERNAME` | 空 | 用户名 |
| `QBITTORRENT_PASSWORD` | 空 | 密码 |
| `QBITTORRENT_TIMEOUT` | `30000` | 单请求超时（毫秒） |
| `QBITTORRENT_VERIFY_SSL` | `true` | `false` 时仅 https 关闭证书校验 |

## 命令格式

### 查看帮助与工具列表

```bash
qbitmcp --help
qbitmcp tools
```

### 直接调用工具

```bash
qbitmcp <tool> [--key value ...]
```

示例：

```bash
qbitmcp get_server_info
qbitmcp list_torrents --filter downloading --limit 10
qbitmcp get_torrent_properties --hash <hash>
```

### 使用 JSON 调用

```bash
qbitmcp call <tool> --json '{"key":"value"}'
qbitmcp --json '{"tool":"list_torrents","arguments":{"limit":2}}'
echo '{"tool":"get_server_info","arguments":{}}' | qbitmcp
echo '{"name":"get_global_limits","arguments":{}}' | qbitmcp --json -
```

支持的 JSON 形状：

- `{"tool":"<name>","arguments":{...}}`
- `{"name":"<name>","arguments":{...}}`
- `{"method":"tools/call","params":{"name":"<name>","arguments":{...}}}`
- 命令行已指定工具名时，可直接传裸参数对象：`qbitmcp list_torrents --json '{"filter":"downloading"}'`

## 全局选项

| 选项 | 说明 |
| --- | --- |
| `--url <url>` | 覆盖 `QBITTORRENT_URL` |
| `--username <name>` | 覆盖 `QBITTORRENT_USERNAME` |
| `--password <pass>` | 覆盖 `QBITTORRENT_PASSWORD` |
| `--timeout <ms>` | 覆盖超时（毫秒） |
| `--insecure` | 跳过 TLS 证书校验 |
| `--compact` | 输出单行 JSON |
| `--json <obj\|->` | 从 JSON 字符串或 stdin 读取 |
| `--stdin` | 从 stdin 读取 JSON |
| `--help`, `-h` | 输出 JSON 用法说明 |

## 参数规则

- 参数名支持 `--api-key`、`--api_key`、`--apiKey`。
- 布尔值：`--confirm` 等价 `--confirm=true`，`--no-force-start` 等价 `--force_start=false`。
- 数字、布尔按工具 schema 自动转型。
- 数组/对象可传 JSON 字面量，如 `--urls '["http://t1","http://t2"]'`。
- `hashes` 支持 `|` 分隔、逗号分隔或数组；部分工具支持 `all`。
- `list_torrents` 的 `limit` 默认 100（范围 1-1000）。
- `add_torrent` 可用 `--file <本地.torrent>` 代替 `--torrent_base64`。

## 输出约定

- 成功：stdout 输出工具结果 JSON。
- 失败：stdout 输出 `{"ok":false,"error":"..."}`，退出码为 `1`。
- 诊断信息走 stderr，不污染 stdout。

## 常用示例

### 查询

```bash
# 服务信息
qbitmcp get_server_info

# 全局传输统计
qbitmcp get_main_data

# 全局限速与 WebUI 偏好
qbitmcp get_global_limits
qbitmcp get_app_preferences

# 种子列表
qbitmcp list_torrents --limit 10
qbitmcp list_torrents --filter downloading --sort dlspeed --reverse --limit 20
qbitmcp list_torrents --category movies --tag 4k

# 单个种子详情
qbitmcp get_torrent_properties --hash <hash>
qbitmcp get_torrent_trackers --hash <hash>
qbitmcp get_torrent_web_seeds --hash <hash>
qbitmcp get_torrent_contents --hash <hash> --limit 100 --offset 0
qbitmcp get_torrent_peers_data --hash <hash>
qbitmcp get_torrent_piece_states --hash <hash>
qbitmcp get_torrent_piece_hashes --hash <hash>
```

### 操作

```bash
# 暂停 / 继续 / 校验 / 重新宣告
qbitmcp pause_torrents --hashes "<hash>"
qbitmcp resume_torrents --hashes "<hash>|<hash2>"
qbitmcp recheck_torrents --hashes "<hash>"
qbitmcp reannounce_torrents --hashes all

# 删除（不可逆，必须显式 --confirm）
qbitmcp delete_torrents --hashes "<hash>" --confirm
qbitmcp delete_torrents --hashes "<hash>" --confirm --delete-files

# 添加种子
qbitmcp add_torrent --urls "magnet:?xt=urn:btih:<hash>"
qbitmcp add_torrent --file ./example.torrent --paused --category test

# 全局限速（bytes/s，0=不限速）
qbitmcp set_global_limits --download_limit_bytes 1048576 --upload_limit_bytes 0
qbitmcp toggle_speed_limits

# 单种子设置
qbitmcp set_torrent_limits --hashes "<hash>" --download_limit_bytes 1024
qbitmcp set_torrent_category --hashes "<hash>" --category linux
qbitmcp manage_tags --hashes "<hash>" --add_tags "a,b" --remove_tags "old"
qbitmcp set_torrent_location --hashes "<hash>" --location "/downloads/new" --move
qbitmcp set_torrent_flags --hashes "<hash>" --auto_management true --super_seeding true
qbitmcp set_torrent_flags --hashes "<hash>" --force_start true
qbitmcp set_torrent_flags --hashes "<hash>" --toggle_sequential_download
qbitmcp set_torrent_flags --hashes "<hash>" --toggle_first_last_piece_prio
qbitmcp rename_torrent --hash "<hash>" --name "new-name"
qbitmcp add_trackers --hash "<hash>" --urls "http://t1/announce\nhttp://t2/announce"

# 文件优先级（0=不下载, 1=正常, 6=高, 7=最高）
qbitmcp set_file_priority --hash "<hash>" --id 0,2 --priority 7
qbitmcp set_file_priority --hash "<hash>" --id '[0,1,2]' --priority 0
```

### 子命令帮助

```bash
qbitmcp set_file_priority --help    # 输出该工具的参数 JSON Schema 与入参示例
```

### 脚本集成

```bash
# 提取字段
qbitmcp list_torrents --limit 5 --compact | jq '.torrents[] | {name, state, progress_percentage}'

# 判断退出码
if out=$(qbitmcp pause_torrents --hashes "<hash>" --compact); then
  echo "$out" | jq .
else
  echo "failed" >&2
fi

# 从文件读取 JSON 调用
qbitmcp --json - < payload.json
```
