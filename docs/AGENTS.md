[根目录](../AGENTS.md) > **docs**

# docs — 参考文档

本目录存放 qbitmcp-nodejs 的实现细节文档，**不是**使用手册。面向新接手的人或未来的自己，
回答「这套 MCP 服务器内部怎么运作、输出字段从哪来、哪些坑已经踩过」。

日常使用看根目录的 [README.md](../README.md) 就够了。

## 文档清单

| 文件 | 内容 | 什么时候看 |
| --- | --- | --- |
| [architecture.md](architecture.md) | 分层结构、会话登录与重登、错误边界、工具注册方式 | 要改代码、加工具、换传输方式时 |
| [tools-reference.md](tools-reference.md) | 28 个工具的完整参数与输出字段表（含取值口径） | 要写客户端调用、对字段含义有疑问时 |
| [api-notes.md](api-notes.md) | qBittorrent Web API v2 的实测坑位与两套限速口径 | 输出数值看着不对、接新版本 qB 时 |
| [cli-usage.md](cli-usage.md) | CLI 安装、配置、命令形式、参数转型、输出约定与常用示例 | 要从命令行/脚本调用 qbitmcp 时 |

三份文档都从源码与实测结果反推，**不引用第三方二次转述**。

## 模块职责

纯静态 Markdown，不被代码加载，也不参与 `npm test`。唯一的「被引用」是根 README 的
「目录结构」小节与本文档清单。

## 关键依赖与配置

- 文档里出现的 API 端点、字段名以 `php_qbittirrent/qbit_wiki/WebUI-API-(qBittorrent-5.0).md`
  为权威来源，该文件是上游 wiki 的本地抄录，**版本锁定 5.0**（实测环境实际跑的是 5.3.0 /
  WebAPI 2.16.2，差异已在 api-notes.md 记录）。
- 代码侧事实（文件行数、函数名）以本仓库 `src/` 为准；数值类内容落笔前现场跑过代码核对。

## 常见问题 (FAQ)

- **CLI 和 MCP 的工具会不一致吗？** 不会。两者都从 `src/tools/index.js` 读同一份注册表；
  新增工具只改 tools 目录，不要给 CLI 单独维护清单。
- **README 和 docs 讲重复了怎么办？** README 讲「怎么用」，docs 讲「为什么是这样」。
  同一事实两处都写时，以 docs 的字段表为准（它附了取值来源与实测依据）。
- **文档里能贴本机路径吗？** 不能。本仓库文档约定不写具体机器路径与宿主 IP，
  示例一律用占位符如 `http://<host>:<port>/`。

## 相关文件清单

| 文件 | 说明 |
| --- | --- |
| [architecture.md](architecture.md) | 分层与运行时行为 |
| [tools-reference.md](tools-reference.md) | 28 个工具参数/字段参考 |
| [api-notes.md](api-notes.md) | Web API 实测坑位 |
| [cli-usage.md](cli-usage.md) | CLI 使用说明与脚本集成示例 |

## 变更记录 (Changelog)

- **2026-12-04T09:15:00+0800** — [cli-usage.md](cli-usage.md) 补 `set_file_priority` 示例与子命令帮助小节；查询/操作示例补齐 `get_app_preferences`、`get_torrent_web_seeds`、`get_torrent_piece_states`、`get_torrent_piece_hashes`、`set_torrent_flags`，覆盖全部 28 个工具。
- **2026-12-04T09:05:00+0800** — 版本升至 0.2.2（新增 `set_file_priority`）；工具总数 28（12 只读 + 16 写）。
- **2026-12-04T08:58:00+0800** — [tools-reference.md](tools-reference.md) 新增 `set_file_priority` 参数/字段说明；工具总数改为 28（12 只读 + 16 写）。
- **2026-12-02T01:36:09+0800** — `list_torrents` 默认 `limit=100`；CLI 子命令 `--help` 输出参数 schema/入参示例；版本升至 0.2.1。
- **2026-12-01T12:57:09+0800** — 新增 [cli-usage.md](cli-usage.md) CLI 使用文档；更新文档清单与相关文件表。
- **2026-12-01T04:49:46+0000** — init-architect 续扫：修正面包屑指向根 `AGENTS.md`，纳入全仓架构文档体系与 `.agents/index.json`。
- **2026-11-11T16:30+0800** — 首次创建 docs 目录；当时代码为 12 个只读工具。
- **2026-11-27T13:10+0800** — 补齐三份文档并改写为 CLI + MCP 双入口、28 个工具
  （12 只读 + 16 写操作）；对应 `npm test` 43 项全过。
