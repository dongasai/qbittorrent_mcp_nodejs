/**
 * 文件列表工具：/torrents/files，支持分页与总进度统计。
 *
 * v5 的 files 响应中 progress 是 0..1 的小数（百分比/100），
 * 与 Laravel 版把它当百分数除以 100 的写法不同，这里按官方文档口径处理。
 */

import { z } from 'zod';
import { formatBytes } from '../qbit/format.js';
import { filePriority } from '../qbit/enums.js';
import { toText, toError, READ_ONLY } from './helpers.js';

export const def = {
  name: 'get_torrent_contents',
  title: 'Get Torrent Contents',
  description: '获取指定种子的文件列表，包含大小、进度、优先级，支持分页和大种子查询',
  annotations: READ_ONLY,
  inputSchema: {
    hash: z.string().min(1).describe('种子的 SHA1 哈希值'),
    limit: z.number().int().min(1).max(10000).optional().describe('返回文件数量上限'),
    offset: z.number().int().min(0).optional().describe('分页偏移量，默认 0'),
  },
};

export async function handler(args, ctx) {
  const hash = args?.hash;
  try {
    const client = await ctx.service.connect();
    const raw = (await client.getJSON('/torrents/files', { hash })) ?? [];

    const totalSize = raw.reduce((sum, f) => sum + Number(f.size ?? 0), 0);
    const totalDownloaded = raw.reduce(
      (sum, f) => sum + Number(f.size ?? 0) * Number(f.progress ?? 0),
      0,
    );

    let files = raw.map((f) => {
      const progress = Number(f.progress ?? 0);
      return {
        index: f.index ?? 0,
        name: f.name ?? '',
        size: f.size ?? 0,
        formatted_size: formatBytes(f.size ?? 0),
        progress,
        progress_percentage: `${(progress * 100).toFixed(2)}%`,
        priority: f.priority ?? 1,
        priority_description: filePriority(f.priority ?? 1),
        is_seed: f.is_seed ?? progress >= 1,
        piece_range: f.piece_range ?? [],
        availability: f.availability ?? 0,
        path: dirnameOf(f.name ?? ''),
        filename: basenameOf(f.name ?? ''),
      };
    });

    const offset = args?.offset ?? 0;
    const limit = args?.limit ?? null;
    if (limit !== null) files = files.slice(offset, offset + limit);

    return toText({
      success: true,
      torrent_hash: hash,
      files,
      file_count: raw.length,
      total_size: totalSize,
      formatted_total_size: formatBytes(totalSize),
      total_downloaded: Math.round(totalDownloaded),
      formatted_total_downloaded: formatBytes(totalDownloaded),
      overall_progress: totalSize > 0 ? `${((totalDownloaded / totalSize) * 100).toFixed(2)}%` : '0.00%',
      pagination: { limit, offset, returned_count: files.length },
      connection_info: ctx.service.info(),
    });
  } catch (err) {
    return toError('获取种子内容失败', err);
  }
}

function dirnameOf(path) {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
}

function basenameOf(path) {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? path : path.slice(idx + 1);
}
