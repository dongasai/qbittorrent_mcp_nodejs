/**
 * 种子的批量动作写工具：暂停 / 继续 / 删除 / 重新校验 / 重新宣告。
 * qBittorrent 这些接口成功时都返回 200 + 空体，统一包装成 JSON 结果。
 */

import { z } from 'zod';
import { toError, WRITE, writeResult, normalizeHashes } from './helpers.js';

const hashesShape = {
  hashes: z.string().describe('种子哈希，多个用 | 分隔；填 all 表示全部种子'),
};

/** 删除是不可逆操作，要求显式 confirm=true。 */
const deleteDef = {
  name: 'delete_torrents',
  title: 'Delete Torrents',
  description: '删除种子。不可逆操作，必须显式传 confirm=true；默认只删任务不删已下载文件',
  annotations: WRITE,
  inputSchema: {
    hashes: z.string().describe('种子哈希，多个用 | 分隔；填 all 表示全部种子'),
    confirm: z.literal(true).describe('安全确认：必须显式传 true 才会执行删除'),
    deleteFiles: z.boolean().optional().default(false).describe('是否同时删除已下载的文件，默认 false'),
  },
};

function simpleAction(name, title, description, endpoint, verb) {
  return {
    def: {
      name,
      title,
      description,
      annotations: WRITE,
      inputSchema: hashesShape,
    },
    async handler(args, ctx) {
      try {
        const client = await ctx.service.connect();
        const hashes = normalizeHashes(args.hashes);
        await client.postForm(`/torrents/${endpoint}`, { hashes });
        return writeResult(name, {
          hashes,
          message: `已${verb} ${hashes === 'all' ? '全部种子' : hashes}`,
          connection_info: ctx.service.info(),
        });
      } catch (err) {
        return toError(`${verb}种子失败`, err);
      }
    },
  };
}

export const pauseTorrents = simpleAction(
  'pause_torrents', 'Pause Torrents', '暂停一个或多个种子（或全部）', 'stop', '暂停',
);
export const resumeTorrents = simpleAction(
  'resume_torrents', 'Resume Torrents', '继续一个或多个种子（或全部）', 'start', '继续',
);
export const recheckTorrents = simpleAction(
  'recheck_torrents', 'Recheck Torrents', '重新校验一个或多个种子的文件完整性', 'recheck', '重新校验',
);
export const reannounceTorrents = simpleAction(
  'reannounce_torrents', 'Reannounce Torrents', '让一个或多个种子立即向 tracker 重新宣告', 'reannounce', '重新宣告',
);

export const deleteTorrents = {
  def: deleteDef,
  async handler(args, ctx) {
    try {
      if (args.confirm !== true) {
        throw new Error('delete_torrents 需要显式传 confirm=true 才会执行，避免误删');
      }
      const client = await ctx.service.connect();
      const hashes = normalizeHashes(args.hashes);
      const deleteFiles = args.deleteFiles === true;
      await client.postForm('/torrents/delete', { hashes, deleteFiles: String(deleteFiles) });
      return writeResult('delete_torrents', {
        hashes,
        delete_files: deleteFiles,
        message: `已删除 ${hashes === 'all' ? '全部种子' : hashes}${deleteFiles ? '（含已下载文件）' : '（保留已下载文件）'}`,
        connection_info: ctx.service.info(),
      });
    } catch (err) {
      return toError('删除种子失败', err);
    }
  },
};
