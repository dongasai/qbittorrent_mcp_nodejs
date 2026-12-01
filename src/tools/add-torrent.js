/**
 * 添加种子：/torrents/add 是唯一需要 multipart 的端点。
 * JSON 友好：种子文件用 base64 字符串传入（torrent_base64），或直接用 urls（magnet/http）。
 */

import { z } from 'zod';
import { toError, WRITE, writeResult } from './helpers.js';

const boolString = (v) => (v === undefined ? undefined : String(v));

export const addTorrent = {
  def: {
    name: 'add_torrent',
    title: 'Add Torrent',
    description: '添加种子。urls（magnet/http，多行）与 torrent_base64（.torrent 文件 base64）至少给一个',
    annotations: WRITE,
    inputSchema: {
      urls: z.string().optional().describe('地址，多个用换行分隔；支持 magnet:/http:/https:/bc://bt/'),
      torrent_base64: z.string().optional().describe('.torrent 文件的 base64 内容（JSON 输入专用）'),
      savepath: z.string().optional().describe('保存目录，不传则用 qBittorrent 默认路径'),
      category: z.string().optional().describe('分类'),
      tags: z.string().optional().describe('标签，逗号分隔'),
      paused: z.boolean().optional().describe('是否暂停添加，默认 false'),
      skip_checking: z.boolean().optional().describe('跳过哈希校验，默认 false'),
      root_folder: z.boolean().optional().describe('是否为单文件种子创建根目录'),
      rename: z.string().optional().describe('重命名种子'),
      upLimit: z.number().int().min(0).optional().describe('上传限速 bytes/s，0=不限速'),
      dlLimit: z.number().int().min(0).optional().describe('下载限速 bytes/s，0=不限速'),
      ratioLimit: z.number().optional().describe('分享率上限，-2=全局，-1=不限'),
      seedingTimeLimit: z.number().int().optional().describe('做种时间上限（分钟）'),
      autoTMM: z.boolean().optional().describe('是否启用自动种子管理'),
      sequentialDownload: z.boolean().optional().describe('顺序下载'),
      firstLastPiecePrio: z.boolean().optional().describe('首尾片段优先'),
    },
  },
  async handler(args, ctx) {
    try {
      const urls = String(args.urls ?? '').trim();
      const b64 = String(args.torrent_base64 ?? '').trim();
      if (!urls && !b64) {
        throw new Error('urls 与 torrent_base64 至少要提供一个');
      }

      const form = new FormData();
      if (urls) form.set('urls', urls);
      if (b64) {
        const bytes = Buffer.from(b64, 'base64');
        if (!bytes.length) throw new Error('torrent_base64 不是有效的 base64 内容');
        form.append('torrents', new Blob([bytes], { type: 'application/x-bittorrent' }), 'upload.torrent');
      }

      const scalar = {
        savepath: args.savepath,
        category: args.category,
        tags: args.tags,
        paused: boolString(args.paused),
        skip_checking: boolString(args.skip_checking),
        root_folder: boolString(args.root_folder),
        rename: args.rename,
        upLimit: args.upLimit,
        dlLimit: args.dlLimit,
        ratioLimit: args.ratioLimit,
        seedingTimeLimit: args.seedingTimeLimit,
        autoTMM: boolString(args.autoTMM),
        sequentialDownload: boolString(args.sequentialDownload),
        firstLastPiecePrio: boolString(args.firstLastPiecePrio),
      };
      for (const [k, v] of Object.entries(scalar)) {
        if (v !== undefined && v !== '') form.set(k, String(v));
      }

      const client = await ctx.service.connect();
      const raw = await client.postMultipart('/torrents/add', form);
      return writeResult('add_torrent', {
        from: b64 ? (urls ? 'urls + torrent_base64' : 'torrent_base64') : 'urls',
        server_response: raw.trim() || '(空响应，qBittorrent 添加成功时通常返回空体)',
        connection_info: ctx.service.info(),
      });
    } catch (err) {
      return toError('添加种子失败', err);
    }
  },
};
