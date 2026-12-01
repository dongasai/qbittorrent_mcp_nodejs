/**
 * 全局传输统计工具：对应 Laravel 版的 get_main_data（/transfer/info + /sync/maindata 的 server_state）。
 */

import { formatBytes, formatSpeed } from '../qbit/format.js';
import { toText, toError, READ_ONLY } from './helpers.js';

export const def = {
  name: 'get_main_data',
  title: 'Get qBittorrent Main Data',
  description: '获取 qBittorrent 的全局传输信息和统计数据，包括实时速度、限制、累计流量和连接状态',
  annotations: READ_ONLY,
  inputSchema: {},
};

export async function handler(_args, ctx) {
  try {
    const client = await ctx.service.connect();
    const info = (await client.getJSON('/transfer/info')) || {};
    const sync = (await client.getJSON('/sync/maindata', { rid: 0 })) || {};
    const state = sync.server_state || {};

    const pick = (key) => info[key] ?? state[key] ?? 0;

    return toText({
      transfer_info: {
        download_speed: pick('dl_info_speed'),
        upload_speed: pick('up_info_speed'),
        download_limit: pick('dl_rate_limit'),
        upload_limit: pick('up_rate_limit'),
        total_downloaded: pick('dl_info_data'),
        total_uploaded: pick('up_info_data'),
        connection_status: info.connection_status ?? state.connection_status ?? 'unknown',
        dht_nodes: pick('dht_nodes'),
        free_space_on_disk: pick('free_space_on_disk'),
      },
      formatted_speeds: {
        download_speed: `${formatBytes(pick('dl_info_speed'))}/s`,
        upload_speed: `${formatBytes(pick('up_info_speed'))}/s`,
        download_limit: formatSpeed(pick('dl_rate_limit')),
        upload_limit: formatSpeed(pick('up_rate_limit')),
      },
      formatted_data: {
        total_downloaded: formatBytes(pick('dl_info_data')),
        total_uploaded: formatBytes(pick('up_info_data')),
      },
      torrent_counts: {
        total: Object.keys(sync.torrents || {}).length,
        categories: Object.keys(sync.categories || {}).length,
        tags: Array.isArray(sync.tags) ? sync.tags.length : 0,
      },
      connection_info: ctx.service.info(),
    });
  } catch (err) {
    return toError('获取主要数据失败', err);
  }
}
