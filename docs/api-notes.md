# Web API v2 实测坑位

权威来源：`php_qbittirrent/qbit_wiki/WebUI-API-(qBittorrent-5.0).md`（本地抄录，版本锁定 5.0）。
本文只记**与直觉不符、会被文档误导或实测证伪**的点。字段全表见
[tools-reference.md](tools-reference.md)。

## 1. 会话 cookie 有两代

| 版本 | 登录响应 | cookie 名 |
| --- | --- | --- |
| 4.x | `200 + "Ok."` | `SID` |
| 5.x | `204 + 空体` | `QBT_SID_<WebUI端口>` |

只认 `SID` 会在 5.x 上报「未获得会话 cookie」——这是早期实现实测踩到的坑。
客户端现在按 **cookie 名前缀**识别（`SID` 或 `/^QBT_SID_/`），并保存 `{name, value}`，
后续请求用同一个名字回填 `Cookie` 头。

5.x 的登录响应没有 body，所以不能用响应文本判断成功，必须看 `Set-Cookie`。

## 2. Host 头端口校验（Docker 映射必踩）

qBittorrent 5.x 会检查 `Host` 头的端口是否等于 WebUI 端口。把容器 `8080` 映射到
宿主另一个端口后，用映射端口访问 `/api/v2/auth/login` 返回 `401 Unauthorized`
（body `Unauthorized`），即使用正确密码；把 Host 头改成 `127.0.0.1:8080` 就返回 `204`。

实测可行解法：

- 直接用容器 IP + 容器端口访问；
- `--network host` 让端口一致；
- 对齐 WebUI 端口。

配置 `ServerDomains=*` 和 `HostHeaderValidation=false` 在本机实验中**不足以**
放行端口不一致的请求，不要指望它。这与本项目的 MCP 实现无关，只影响部署。

## 3. 两套限速口径，单位不同

| 来源 | 字段 | 单位 | 不限速值 |
| --- | --- | --- | --- |
| `/torrents/info` | `dl_limit` / `up_limit` | bytes/s | `-1` |
| `/app/preferences` | `dl_limit` / `up_limit` | **KiB/s** | `-1` |
| `/transfer/info` | `dl_rate_limit` / `up_rate_limit` | bytes/s | `0` |
| `/transfer/setDownloadLimit` 等 | `limit` | bytes/s | `0` |
| `/torrents/setDownloadLimit` 等 | `limit` | bytes/s | `0` |

Laravel 版把 `-1` 当作可格式化数值，本实现把 `-1` 与 `0` 都归为「无限制」，
并保留原始字段以便区分。字段名带 `bytes_per_s` / `kib_per_s` 后缀就是为了防止混用。

## 4. 字段名的实测差异

- `/torrents/info` 的速度字段是 **`dlspeed` / `upspeed`**，不是 `dl_speed` / `up_speed`。
  Laravel 版读后者，取值恒为 0。
- `/torrents/files` 的 `progress` 本来就是 **0..1 小数**。Laravel 版又除 100，
  导致进度小 100 倍。
- `/torrents/properties` 的速度字段确实是 `dl_speed` / `up_speed`（有下划线）——
  与列表接口的命名规则不同，别按一个规律推。
- `/torrents/properties` 的 `share_ratio` 是分享率；列表里对应字段叫 `ratio`。

## 5. Peer 端点不存在

`/torrents/peers` 返回 404，qBittorrent 没有这个端点。正确来源是
`/sync/torrentPeers?hash=<hash>`，返回 `{rid, full_update, peers}`，peers 是以
`ip:port` 为 key 的对象。`flags` 是位掩码：

| 位 | 含义 |
| --- | --- |
| `0x01` | choked（本地被阻塞） |
| `0x02` | interesting（本地感兴趣） |
| `0x04` | on parole |
| `0x08` | remote interested |
| `0x10` | remote choked |
| `0x20` | supports extensions |
| `0x40` | local connection（入站） |

## 6. 写接口的响应约定

绝大多数写端点成功时返回 `200 + 空体`，**不能靠 body 判断成败**，也不能靠 body
判断参数是否生效。本实现统一包装 `{success:true, action, ...}`，并在可能的情况下
回读状态（如 `toggle_speed_limits` 回读 `/transfer/speedLimitsMode`，
`set_global_limits` 回读 `/transfer/info`）。

失败码（需要按端点处理）：

- `setCategory`：`409` 分类不存在；
- `setLocation`：`400` 路径为空、`403` 无写权限、`409` 无法创建目录；
- `rename`：`404` hash 无效、`409` 名称为空；
- `setShareLimits`：`400` 缺参数；
- `torrents/add`：`415` torrent 文件无效。

## 7. 添加种子只有它是 multipart

`/torrents/add` 需要 `multipart/form-data`：
`urls`（换行分隔）或 `torrents`（原始 .torrent 字节，可重复）二选一，
外加 `savepath` / `category` / `tags` / `paused` / `dlLimit` 等可选字段。
用全局 `fetch` + `FormData` + `Blob` 即可，不要手写 `Content-Type`（boundary 由 fetch 生成）。

CLI 的 `--file <path>` 只是本地读文件转 base64 的糖；MCP 侧只收 `torrent_base64`
字符串，不会读服务端本地文件。

## 8. 分享限额的负值语义与 5.3 的必需参数

`/torrents/setShareLimits` 的三个限额参数：

| 值 | 含义 |
| --- | --- |
| `-2` | 使用全局设置 |
| `-1` | 不限 |
| ≥0 | 具体上限（`ratioLimit` 为浮点，另两个单位为分钟） |

**5.3 实测变化**：上游 wiki（锁 5.0）只列三个限额参数，但 5.3 的
`TorrentsController::setShareLimitsAction()` 用 `requireParams` 强制要求 **6 个参数**：
`hashes`、`ratioLimit`、`seedingTimeLimit`、`inactiveSeedingTimeLimit`、
`shareLimitAction`、`shareLimitsMode`。缺任意一个返回 `400 Missing required parameters`。

后两个的枚举值（取自上游 `src/base/bittorrent/sharelimits.h`）：

| 参数 | 值 |
| --- | --- |
| `shareLimitAction` | `-1` Default / `0` Stop / `1` Remove / `2` EnableSuperSeeding / `3` RemoveWithContent |
| `shareLimitsMode` | `-1` Default / `0` MatchAny / `1` MatchAll |

本实现未提供的维度一律填 `-2`（沿用全局），两个枚举填 `-1`（Default），
避免误改用户原有设置。

## 9. 会话过期与重登

qBittorrent 重启后旧 SID 失效，已认证请求返回 `401` 或 `403`。客户端处理：
清空 session → `login()` → 重放原请求一次（带 `retry:false` 防循环）。
**登录请求自身的 `403` 不重试**，那表示失败次数过多被封 IP，直接给中文提示。

## 10. 版本对照

本地 wiki 锁 5.0（WebAPI 2.11.4），实测容器是 5.3.0（WebAPI 2.16.2）。
本次用到的端点与字段在两版本间一致；wiki 里有些较新字段（如
`inactiveSeedingTimeLimit`）在 4.1 文档里没有，接老版本时应视为可选参数。
