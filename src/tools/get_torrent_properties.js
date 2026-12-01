/**
 * 种子属性工具：组合 /torrents/properties + /torrents/trackers + /torrents/files。
 */

import { z } from 'zod';
import { formatBytes, formatDuration, formatSpeed, formatTimestamp, sortTrackers } from '../qbit/format.js';
import { mapTorrent } from '../qbit/torrent.js';
import { trackerStatus, filePriority } from '../qbit/enums.js';
import { toText, toError, READ_ONLY } from './helpers.js';

export const def = {
  name: 'get_torrent_properties',
  title: 'Get Torrent Properties',
  description: '获取指定种子的详细属性信息，包括基本信息、网络信息、存储信息、时间信息和文件列表',
  annotations: READ_ONLY,
  inputSchema: {
    hash: z.string().min(1).describe('种子的 SHA1 哈希值'),
    include_files: z.boolean().optional().describe('是否附带文件列表，默认 true'),
  },
};

export async function handler(args, ctx) {
  const hash = args?.hash;
  try {
    const client = await ctx.service.connect();

    const list = (await client.getJSON('/torrents/info', { hashes: hash })) ?? [];
    const torrent = list.find((t) => (t.hash ?? '').toLowerCase() === String(hash).toLowerCase());
    if (!torrent) {
      return toError('获取种子属性失败', new Error(`未找到哈希为 ${hash} 的种子`));
    }

    const props = (await client.getJSON('/torrents/properties', { hash })) ?? {};
    const trackers = (await client.getJSON('/torrents/trackers', { hash })) ?? [];

    let files = [];
    if (args?.include_files !== false) {
      const rawFiles = (await client.getJSON('/torrents/files', { hash })) ?? [];
      files = rawFiles.map((f) => ({
        index: f.index ?? 0,
        name: f.name ?? '',
        size: f.size ?? 0,
        formatted_size: formatBytes(f.size ?? 0),
        progress: f.progress ?? 0,
        progress_percentage: formatPercentOfFraction(f.progress ?? 0),
        priority: f.priority ?? 1,
        priority_description: filePriority(f.priority ?? 1),
        is_seed: f.is_seed ?? false,
        piece_range: f.piece_range ?? [],
        availability: f.availability ?? 0,
        path: dirnameOf(f.name ?? ''),
        filename: basenameOf(f.name ?? ''),
      }));
    }

    return toText({
      torrent_info: mapTorrent(torrent),
      properties: {
        save_path: props.save_path ?? '',
        creation_date: props.creation_date ?? 0,
        creation_time: formatTimestamp(props.creation_date),
        comment: props.comment ?? '',
        total_wasted: props.total_wasted ?? 0,
        formatted_total_wasted: formatBytes(props.total_wasted ?? 0),
        total_uploaded: props.total_uploaded ?? 0,
        formatted_total_uploaded: formatBytes(props.total_uploaded ?? 0),
        total_downloaded: props.total_downloaded ?? 0,
        formatted_total_downloaded: formatBytes(props.total_downloaded ?? 0),
        up_limit: props.up_limit ?? -1,
        formatted_up_limit: formatSpeed(props.up_limit ?? -1),
        dl_limit: props.dl_limit ?? -1,
        formatted_dl_limit: formatSpeed(props.dl_limit ?? -1),
        time_elapsed: props.time_elapsed ?? 0,
        formatted_time_elapsed: formatDuration(props.time_elapsed ?? 0),
        seeding_time: props.seeding_time ?? 0,
        formatted_seeding_time: formatDuration(props.seeding_time ?? 0),
        nb_connections: props.nb_connections ?? 0,
        nb_connections_limit: props.nb_connections_limit ?? 0,
        share_ratio: props.share_ratio ?? 0,
        addition_date: props.addition_date ?? 0,
        completion_date: props.completion_date ?? 0,
        creator: props.created_by ?? '',
        piece_size: props.piece_size ?? 0,
        formatted_piece_size: formatBytes(props.piece_size ?? 0),
        pieces_have: props.pieces_have ?? 0,
        pieces_num: props.pieces_num ?? 0,
        is_private: props.isPrivate ?? false,
        peers: props.peers ?? 0,
        peers_total: props.peers_total ?? 0,
        seeds: props.seeds ?? 0,
        seeds_total: props.seeds_total ?? 0,
        eta: props.eta ?? 0,
        dl_speed: props.dl_speed ?? 0,
        up_speed: props.up_speed ?? 0,
        dl_speed_avg: props.dl_speed_avg ?? 0,
        up_speed_avg: props.up_speed_avg ?? 0,
        reannounce: props.reannounce ?? 0,
      },
      trackers: sortTrackers(trackers).map((t) => ({
        url: t.url ?? '',
        status: t.status ?? 0,
        status_description: trackerStatus(t.status ?? 0),
        tier: t.tier ?? -1,
        peers: t.num_peers ?? 0,
        seeds: t.num_seeds ?? 0,
        leeches: t.num_leeches ?? -1,
        downloaded: t.num_downloaded ?? -1,
        message: t.msg ?? '',
      })),
      files,
      file_count: files.length,
      connection_info: ctx.service.info(),
    });
  } catch (err) {
    return toError('获取种子属性失败', err);
  }
}

/** v5 files 的 progress 是百分比/100 的小数（0..1）。 */
function formatPercentOfFraction(fraction) {
  const n = Number(fraction);
  if (!Number.isFinite(n)) return '0.00%';
  return `${(n * 100).toFixed(2)}%`;
}


function dirnameOf(path) {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
}

function basenameOf(path) {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? path : path.slice(idx + 1);
}
