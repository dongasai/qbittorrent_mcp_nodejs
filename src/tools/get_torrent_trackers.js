/**
 * Tracker 列表工具：/torrents/trackers。
 */

import { z } from 'zod';
import { sortTrackers } from '../qbit/format.js';
import { trackerStatus } from '../qbit/enums.js';
import { toText, toError, READ_ONLY } from './helpers.js';

export const def = {
  name: 'get_torrent_trackers',
  title: 'Get Torrent Trackers',
  description: '获取指定种子的所有 Tracker 信息，包括 URL、状态、层级和连接统计数据',
  annotations: READ_ONLY,
  inputSchema: {
    hash: z.string().min(1).describe('种子的 SHA1 哈希值'),
  },
};

export async function handler(args, ctx) {
  const hash = args?.hash;
  try {
    const client = await ctx.service.connect();
    const raw = (await client.getJSON('/torrents/trackers', { hash })) ?? [];
    const trackers = sortTrackers(raw).map((t) => ({
      url: t.url ?? '',
      status: t.status ?? 0,
      status_description: trackerStatus(t.status ?? 0),
      tier: t.tier ?? -1,
      peers: t.num_peers ?? 0,
      seeds: t.num_seeds ?? 0,
      leeches: t.num_leeches ?? -1,
      downloaded: t.num_downloaded ?? -1,
      message: t.msg ?? '',
    }));

    return toText({
      success: true,
      torrent_hash: hash,
      trackers,
      tracker_count: trackers.length,
      working_trackers: trackers.filter((t) => t.status === 2).length,
      connection_info: ctx.service.info(),
    });
  } catch (err) {
    return toError('获取种子 Tracker 失败', err);
  }
}
