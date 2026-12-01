/**
 * 片段状态工具：/torrents/pieceStates，返回整数数组（0 未下载 / 1 下载中 / 2 已下载）。
 */

import { z } from 'zod';
import { pieceState } from '../qbit/enums.js';
import { toText, toError, READ_ONLY } from './helpers.js';

export const def = {
  name: 'get_torrent_piece_states',
  title: 'Get Torrent Piece States',
  description: '获取指定种子的片段（piece）状态数组，统计已下载片段比例，支持分页',
  annotations: READ_ONLY,
  inputSchema: {
    hash: z.string().min(1).describe('种子的 SHA1 哈希值'),
    limit: z.number().int().min(1).optional().describe('返回片段数量上限'),
    offset: z.number().int().min(0).optional().describe('分页偏移量，默认 0'),
  },
};

export async function handler(args, ctx) {
  const hash = args?.hash;
  try {
    const client = await ctx.service.connect();
    const raw = (await client.getJSON('/torrents/pieceStates', { hash })) ?? [];

    const totalPieces = Array.isArray(raw) ? raw.length : 0;
    const downloadedPieces = Array.isArray(raw) ? raw.filter((s) => Number(s) === 2).length : 0;

    const offset = args?.offset ?? 0;
    const limit = args?.limit ?? null;
    const slice = Array.isArray(raw)
      ? limit === null
        ? raw.slice(offset)
        : raw.slice(offset, offset + limit)
      : [];

    return toText({
      success: true,
      torrent_hash: hash,
      pieces: slice.map((state, i) => {
        const value = Number(state);
        return {
          index: offset + i,
          state: value,
          state_description: pieceState(value),
          downloaded: value === 2,
        };
      }),
      total_pieces: totalPieces,
      downloaded_pieces: downloadedPieces,
      downloading_pieces: Array.isArray(raw) ? raw.filter((s) => Number(s) === 1).length : 0,
      downloaded_percentage: totalPieces > 0 ? `${((downloadedPieces / totalPieces) * 100).toFixed(2)}%` : '0.00%',
      pagination: { limit, offset, returned_count: slice.length },
      connection_info: ctx.service.info(),
    });
  } catch (err) {
    return toError('获取种子片段状态失败', err);
  }
}
