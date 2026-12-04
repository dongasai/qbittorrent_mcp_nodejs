/**
 * 单种子写工具：限速/分享限额、分类、标签、标志位、保存位置、重命名、添加 tracker、文件优先级。
 * 所有端点均来自 qBittorrent Web API v2（5.0 wiki 已逐项核对）。
 */

import { z } from 'zod';
import { toError, WRITE, writeResult, normalizeHashes } from './helpers.js';

const HASHES = z.string().describe('种子哈希，多个用 | 分隔；填 all 表示全部种子');

function tagsString(value) {
  if (Array.isArray(value)) return value.join(',');
  return String(value ?? '').trim();
}

export const setTorrentLimits = {
  def: {
    name: 'set_torrent_limits',
    title: 'Set Torrent Limits',
    description: '设置种子限速与分享限额。限速 bytes/s（0=不限速）；share limit 的 -2=用全局、-1=不限',
    annotations: WRITE,
    inputSchema: {
      hashes: HASHES,
      download_limit_bytes: z.number().int().min(0).optional().describe('下载限速 bytes/s，0=不限速'),
      upload_limit_bytes: z.number().int().min(0).optional().describe('上传限速 bytes/s，0=不限速'),
      ratio_limit: z.number().optional().describe('分享率上限；-2=用全局，-1=不限'),
      seeding_time_limit: z.number().int().optional().describe('做种时间上限（分钟）；-2=用全局，-1=不限'),
      inactive_seeding_time_limit: z.number().int().optional().describe('非活动做种时间上限（分钟）；-2=用全局，-1=不限'),
    },
  },
  async handler(args, ctx) {
    try {
      const client = await ctx.service.connect();
      const hashes = normalizeHashes(args.hashes);
      const applied = {};
      if (args.download_limit_bytes !== undefined) {
        await client.postForm('/torrents/setDownloadLimit', { hashes, limit: args.download_limit_bytes });
        applied.download_limit_bytes = args.download_limit_bytes;
      }
      if (args.upload_limit_bytes !== undefined) {
        await client.postForm('/torrents/setUploadLimit', { hashes, limit: args.upload_limit_bytes });
        applied.upload_limit_bytes = args.upload_limit_bytes;
      }
      if (args.ratio_limit !== undefined || args.seeding_time_limit !== undefined || args.inactive_seeding_time_limit !== undefined) {
        // qBittorrent 5.3 起要求 6 个参数全部出现（缺一即 400），默认值取「沿用全局/默认」，
        // 未提供的维度不会被意外改成具体数值。
        const share = {
          hashes,
          ratioLimit: args.ratio_limit ?? -2,
          seedingTimeLimit: args.seeding_time_limit ?? -2,
          inactiveSeedingTimeLimit: args.inactive_seeding_time_limit ?? -2,
          shareLimitAction: -1,   // -1 = Default（不做额外动作）
          shareLimitsMode: -1,    // -1 = Default
        };
        await client.postForm('/torrents/setShareLimits', share);
        applied.share_limits = {
          ratio_limit: share.ratioLimit,
          seeding_time_limit: share.seedingTimeLimit,
          inactive_seeding_time_limit: share.inactiveSeedingTimeLimit,
        };
      }
      if (!Object.keys(applied).length) {
        throw new Error('至少要提供一个限速或分享限额参数');
      }
      return writeResult('set_torrent_limits', { hashes, applied, connection_info: ctx.service.info() });
    } catch (err) {
      return toError('设置种子限额失败', err);
    }
  },
};

export const setTorrentCategory = {
  def: {
    name: 'set_torrent_category',
    title: 'Set Torrent Category',
    description: '给种子设置分类（分类须已存在，空字符串表示清除分类）',
    annotations: WRITE,
    inputSchema: { hashes: HASHES, category: z.string().describe('分类名；空字符串表示清除分类') },
  },
  async handler(args, ctx) {
    try {
      const client = await ctx.service.connect();
      const hashes = normalizeHashes(args.hashes);
      const category = String(args.category ?? '');
      await client.postForm('/torrents/setCategory', { hashes, category });
      return writeResult('set_torrent_category', {
        hashes, category: category || '(已清除)', connection_info: ctx.service.info(),
      });
    } catch (err) {
      return toError('设置种子分类失败', err);
    }
  },
};

export const manageTags = {
  def: {
    name: 'manage_tags',
    title: 'Manage Torrent Tags',
    description: '批量添加或移除种子标签；标签用逗号分隔或传数组。两者可同时提供（先加后删）',
    annotations: WRITE,
    inputSchema: {
      hashes: HASHES,
      add_tags: z.union([z.string(), z.array(z.string())]).optional().describe('要添加的标签，逗号分隔或数组'),
      remove_tags: z.union([z.string(), z.array(z.string())]).optional().describe('要移除的标签，逗号分隔或数组'),
    },
  },
  async handler(args, ctx) {
    try {
      const client = await ctx.service.connect();
      const hashes = normalizeHashes(args.hashes);
      const add = tagsString(args.add_tags);
      const remove = tagsString(args.remove_tags);
      if (!add && !remove) throw new Error('至少要提供 add_tags 或 remove_tags 之一');
      const applied = {};
      if (add) {
        await client.postForm('/torrents/addTags', { hashes, tags: add });
        applied.added_tags = add;
      }
      if (remove) {
        await client.postForm('/torrents/removeTags', { hashes, tags: remove });
        applied.removed_tags = remove;
      }
      return writeResult('manage_tags', { hashes, applied, connection_info: ctx.service.info() });
    } catch (err) {
      return toError('管理标签失败', err);
    }
  },
};

export const setTorrentFlags = {
  def: {
    name: 'set_torrent_flags',
    title: 'Set Torrent Flags',
    description: '设置种子的强制开始/超级做种/自动管理，或切换顺序下载与首尾片段优先（后两者是 toggle）',
    annotations: WRITE,
    inputSchema: {
      hashes: HASHES,
      force_start: z.boolean().optional().describe('true=强制开始，false=取消强制开始'),
      super_seeding: z.boolean().optional().describe('true=开启超级做种，false=关闭'),
      auto_management: z.boolean().optional().describe('true=启用自动种子管理，false=禁用'),
      toggle_sequential_download: z.boolean().optional().describe('true=切换顺序下载状态（每次调用都会翻转）'),
      toggle_first_last_piece_prio: z.boolean().optional().describe('true=切换首尾片段优先（每次调用都会翻转）'),
    },
  },
  async handler(args, ctx) {
    try {
      const client = await ctx.service.connect();
      const hashes = normalizeHashes(args.hashes);
      const applied = {};
      const setBool = async (key, endpoint, valueName, value) => {
        await client.postForm(`/torrents/${endpoint}`, { hashes, [valueName]: String(value) });
        applied[key] = value;
      };
      if (args.force_start !== undefined) await setBool('force_start', 'setForceStart', 'value', args.force_start);
      if (args.super_seeding !== undefined) await setBool('super_seeding', 'setSuperSeeding', 'value', args.super_seeding);
      if (args.auto_management !== undefined) await setBool('auto_management', 'setAutoManagement', 'enable', args.auto_management);
      if (args.toggle_sequential_download === true) {
        await client.postForm('/torrents/toggleSequentialDownload', { hashes });
        applied.toggle_sequential_download = true;
      }
      if (args.toggle_first_last_piece_prio === true) {
        await client.postForm('/torrents/toggleFirstLastPiecePrio', { hashes });
        applied.toggle_first_last_piece_prio = true;
      }
      if (!Object.keys(applied).length) {
        throw new Error('至少要提供一个要设置的标志位');
      }
      return writeResult('set_torrent_flags', { hashes, applied, connection_info: ctx.service.info() });
    } catch (err) {
      return toError('设置种子标志位失败', err);
    }
  },
};

export const setTorrentLocation = {
  def: {
    name: 'set_torrent_location',
    title: 'Set Torrent Location',
    description: '修改种子的保存路径；路径不存在时 qBittorrent 会尝试创建（可能返回 403/409）',
    annotations: WRITE,
    inputSchema: {
      hashes: HASHES,
      location: z.string().min(1).describe('新的保存路径'),
      move: z.boolean().optional().default(false).describe('是否同时移动已存在的文件，默认 false'),
    },
  },
  async handler(args, ctx) {
    try {
      const client = await ctx.service.connect();
      const hashes = normalizeHashes(args.hashes);
      const location = String(args.location ?? '').trim();
      if (!location) throw new Error('location 不能为空');
      const move = args.move === true;
      await client.postForm('/torrents/setLocation', { hashes, location, move: String(move) });
      return writeResult('set_torrent_location', { hashes, location, move, connection_info: ctx.service.info() });
    } catch (err) {
      return toError('修改保存路径失败', err);
    }
  },
};

export const renameTorrent = {
  def: {
    name: 'rename_torrent',
    title: 'Rename Torrent',
    description: '修改单个种子的显示名称（不重命名磁盘文件）',
    annotations: WRITE,
    inputSchema: {
      hash: z.string().min(1).describe('种子哈希'),
      name: z.string().min(1).describe('新名称，不能为空'),
    },
  },
  async handler(args, ctx) {
    try {
      const client = await ctx.service.connect();
      const hash = String(args.hash ?? '').trim();
      const name = String(args.name ?? '').trim();
      if (!hash || !name) throw new Error('hash 和 name 均不能为空');
      await client.postForm('/torrents/rename', { hash, name });
      return writeResult('rename_torrent', { hash, name, connection_info: ctx.service.info() });
    } catch (err) {
      return toError('重命名种子失败', err);
    }
  },
};

export const addTrackers = {
  def: {
    name: 'add_trackers',
    title: 'Add Trackers',
    description: '给种子追加 tracker（一行一个 URL，或传数组）',
    annotations: WRITE,
    inputSchema: {
      hash: z.string().min(1).describe('种子哈希'),
      urls: z.union([z.string(), z.array(z.string())]).describe('tracker URL，一行一个或数组'),
    },
  },
  async handler(args, ctx) {
    try {
      const client = await ctx.service.connect();
      const hash = String(args.hash ?? '').trim();
      if (!hash) throw new Error('hash 不能为空');
      const urls = Array.isArray(args.urls) ? args.urls.join('\n') : String(args.urls ?? '').trim();
      if (!urls) throw new Error('urls 不能为空');
      await client.postForm('/torrents/addTrackers', { hash, urls });
      return writeResult('add_trackers', {
        hash,
        tracker_count: urls.split('\n').filter(Boolean).length,
        connection_info: ctx.service.info(),
      });
    } catch (err) {
      return toError('添加 tracker 失败', err);
    }
  },
};

const FILE_PRIORITIES = new Set([0, 1, 6, 7]);

function normalizeFileIds(ids) {
  const list = Array.isArray(ids) ? ids : String(ids ?? '').split(/[|,]/);
  const clean = list
    .map((id) => String(id).trim())
    .filter(Boolean)
    .map((id) => {
      if (!/^\d+$/.test(id)) throw new Error(`无效的文件 id: ${id}`);
      return id;
    });
  if (!clean.length) throw new Error('缺少 id 参数（文件索引，多个用 | 分隔或传数组）');
  return clean.join('|');
}

export const setFilePriority = {
  def: {
    name: 'set_file_priority',
    title: 'Set File Priority',
    description: '设置种子内文件的下载优先级。priority: 0=不下载, 1=正常, 6=高, 7=最高',
    annotations: WRITE,
    inputSchema: {
      hash: z.string().min(1).describe('种子哈希'),
      id: z.union([z.number().int().min(0), z.string().min(1), z.array(z.union([z.number().int().min(0), z.string().min(1)]))]).describe('文件索引，单个数字、|/逗号分隔字符串，或数组'),
      priority: z.number().int().describe('优先级：0=不下载, 1=正常, 6=高, 7=最高'),
    },
  },
  async handler(args, ctx) {
    try {
      const client = await ctx.service.connect();
      const hash = String(args.hash ?? '').trim();
      if (!hash) throw new Error('hash 不能为空');
      const id = normalizeFileIds(args.id);
      const priority = Number(args.priority);
      if (!FILE_PRIORITIES.has(priority)) {
        throw new Error('priority 必须是 0、1、6、7 之一（0=不下载,1=正常,6=高,7=最高）');
      }
      await client.postForm('/torrents/filePrio', { hash, id, priority });
      return writeResult('set_file_priority', {
        hash,
        id,
        priority,
        connection_info: ctx.service.info(),
      });
    } catch (err) {
      return toError('设置文件优先级失败', err);
    }
  },
};
