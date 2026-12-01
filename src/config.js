/**
 * 配置加载：优先环境变量，其次是工作目录/包根目录下的 .env。
 *
 * 支持的键（与 php_qbittirrent 的 .env 对齐）：
 *   QBITTORRENT_URL / QBITTORRENT_USERNAME / QBITTORRENT_PASSWORD
 *   QBITTORRENT_TIMEOUT / QBITTORRENT_VERIFY_SSL
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** 极简 .env 解析，不引入 dotenv 依赖。已存在的进程环境变量优先。 */
function loadDotEnv() {
  const candidates = [join(process.cwd(), '.env'), join(PKG_ROOT, '.env')];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
    return file;
  }
  return null;
}

export const envFile = loadDotEnv();

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return /^(1|true|yes|on)$/i.test(String(value).trim());
}

export const config = {
  url: process.env.QBITTORRENT_URL || 'http://localhost:8080',
  username: process.env.QBITTORRENT_USERNAME || '',
  password: process.env.QBITTORRENT_PASSWORD || '',
  timeout: Number(process.env.QBITTORRENT_TIMEOUT || 30000),
  verifySSL: bool(process.env.QBITTORRENT_VERIFY_SSL, true),
};
