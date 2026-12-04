/**
 * MCP 服务器装配：把 tools 注册表挂到 McpServer 上，stdio 传输启动。
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { tools } from './tools/index.js';
import { QbitService } from './qbit/service.js';
import { config, envFile } from './config.js';

const INSTRUCTIONS = `# qBittorrent MCP 服务器（Node.js）

用于查询和管理 qBittorrent 下载任务的 MCP 服务器，通过 Web API v2 与 qBittorrent 通信。

## 可用工具（28 个，全部输出 JSON）

### 只读
- get_server_info：应用版本 / API 版本 / 构建信息 / 默认保存路径
- get_app_preferences：应用偏好设置（敏感字段已打码）
- get_global_limits：全局上传/下载限速（bytes/s 口径，0 表示不限速）
- get_main_data：全局传输统计（实时速度、累计流量、连接状态、种子计数）
- list_torrents：种子列表，支持 filter/category/tag/sort/reverse/limit/offset/hashes
- get_torrent_properties：种子属性 + trackers + 文件列表
- get_torrent_trackers：Tracker 列表与状态
- get_torrent_web_seeds：Web Seed 列表
- get_torrent_contents：文件列表（支持分页）
- get_torrent_piece_states：片段状态数组（0 未下载 / 1 下载中 / 2 已下载）
- get_torrent_piece_hashes：片段 SHA1 哈希
- get_torrent_peers_data：Peer 连接列表与统计

### 写操作
- pause_torrents / resume_torrents / recheck_torrents / reannounce_torrents：批量动作
- delete_torrents：删除（不可逆，必须显式 confirm=true）
- add_torrent：用 urls 或 torrent_base64 添加种子
- set_global_limits：设置全局限速（bytes/s，0=不限速）
- toggle_speed_limits：切换备选速度限制模式
- set_torrent_limits / set_torrent_category / manage_tags / set_torrent_flags：种子属性批量修改
- set_torrent_location / rename_torrent / add_trackers：路径、名称、tracker

hashes 多个用 \`|\` 分隔或填 all。写操作返回 {success:true, action, ...}，失败为 isError。

## 配置
通过环境变量或工作目录/包目录下的 .env 提供：
QBITTORRENT_URL、QBITTORRENT_USERNAME、QBITTORRENT_PASSWORD、
QBITTORRENT_TIMEOUT（毫秒，默认 30000）、QBITTORRENT_VERIFY_SSL（false 时放行自签证书）。

## 说明
- 首次调用时自动登录，会话 cookie 失效会自动重登一次（4.x 为 SID，5.x 为 QBT_SID_*）。
- 所有输出为中文可读字段 + 原始数值，方便直接判断与二次计算。
`;

/** 构造 MCP 服务器（不启动传输，便于测试注入 InMemoryTransport）。 */
export function createServer(settings = config) {
  const service = new QbitService(settings);
  const server = new McpServer(
    { name: 'qBittorrentMcp', version: '0.2.0' },
    { instructions: INSTRUCTIONS },
  );

  for (const { def, handler } of tools) {
    server.registerTool(
      def.name,
      {
        title: def.title,
        description: def.description,
        inputSchema: def.inputSchema ?? {},
        annotations: def.annotations,
      },
      async (args) => handler(args, { service }),
    );
  }

  server.server.onclose = () => {
    void service.close();
  };

  return { server, service };
}

/** 以 stdio 启动（自助运行 / npx 入口）。 */
export async function runStdio(logger = (msg) => process.stderr.write(`${msg}\n`)) {
  const { server } = createServer(config);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  const where = envFile ? `（配置文件 ${envFile}）` : '（未找到 .env，使用环境变量）';
  logger(`qbitmcp 已启动：${config.url} ${where}`);
  return server;
}
