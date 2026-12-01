/**
 * 全局速度限制工具：读取 /transfer/info 的 dl_rate_limit / up_rate_limit（单位 bytes/s，0 = 不限速）。
 */

import { formatSpeed, limitLevel } from '../qbit/format.js';
import { toText, toError, READ_ONLY } from './helpers.js';

export const def = {
  name: 'get_global_limits',
  title: 'Get Global Speed Limits',
  description: '获取 qBittorrent 的全局上传和下载速度限制，含原始值、可读值和限制档位',
  annotations: READ_ONLY,
  inputSchema: {},
};

export async function handler(_args, ctx) {
  try {
    const client = await ctx.service.connect();
    const info = (await client.getJSON('/transfer/info')) || {};

    const dl = Number(info.dl_rate_limit ?? 0);
    const up = Number(info.up_rate_limit ?? 0);

    return toText({
      success: true,
      limits: {
        download: {
          raw_limit_bytes_per_s: dl,
          is_limited: dl > 0,
          formatted_limit: formatSpeed(dl),
          limit_level: limitLevel(dl),
        },
        upload: {
          raw_limit_bytes_per_s: up,
          is_limited: up > 0,
          formatted_limit: formatSpeed(up),
          limit_level: limitLevel(up),
        },
        summary: {
          has_any_limit: dl > 0 || up > 0,
          both_limited: dl > 0 && up > 0,
          both_unlimited: dl === 0 && up === 0,
          alternative_limits_active: Number(info.use_alt_speed_limits ?? 0) === 1,
        },
      },
      connection_info: ctx.service.info(),
    });
  } catch (err) {
    return toError('获取全局速度限制失败', err);
  }
}
