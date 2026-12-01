/**
 * Web Seed 列表工具：/torrents/webseeds。
 */

import { z } from 'zod';
import { toText, toError, READ_ONLY } from './helpers.js';

export const def = {
  name: 'get_torrent_web_seeds',
  title: 'Get Torrent Web Seeds',
  description: '获取指定种子的 Web Seed（HTTP 源）列表',
  annotations: READ_ONLY,
  inputSchema: {
    hash: z.string().min(1).describe('种子的 SHA1 哈希值'),
  },
};

export async function handler(args, ctx) {
  const hash = args?.hash;
  try {
    const client = await ctx.service.connect();
    const raw = (await client.getJSON('/torrents/webseeds', { hash })) ?? [];
    const webSeeds = raw.map((w) => ({ url: w.url ?? '' }));

    return toText({
      success: true,
      torrent_hash: hash,
      web_seeds: webSeeds,
      web_seed_count: webSeeds.length,
      connection_info: ctx.service.info(),
    });
  } catch (err) {
    return toError('获取种子 Web Seeds 失败', err);
  }
}
