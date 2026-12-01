/**
 * 种子字段归一化：把 qBittorrent 5.0 的 `/torrents/info` 字段映射成
 * Laravel 版 MCP 使用的输出结构（含可读字段）。
 *
 * 注意字段名差异（v5 官方文档为准）：
 *   dlspeed / upspeed（不是 dl_speed / up_speed）
 *   dl_limit / up_limit 为 -1 表示不限制
 *   progress 为 0..1 的小数
 */

import { formatBytes, formatPercent, formatSpeed, formatTimestamp } from './format.js';

/** 判断状态是否已"完成"（做种相关状态）。 */
function isFinished(state) {
  return ['uploading', 'stalledUP', 'queuedUP', 'forcedUP', 'pausedUP', 'checkingUP', 'completed'].includes(state);
}

/** 判断状态是否停滞。 */
function isStalled(state) {
  return typeof state === 'string' && state.startsWith('stalled');
}

/** 把单个 torrent 对象转换为输出结构。 */
export function mapTorrent(t) {
  const dlLimit = Number(t.dl_limit ?? -1);
  const upLimit = Number(t.up_limit ?? -1);

  return {
    hash: t.hash ?? '',
    name: t.name ?? '',
    size: t.size ?? 0,
    formatted_size: formatBytes(t.size ?? 0),
    total_size: t.total_size ?? 0,
    formatted_total_size: formatBytes(t.total_size ?? 0),
    progress: t.progress ?? 0,
    progress_percentage: formatPercent(t.progress ?? 0),
    download_speed: t.dlspeed ?? 0,
    formatted_download_speed: `${formatBytes(t.dlspeed ?? 0)}/s`,
    upload_speed: t.upspeed ?? 0,
    formatted_upload_speed: `${formatBytes(t.upspeed ?? 0)}/s`,
    downloaded: t.downloaded ?? 0,
    formatted_downloaded: formatBytes(t.downloaded ?? 0),
    uploaded: t.uploaded ?? 0,
    formatted_uploaded: formatBytes(t.uploaded ?? 0),
    ratio: t.ratio ?? 0,
    state: t.state ?? '',
    finished: isFinished(t.state ?? ''),
    stalled: isStalled(t.state ?? ''),
    priority: t.priority ?? 0,
    eta: t.eta ?? 0,
    amount_left: t.amount_left ?? 0,
    formatted_amount_left: formatBytes(t.amount_left ?? 0),
    num_seeds: t.num_seeds ?? 0,
    num_complete: t.num_complete ?? -1,
    num_leechs: t.num_leechs ?? 0,
    num_incomplete: t.num_incomplete ?? -1,
    category: t.category ?? '',
    tags: (t.tags ?? '').trim(),
    save_path: t.save_path ?? '',
    content_path: t.content_path ?? '',
    added_on: t.added_on ?? 0,
    added_time: formatTimestamp(t.added_on),
    completion_on: t.completion_on ?? 0,
    completion_time: formatTimestamp(t.completion_on),
    last_activity: t.last_activity ?? 0,
    time_active: t.time_active ?? 0,
    seeding_time: t.seeding_time ?? 0,
    tracker: t.tracker ?? '',
    magnet_uri: t.magnet_uri ?? '',
    is_private: t.isPrivate ?? false,
    dl_limit: dlLimit,
    formatted_dl_limit: formatSpeed(dlLimit),
    up_limit: upLimit,
    formatted_up_limit: formatSpeed(upLimit),
    max_ratio: t.max_ratio ?? -1,
    downloaded_session: t.downloaded_session ?? 0,
    uploaded_session: t.uploaded_session ?? 0,
    formatted_downloaded_session: formatBytes(t.downloaded_session ?? 0),
    formatted_uploaded_session: formatBytes(t.uploaded_session ?? 0),
    force_start: t.force_start ?? false,
    sequential_download: t.seq_dl ?? false,
    first_last_piece_prio: t.f_l_piece_prio ?? false,
    super_seeding: t.super_seeding ?? false,
    auto_tmm: t.auto_tmm ?? false,
    availability: t.availability ?? 0,
    reannounce: t.reannounce ?? 0,
  };
}

/** 构造 /torrents/info 的查询参数，去掉空值与 all 过滤。 */
export function buildListQuery(args) {
  const query = {};
  const filter = (args.filter ?? 'all').trim();
  if (filter && filter !== 'all') query.filter = filter;
  for (const key of ['category', 'tag', 'sort', 'hashes']) {
    const value = args[key];
    if (typeof value === 'string' && value.trim()) query[key] = value.trim();
  }
  if (typeof args.reverse === 'boolean') query.reverse = args.reverse ? 'true' : 'false';
  if (Number.isInteger(args.limit) && args.limit > 0) query.limit = args.limit;
  if (Number.isInteger(args.offset) && args.offset >= 0) query.offset = args.offset;
  return query;
}
