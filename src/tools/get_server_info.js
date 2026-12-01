/**
 * 服务器信息工具：应用版本 / API 版本 / 构建信息 / 默认保存路径 / 连接配置。
 */

import { toText, toError, READ_ONLY } from './helpers.js';

export const def = {
  name: 'get_server_info',
  title: 'Get qBittorrent Server Info',
  description: '获取 qBittorrent 服务器的完整信息，包括应用版本、API 版本、构建信息和默认保存位置',
  annotations: READ_ONLY,
  inputSchema: {},
};

export async function handler(_args, ctx) {
  try {
    const client = await ctx.service.connect();
    const applicationVersion = (await client.getText('/app/version')).trim();
    const apiVersion = (await client.getText('/app/webapiVersion')).trim();
    const buildInfo = await client.getJSON('/app/buildInfo');

    let savePath = '';
    try {
      savePath = (await client.getText('/app/defaultSavePath')).trim();
    } catch {
      savePath = '未知';
    }

    return toText({
      application_version: applicationVersion,
      api_version: apiVersion,
      build_info: buildInfo,
      default_save_path: savePath,
      connection_config: ctx.service.info(),
    });
  } catch (err) {
    return toError('获取服务器信息失败', err);
  }
}
