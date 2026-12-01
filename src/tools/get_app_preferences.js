/**
 * 应用偏好设置工具：按用途分组展示 v5 preferences，并附脱敏后的原始字段。
 *
 * 字段名对照 qbit_wiki/WebUI-API-(qBittorrent-5.0).md 的 preferences 表。
 * 敏感键（WebUI/SMTP/DDNS/代理密码）一律打码，不进入输出。
 */

import { toText, toError, READ_ONLY } from './helpers.js';

const SECRET_KEYS = new Set([
  'web_ui_password',
  'proxy_password',
  'mail_notification_password',
  'dyndns_password',
  'ssl_key',
  'ssl_cert',
]);

function redact(prefs) {
  const out = {};
  for (const [k, v] of Object.entries(prefs)) {
    out[k] = SECRET_KEYS.has(k) ? '***（已隐藏）' : v;
  }
  return out;
}

export const def = {
  name: 'get_app_preferences',
  title: 'Get qBittorrent App Preferences',
  description:
    '获取 qBittorrent 应用的偏好设置，按下载、速度限制、BitTorrent、界面、连接、高级分组展示，并附脱敏后的原始字段',
  annotations: READ_ONLY,
  inputSchema: {},
};

export async function handler(_args, ctx) {
  try {
    const client = await ctx.service.connect();
    const prefs = (await client.getJSON('/app/preferences')) || {};

    return toText({
      success: true,
      preferences: {
        downloads: {
          save_path: prefs.save_path ?? '',
          temp_path_enabled: prefs.temp_path_enabled ?? false,
          temp_path: prefs.temp_path ?? '',
          create_subfolder_enabled: prefs.create_subfolder_enabled ?? false,
          start_paused_enabled: prefs.start_paused_enabled ?? false,
          auto_tmm_enabled: prefs.auto_tmm_enabled ?? false,
          max_active_downloads: prefs.max_active_downloads ?? -1,
          max_active_torrents: prefs.max_active_torrents ?? -1,
          max_active_uploads: prefs.max_active_uploads ?? -1,
          max_connec: prefs.max_connec ?? -1,
          max_connec_per_torrent: prefs.max_connec_per_torrent ?? -1,
          max_uploads: prefs.max_uploads ?? -1,
          max_uploads_per_torrent: prefs.max_uploads_per_torrent ?? -1,
          queueing_enabled: prefs.queueing_enabled ?? false,
        },
        speed_limits: {
          // 注意：preferences 里的 dl_limit/up_limit 单位是 KiB/s，-1 表示不限速；
          // 而 /transfer/info 的 dl_rate_limit 单位是 bytes/s，0 表示不限速，二者口径不同。
          dl_limit_kib_per_s: prefs.dl_limit ?? -1,
          up_limit_kib_per_s: prefs.up_limit ?? -1,
          alt_dl_limit_kib_per_s: prefs.alt_dl_limit ?? -1,
          alt_up_limit_kib_per_s: prefs.alt_up_limit ?? -1,
          scheduler_enabled: prefs.scheduler_enabled ?? false,
        },
        bittorrent: {
          dht: prefs.dht ?? false,
          pex: prefs.pex ?? false,
          lsd: prefs.lsd ?? false,
          encryption: prefs.encryption ?? 0,
          anonymous_mode: prefs.anonymous_mode ?? false,
          max_ratio_enabled: prefs.max_ratio_enabled ?? false,
          max_ratio: prefs.max_ratio ?? -1,
          max_seeding_time_enabled: prefs.max_seeding_time_enabled ?? false,
          max_seeding_time_minutes: prefs.max_seeding_time ?? -1,
        },
        ui: {
          locale: prefs.locale ?? 'en',
          alternative_webui_enabled: prefs.alternative_webui_enabled ?? false,
          web_ui_port: prefs.web_ui_port ?? 8080,
          web_ui_address: prefs.web_ui_address ?? '*',
          use_https: prefs.use_https ?? false,
        },
        connection: {
          listen_port: prefs.listen_port ?? 0,
          upnp: prefs.upnp ?? false,
          random_port: prefs.random_port ?? false,
          proxy_type: prefs.proxy_type ?? -1,
          proxy_ip: prefs.proxy_ip ?? '',
          proxy_port: prefs.proxy_port ?? 0,
          ip_filter_enabled: prefs.ip_filter_enabled ?? false,
        },
        advanced: {
          disk_cache_mib: prefs.disk_cache ?? 0,
          disk_cache_ttl: prefs.disk_cache_ttl ?? 0,
          enable_os_cache: prefs.enable_os_cache ?? false,
          enable_embedded_tracker: prefs.enable_embedded_tracker ?? false,
          embedded_tracker_port: prefs.embedded_tracker_port ?? 0,
          async_io_threads: prefs.async_io_threads ?? 0,
          file_pool_size: prefs.file_pool_size ?? 0,
          save_resume_data_interval: prefs.save_resume_data_interval ?? 0,
        },
        raw: redact(prefs),
      },
      connection_info: ctx.service.info(),
    });
  } catch (err) {
    return toError('获取应用设置失败', err);
  }
}
