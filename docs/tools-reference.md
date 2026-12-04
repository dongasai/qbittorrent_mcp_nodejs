# 工具参数与输出字段参考

28 个工具的权威字段表。所有工具输出都是 JSON 文本对象；`*` 表示必填参数。
字段名逐字取自源码与实测输出，未做二次命名。完整参数定义见
`src/tools/*.js` 的 `inputSchema`。

## 通用约定

- `hashes`：种子哈希，多个用 `|` 分隔，或填 `all`；CLI 也接受逗号分隔与数组。
- `hash`（单数）：单个种子哈希。
- 写工具统一返回 `{"success":true,"action":"<工具名>",...,"connection_info":{...}}`。
- `connection_info` 固定含 `server_url` / `username` / `connected` / `application_version`，
  **不含密码**。

## 只读工具（12）

### get_server_info

无参数。输出：

| 字段 | 含义 |
| --- | --- |
| `application_version` | 应用版本字符串，如 `v5.3.0` |
| `api_version` | Web API 版本，如 `2.16.2` |
| `build_info.qt` / `libtorrent` / `boost` / `openssl` / `bitness` | 构建依赖版本与位数 |
| `default_save_path` | 默认保存目录 |
| `connection_config` | 同 `connection_info`，连接快照 |

### get_app_preferences

无参数。输出 `success`、`preferences`、`connection_info`。
`preferences` 分组及字段：

| 分组 | 字段 |
| --- | --- |
| `downloads` | `save_path`, `temp_path_enabled`, `temp_path`, `create_subfolder_enabled`, `start_paused_enabled`, `auto_tmm_enabled`, `max_active_downloads`, `max_active_torrents`, `max_active_uploads`, `max_connec`, `max_connec_per_torrent`, `max_uploads`, `max_uploads_per_torrent`, `queueing_enabled` |
| `speed_limits` | `dl_limit_kib_per_s`, `up_limit_kib_per_s`, `alt_dl_limit_kib_per_s`, `alt_up_limit_kib_per_s`, `scheduler_enabled`（单位 KiB/s，`-1`=不限） |
| `bittorrent` | `dht`, `pex`, `lsd`, `encryption`, `anonymous_mode`, `max_ratio_enabled`, `max_ratio`, `max_seeding_time_enabled`, `max_seeding_time_minutes` |
| `ui` | `locale`, `alternative_webui_enabled`, `web_ui_port`, `web_ui_address`, `use_https` |
| `connection` | `listen_port`, `upnp`, `random_port`, `proxy_type`, `proxy_ip`, `proxy_port`, `ip_filter_enabled` |
| `advanced` | `disk_cache_mib`, `disk_cache_ttl`, `enable_os_cache`, `enable_embedded_tracker`, `embedded_tracker_port`, `async_io_threads`, `file_pool_size`, `save_resume_data_interval` |
| `raw` | qB 原始偏好字典；密码类字段（WebUI/SMTP/DDNS/代理密码）已替换为 `***（已隐藏）` |

### get_global_limits

无参数。输出 `success`、`limits`、`connection_info`。
`limits.download` / `limits.upload` 均为：

| 字段 | 含义 |
| --- | --- |
| `raw_limit_bytes_per_s` | 原始限速，bytes/s；`0`=不限 |
| `is_limited` | 是否有限速 |
| `formatted_limit` | 可读限速，如 `1 MB/s` / `无限制` |
| `limit_level` | 档位：`无限制` / `低速` / `中速` / `高速` 等 |

`limits.summary`：`has_any_limit`、`both_limited`、`both_unlimited`、
`alternative_limits_active`。

### get_main_data

无参数。输出：

| 字段 | 含义 |
| --- | --- |
| `transfer_info.download_speed` / `upload_speed` | 实时速度，bytes/s |
| `transfer_info.download_limit` / `upload_limit` | 限速，bytes/s，`0`=不限 |
| `transfer_info.total_downloaded` / `total_uploaded` | 累计流量，bytes |
| `transfer_info.connection_status` | 连接状态字符串 |
| `transfer_info.dht_nodes` | DHT 节点数 |
| `transfer_info.free_space_on_disk` | 磁盘剩余空间，bytes |
| `formatted_speeds.*` | 速度与限速的可读形式 |
| `formatted_data.total_downloaded` / `total_uploaded` | 累计流量可读形式 |
| `torrent_counts.total` / `categories` / `tags` | 种子/分类/标签数量 |
| `connection_info` | 连接快照 |

### list_torrents

参数：`filter`（12 个枚举：`all`, `downloading`, `seeding`, `completed`, `stopped`,
`active`, `inactive`, `running`, `stalled`, `stalled_uploading`, `stalled_downloading`,
`errored`）、`category`、`tag`、`sort`、`reverse`(bool)、`limit`(1-1000，默认 100)、
`offset`(≥0)、`hashes`。`filter=all` 不会下发给服务端。

输出 `torrents`、`total_count`、`filters_applied`（`filter`/`category`/`tag`/`sort`/
`reverse`/`limit`/`offset`）、`connection_info`。
`torrents[i]` 字段（同时给原始值与 `formatted_*` 可读值）：

| 字段 | 含义 |
| --- | --- |
| `hash` / `name` | 哈希 / 名称 |
| `size` / `total_size` | 大小 / 总大小，bytes |
| `progress` / `progress_percentage` | 进度 0..1 / 百分比字符串 |
| `download_speed` / `upload_speed` | 来自 `dlspeed` / `upspeed`，bytes/s |
| `downloaded` / `uploaded` | 累计下载 / 上传量 |
| `ratio` | 分享率 |
| `state` | qB 状态字符串，如 `stalledDL` |
| `finished` / `stalled` | 是否完成 / 是否停滞（由 state 推导） |
| `priority` / `eta` / `amount_left` | 优先级 / 预计剩余秒数 / 剩余字节 |
| `num_seeds` / `num_complete` / `num_leechs` / `num_incomplete` | 种子/完成者/用户/未完成者数量 |
| `category` / `tags` / `save_path` / `content_path` | 分类 / 标签 / 保存路径 / 内容路径 |
| `added_on` / `added_time` | 添加时间戳 / 可读时间 |
| `completion_on` / `completion_time` | 完成时间戳 / 可读时间（未完成时有特殊值） |
| `last_activity` / `time_active` / `seeding_time` | 活动时间戳 / 活动时长 / 做种时长（秒） |
| `tracker` / `magnet_uri` / `is_private` | 主 tracker / 磁力链接 / 是否私有 |
| `dl_limit` / `up_limit` | 种子限速；`-1`=不限 |
| `max_ratio` | 分享率上限 |
| `downloaded_session` / `uploaded_session` | 本次会话下载/上传量 |
| `force_start` / `sequential_download` / `first_last_piece_prio` / `super_seeding` / `auto_tmm` | 各标志位 |
| `availability` / `reannounce` | 可用度 / 下次重宣告秒数 |

### get_torrent_properties

参数：`hash*`、（可选）`include_files`（bool，默认 true）。
输出：`torrent_info`（基本信息，含 `hash`/`name`/`size`/`formatted_size`/`total_size`/
`formatted_total_size`）、`properties`、`trackers`、`files`、`file_count`、`connection_info`。

`properties` 字段：

| 字段 | 含义 |
| --- | --- |
| `save_path` / `creation_date` / `creation_time` / `comment` | 保存路径 / 创建时间戳 / 可读时间 / 备注 |
| `total_wasted` / `total_uploaded` / `total_downloaded` | 浪费/上传/下载字节（均带 `formatted_*`） |
| `up_limit` / `dl_limit` | 种子限速，带 `formatted_*` |
| `time_elapsed` / `seeding_time` | 已用时间 / 做种时间（秒，带 `formatted_*`） |
| `nb_connections` / `nb_connections_limit` | 当前连接数 / 上限 |
| `share_ratio` / `addition_date` / `completion_date` / `creator` | 分享率 / 添加时间戳 / 完成时间戳 / 创建者 |
| `piece_size` / `pieces_have` / `pieces_num` | 片段大小 / 已有片段数 / 总片段数 |
| `is_private` | 是否私有 |
| `peers` / `peers_total` / `seeds` / `seeds_total` | 连接数与总数 |
| `eta` / `dl_speed` / `up_speed` / `dl_speed_avg` / `up_speed_avg` / `reannounce` | 速度类字段 |

`trackers[i]`：`url`, `status`, `status_description`, `tier`, `peers`, `seeds`, `leeches`,
`downloaded`, `message`。tier 为负（DHT/PeX/LSD）排最后。

`files[i]`：`index`, `name`, `size`, `formatted_size`, `progress`（0..1）,
`progress_percentage`, `priority`, `priority_description`, `is_seed`, `piece_range`,
`availability`, `path`, `filename`。

### get_torrent_trackers

参数：`hash*`。输出：`success`, `torrent_hash`, `trackers`（字段同上）, `tracker_count`,
`working_trackers`, `connection_info`。

### get_torrent_web_seeds

参数：`hash*`。输出：`success`, `torrent_hash`, `web_seeds`（URL 列表）, `web_seed_count`,
`connection_info`。

### get_torrent_contents

参数：`hash*`、`limit`(1-10000)、`offset`(≥0)。输出：`success`, `torrent_hash`, `files`
（字段同 properties 的 files）, `file_count`, `total_size`, `formatted_total_size`,
`total_downloaded`, `formatted_total_downloaded`, `overall_progress`, `pagination`,
`connection_info`。`pagination` = `limit` / `offset` / `returned_count`。

### get_torrent_piece_states

参数：`hash*`、`limit`(≥1)、`offset`(≥0)。输出：`success`, `torrent_hash`, `pieces`,
`total_pieces`, `downloaded_pieces`, `downloading_pieces`, `downloaded_percentage`,
`pagination`, `connection_info`。
`pieces[i]`：`index`, `state`（0 未下载 / 1 下载中 / 2 已下载）, `state_description`,
`downloaded`(bool)。

### get_torrent_piece_hashes

参数：`hash*`、`limit`(≥1)、`offset`(≥0)。输出：`success`, `torrent_hash`, `pieces`,
`total_pieces`, `hash_algorithm`（`SHA1`）, `pagination`, `connection_info`。
`pieces[i]`：`index`, `hash`。

### get_torrent_peers_data

参数：`hash*`。底层走 `/sync/torrentPeers`（不是 `/torrents/peers`，后者 404）。
输出：

| 字段 | 含义 |
| --- | --- |
| `torrent_info` | `hash`, `name`, `size`, `formatted_size`, `state`, `progress_percentage` |
| `peers_data.total_peers` / `active_peers` / `seeding_peers` | Peer 总数 / 活跃数 / 做种数 |
| `peers_data.peers[i].address` / `ip` / `port` | 地址 / IP / 端口 |
| `client` / `connection` / `connection_type` / `country` | 客户端 / 连接类型 / 类型编号 / 国家 |
| `progress` / `progress_percentage` | 对端进度 |
| `download_speed` / `upload_speed` 及 `formatted_*` | 与该 peer 的收发速度 |
| `downloaded` / `uploaded` 及 `formatted_*` | 与该 peer 的累计流量 |
| `flags` | `raw` 位掩码及 `choked`, `interesting`, `on_parole`, `remote_interested`, `remote_choked`, `supports_extensions`, `local_connection` 布尔解析 |
| `flags_desc` / `relevance` | 原始 flags 描述 / 相关性 |
| `statistics` | `total_download_speed`, `total_upload_speed`, `formatted_download_sum`, `formatted_upload_sum`, `total_downloaded`, `total_uploaded`, `average_progress` |
| `full_update` | 是否全量更新 |
| `connection_info` | 连接快照 |

## 写操作工具（15）

### pause_torrents / resume_torrents / recheck_torrents / reannounce_torrents

参数：`hashes*`。对应端点 `/torrents/stop` / `start` / `recheck` / `reannounce`。
输出：`success`, `action`, `hashes`, `message`, `connection_info`。

### delete_torrents

参数：`hashes*`、`confirm*`（必须是 `true`）、`deleteFiles`（bool，默认 false，
`true` 时连已下载文件一起删）。端点 `/torrents/delete`。
输出：`success`, `action`, `hashes`, `delete_files`, `message`, `connection_info`。
未传 `confirm` 时 MCP 由 SDK 校验拒绝，CLI 返回中文错误。

### add_torrent

参数（至少给 `urls` 或 `torrent_base64`）：

| 参数 | 含义 |
| --- | --- |
| `urls` | 地址，多个换行分隔；支持 `magnet:` / `http:` / `https:` / `bc://bt/` |
| `torrent_base64` | `.torrent` 文件 base64；CLI 可用 `--file <路径>` 代替 |
| `savepath` / `category` / `tags` / `rename` | 保存路径 / 分类 / 标签（逗号分隔） / 重命名 |
| `paused` / `skip_checking` / `root_folder` | 布尔选项，默认 false |
| `upLimit` / `dlLimit` | 上传/下载限速，bytes/s，`0`=不限 |
| `ratioLimit` / `seedingTimeLimit` | 分享率 / 做种分钟数 |
| `autoTMM` / `sequentialDownload` / `firstLastPiecePrio` | 布尔选项 |

端点 `/torrents/add`（multipart）。输出：`success`, `action`, `from`
（`urls` / `torrent_base64` / `urls + torrent_base64`）, `server_response`,
`connection_info`。

### set_global_limits

参数：`download_limit_bytes`、`upload_limit_bytes`（至少给一个，≥0，bytes/s，`0`=不限）。
端点 `/transfer/setDownloadLimit` / `/transfer/setUploadLimit`；随后回读
`/transfer/info`。输出：`success`, `action`, `applied.download` / `applied.upload`
（各含 `raw_bytes_per_s`, `formatted`）, `current.download_bytes_per_s` /
`current.upload_bytes_per_s`, `connection_info`。

### toggle_speed_limits

无参数。POST `/transfer/toggleSpeedLimitsMode` 后 GET `/transfer/speedLimitsMode`。
输出：`success`, `action`, `alternative_limits_enabled`(bool), `message`,
`connection_info`。

### set_torrent_limits

参数：`hashes*`；`download_limit_bytes`、`upload_limit_bytes`（≥0, bytes/s）；
`ratio_limit`、`seeding_time_limit`、`inactive_seeding_time_limit`（`-2`=用全局，
`-1`=不限）。按给出的字段分别调 `/torrents/setDownloadLimit`、
`/torrents/setUploadLimit`、`/torrents/setShareLimits`。
输出：`success`, `action`, `hashes`, `applied`, `connection_info`。
5.3 上该端点要求 6 个参数齐全，未提供的限额维度会补 `-2`（沿用全局），
`shareLimitAction` / `shareLimitsMode` 补 `-1`（Default）。详见
[api-notes.md](api-notes.md) 第 8 节。

### set_torrent_category

参数：`hashes*`、`category*`（字符串；`""` 表示清除分类）。端点 `/torrents/setCategory`。
输出含 `category`（清除时为 `(已清除)`）。

### manage_tags

参数：`hashes*`；`add_tags`、`remove_tags`（字符串逗号分隔或数组，至少给一个）。
端点 `/torrents/addTags` / `/torrents/removeTags`。
输出 `applied.added_tags` / `applied.removed_tags`。

### set_torrent_flags

参数：`hashes*`；`force_start`, `super_seeding`, `auto_management`（bool，设值）；
`toggle_sequential_download`, `toggle_first_last_piece_prio`（bool，`true` 时翻转状态）。
端点 `/torrents/setForceStart` / `setSuperSeeding` / `setAutoManagement` /
`toggleSequentialDownload` / `toggleFirstLastPiecePrio`。输出 `applied` 记录实际下发的项。

### set_torrent_location

参数：`hashes*`、`location*`(非空)、`move`(bool，默认 false，是否移动已存在文件)。
端点 `/torrents/setLocation`。输出含 `location`、`move`。

### rename_torrent

参数：`hash*`、`name*`(非空)。只改种子显示名，不改磁盘文件名。
端点 `/torrents/rename`。

### add_trackers

参数：`hash*`、`urls*`（字符串一行一个，或数组）。端点 `/torrents/addTrackers`。
输出含 `tracker_count`。

### set_file_priority

参数：`hash*`、`id*`（文件索引：单个数字、`|`/逗号分隔字符串，或数组）、`priority*`（整数：`0`=不下载, `1`=正常, `6`=高, `7`=最高）。
端点 `/torrents/filePrio`。输出含 `hash`、`id`（归一化后的 `|` 分隔字符串）、`priority`。
