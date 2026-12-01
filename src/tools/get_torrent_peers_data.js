/**
 * Peers 数据工具：/sync/torrentPeers?hash=...&rid=0
 *
 * 注意：qBittorrent 没有 /torrents/peers 端点（Laravel 版用的那个路径实际会 404），
 * peers 数据走 Sync API 的 torrentPeers。响应形如：
 *   { rid, peers: { "1.2.3.4:6881": { client, connection, flags, flags_desc, progress, dl_speed, up_speed, ... } } }
 * 其中 flags 为位掩码整数（部分版本为字符串），flags_desc 是 "D S" 之类的可视化标记。
 */

import { z } from 'zod';
import { formatBytes } from '../qbit/format.js';
import { toText, toError, READ_ONLY } from './helpers.js';

/** 位掩码语义（libtorrent peer flags 的 qBt 映射，取值与常见实现一致）。 */
const FLAG_BITS = [
  [0x01, 'choked'],
  [0x02, 'interesting'],
  [0x04, 'on_parole'],
  [0x08, 'remote_interested'],
  [0x10, 'remote_choked'],
  [0x20, 'supports_extensions'],
  [0x40, 'local_connection'],
];

export const def = {
  name: 'get_torrent_peers_data',
  title: 'Get Torrent Peers Data',
  description: '获取指定种子的 Peer 连接信息，包括节点列表、客户端、连接状态、传输速度和进度统计',
  annotations: READ_ONLY,
  inputSchema: {
    hash: z.string().min(1).describe('种子的 SHA1 哈希值'),
  },
};

export async function handler(args, ctx) {
  const hash = args?.hash;
  try {
    const client = await ctx.service.connect();

    const list = (await client.getJSON('/torrents/info', { hashes: hash })) ?? [];
    const torrent = list.find((t) => (t.hash ?? '').toLowerCase() === String(hash).toLowerCase());
    if (!torrent) {
      return toError('获取种子节点数据失败', new Error(`种子不存在或无法访问: ${hash}`));
    }

    const data = (await client.getJSON('/sync/torrentPeers', { hash, rid: 0 })) ?? {};
    const peerMap = data.peers ?? {};

    const peers = Object.entries(peerMap).map(([key, p]) => {
      const [ip, portText] = splitHostPort(key);
      const flags = typeof p.flags === 'number' ? p.flags : Number.parseInt(p.flags, 10);
      return {
        address: key,
        ip: p.ip ?? ip,
        port: Number(p.port ?? portText ?? 0),
        client: p.client ?? '',
        progress: p.progress ?? 0,
        progress_percentage: `${(Number(p.progress ?? 0) * 100).toFixed(2)}%`,
        download_speed: p.dl_speed ?? 0,
        upload_speed: p.up_speed ?? 0,
        formatted_download_speed: `${formatBytes(p.dl_speed ?? 0)}/s`,
        formatted_upload_speed: `${formatBytes(p.up_speed ?? 0)}/s`,
        downloaded: p.downloaded ?? 0,
        uploaded: p.uploaded ?? 0,
        formatted_downloaded: formatBytes(p.downloaded ?? 0),
        formatted_uploaded: formatBytes(p.uploaded ?? 0),
        connection: p.connection ?? '',
        connection_type: p.connection_type ?? null,
        country: p.country ?? '',
        flags_desc: p.flags_desc ?? '',
        flags: Number.isFinite(flags) ? decodeFlags(flags) : null,
        relevance: p.relevance ?? 0,
      };
    });

    const totalDown = peers.reduce((s, p) => s + Number(p.download_speed), 0);
    const totalUp = peers.reduce((s, p) => s + Number(p.upload_speed), 0);

    return toText({
      torrent_info: {
        hash: torrent.hash ?? hash,
        name: torrent.name ?? '',
        size: torrent.size ?? 0,
        formatted_size: formatBytes(torrent.size ?? 0),
        state: torrent.state ?? '',
        progress_percentage: `${(Number(torrent.progress ?? 0) * 100).toFixed(2)}%`,
      },
      peers_data: {
        total_peers: peers.length,
        active_peers: peers.filter((p) => !(p.flags?.choked ?? false)).length,
        seeding_peers: peers.filter((p) => Number(p.progress) >= 1).length,
        peers,
      },
      statistics: {
        total_download_speed: totalDown,
        total_upload_speed: totalUp,
        formatted_download_sum: `${formatBytes(totalDown)}/s`,
        formatted_upload_sum: `${formatBytes(totalUp)}/s`,
        total_downloaded: peers.reduce((s, p) => s + Number(p.downloaded), 0),
        total_uploaded: peers.reduce((s, p) => s + Number(p.uploaded), 0),
        average_progress:
          peers.length > 0 ? peers.reduce((s, p) => s + Number(p.progress), 0) / peers.length : 0,
      },
      full_update: data.full_update ?? null,
      connection_info: ctx.service.info(),
    });
  } catch (err) {
    return toError('获取种子节点数据失败', err);
  }
}

/** "1.2.3.4:6881" 或 "[::1]:6881" → [ip, port] */
function splitHostPort(key) {
  const idx = key.lastIndexOf(':');
  if (idx === -1) return [key, null];
  return [key.slice(0, idx).replace(/^\[|\]$/g, ''), key.slice(idx + 1)];
}

/** 位掩码转语义对象。 */
function decodeFlags(mask) {
  const out = { raw: mask };
  for (const [bit, name] of FLAG_BITS) out[name] = (mask & bit) !== 0;
  return out;
}
