/**
 * 片段哈希工具：/torrents/pieceHashes，返回 SHA1 字符串数组。
 */

import { z } from 'zod';
import { toText, toError, READ_ONLY } from './helpers.js';

export const def = {
  name: 'get_torrent_piece_hashes',
  title: 'Get Torrent Piece Hashes',
  description: '获取指定种子的片段哈希列表（SHA1），用于完整性校验，支持分页',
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
    const raw = (await client.getJSON('/torrents/pieceHashes', { hash })) ?? [];
    const totalPieces = Array.isArray(raw) ? raw.length : 0;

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
      pieces: slice.map((hashValue, i) => ({ index: offset + i, hash: hashValue })),
      total_pieces: totalPieces,
      hash_algorithm: 'SHA1',
      pagination: { limit, offset, returned_count: slice.length },
      connection_info: ctx.service.info(),
    });
  } catch (err) {
    return toError('获取种子片段哈希失败', err);
  }
}
