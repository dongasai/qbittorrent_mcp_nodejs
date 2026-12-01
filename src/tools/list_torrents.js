/**
 * 列出种子工具：/torrents/info，支持过滤、排序、分类/标签、分页。
 */

import { z } from 'zod';
import { mapTorrent, buildListQuery } from '../qbit/torrent.js';
import { toText, toError, READ_ONLY } from './helpers.js';

const FILTERS = [
  'all',
  'downloading',
  'seeding',
  'completed',
  'stopped',
  'active',
  'inactive',
  'running',
  'stalled',
  'stalled_uploading',
  'stalled_downloading',
  'errored',
];

export const def = {
  name: 'list_torrents',
  title: 'List Torrents',
  description: '获取 qBittorrent 中的种子列表，支持状态过滤、排序、分类/标签过滤和分页，返回可读字段',
  annotations: READ_ONLY,
  inputSchema: {
    filter: z
      .enum(FILTERS)
      .optional()
      .describe(`状态过滤器，可选值：${FILTERS.join(', ')}；默认 all`),
    category: z.string().optional().describe('按分类名称过滤（空字符串表示"无分类"）'),
    tag: z.string().optional().describe('按标签名称过滤（空字符串表示"无标签"）'),
    sort: z
      .string()
      .optional()
      .describe('排序字段，可用响应中的任意字段名，如 name, size, progress, dlspeed, added_on, ratio'),
    reverse: z.boolean().optional().describe('是否反向排序，默认 false'),
    limit: z.number().int().min(1).max(1000).optional().describe('返回数量上限（1-1000），默认 100'),
    offset: z.number().int().min(0).optional().describe('分页偏移量，负数表示从末尾偏移'),
    hashes: z.string().optional().describe('按哈希过滤，多个用 | 分隔'),
  },
};

export async function handler(args, ctx) {
  try {
    const client = await ctx.service.connect();
    const limit = (Number.isInteger(args?.limit) && args.limit >= 1 && args.limit <= 1000) ? args.limit : 100;
    const query = buildListQuery({ ...(args ?? {}), limit });
    const raw = (await client.getJSON('/torrents/info', query)) ?? [];
    const torrents = raw.map(mapTorrent);

    return toText({
      torrents,
      total_count: torrents.length,
      filters_applied: {
        filter: args?.filter ?? 'all',
        category: args?.category ?? null,
        tag: args?.tag ?? null,
        sort: args?.sort ?? null,
        reverse: args?.reverse ?? false,
        limit,
        offset: args?.offset ?? null,
      },
      connection_info: ctx.service.info(),
    });
  } catch (err) {
    return toError('列出种子失败', err);
  }
}
