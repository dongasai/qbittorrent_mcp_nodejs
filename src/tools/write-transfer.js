/**
 * 全局传输写工具：设置全局上传/下载限速、切换备选速度限制模式。
 * 注意口径：这里的限速单位是 bytes/s，0 表示不限速（与 /transfer/info 一致）。
 */

import { z } from 'zod';
import { formatSpeed } from '../qbit/format.js';
import { toError, WRITE, writeResult } from './helpers.js';

export const setGlobalLimits = {
  def: {
    name: 'set_global_limits',
    title: 'Set Global Speed Limits',
    description: '设置全局上传/下载速度限制（bytes/s，0 表示不限速）。至少提供一个参数',
    annotations: WRITE,
    inputSchema: {
      download_limit_bytes: z.number().int().min(0).optional()
        .describe('下载限速，bytes/s；0 表示不限速。1048576 = 1 MiB/s'),
      upload_limit_bytes: z.number().int().min(0).optional()
        .describe('上传限速，bytes/s；0 表示不限速'),
    },
  },
  async handler(args, ctx) {
    try {
      const dl = args.download_limit_bytes;
      const up = args.upload_limit_bytes;
      if (dl === undefined && up === undefined) {
        throw new Error('至少要提供 download_limit_bytes 或 upload_limit_bytes 之一');
      }
      const client = await ctx.service.connect();
      const applied = {};
      if (dl !== undefined) {
        await client.postForm('/transfer/setDownloadLimit', { limit: dl });
        applied.download = { raw_bytes_per_s: dl, formatted: formatSpeed(dl) };
      }
      if (up !== undefined) {
        await client.postForm('/transfer/setUploadLimit', { limit: up });
        applied.upload = { raw_bytes_per_s: up, formatted: formatSpeed(up) };
      }
      const info = (await client.getJSON('/transfer/info')) || {};
      return writeResult('set_global_limits', {
        applied,
        current: {
          download_bytes_per_s: Number(info.dl_rate_limit ?? 0),
          upload_bytes_per_s: Number(info.up_rate_limit ?? 0),
        },
        connection_info: ctx.service.info(),
      });
    } catch (err) {
      return toError('设置全局速度限制失败', err);
    }
  },
};

export const toggleSpeedLimits = {
  def: {
    name: 'toggle_speed_limits',
    title: 'Toggle Alternative Speed Limits',
    description: '切换 qBittorrent 的备选速度限制模式（无需参数），返回切换后的状态',
    annotations: WRITE,
    inputSchema: {},
  },
  async handler(_args, ctx) {
    try {
      const client = await ctx.service.connect();
      await client.postForm('/transfer/toggleSpeedLimitsMode', {});
      const raw = (await client.getText('/transfer/speedLimitsMode')).trim();
      const enabled = raw === '1';
      return writeResult('toggle_speed_limits', {
        alternative_limits_enabled: enabled,
        message: enabled ? '已开启备选速度限制' : '已关闭备选速度限制',
        connection_info: ctx.service.info(),
      });
    } catch (err) {
      return toError('切换备选速度限制失败', err);
    }
  },
};
