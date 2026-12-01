/**
 * 数值/时间格式化工具，统一 Laravel 版 MCP 的输出风格（中文可读字段）。
 */

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** 字节数转可读字符串，保留两位小数，如 1.21 GB。 */
export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  let value = n;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${Number(value.toFixed(2))} ${UNITS[unit]}`;
}

/** 速度（字节/秒）转可读字符串，0 表示无限制。 */
export function formatSpeed(bytesPerSecond) {
  const n = Number(bytesPerSecond);
  if (!Number.isFinite(n) || n <= 0) return '无限制';
  return `${formatBytes(n)}/s`;
}

/** 秒数转中文时长，如 1天2小时3分。负数/未知返回 '未知'。 */
export function formatDuration(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n < 0) return '未知';
  if (n < 60) return `${Math.round(n)}秒`;
  const days = Math.floor(n / 86400);
  const hours = Math.floor((n % 86400) / 3600);
  const minutes = Math.floor((n % 3600) / 60);
  const parts = [];
  if (days) parts.push(`${days}天`);
  if (hours) parts.push(`${hours}小时`);
  if (minutes && !days) parts.push(`${minutes}分`);
  return parts.join('') || '小于1分';
}

/** Unix 时间戳转 ISO 字符串；0/-1/undefined 视为未知。 */
export function formatTimestamp(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n * 1000).toISOString();
}

/** 进度小数转百分比字符串，如 0.5 → '50.00%'。 */
export function formatPercent(fraction) {
  const n = Number(fraction);
  if (!Number.isFinite(n)) return '0.00%';
  return `${(n * 100).toFixed(2)}%`;
}

/** 速度限制档位描述，与 Laravel 版保持一致。 */
export function limitLevel(limit) {
  const n = Number(limit);
  if (!Number.isFinite(n) || n <= 0) return '无限制';
  if (n < 1024 * 1024) return '低速限制';
  if (n < 10 * 1024 * 1024) return '中速限制';
  return '高速限制';
}

/** 依 tier 排序 tracker，tier 为负（DHT/PeX 等）排最后。 */
export function sortTrackers(trackers) {
  return [...trackers].sort((a, b) => {
    const ta = Number(a.tier);
    const tb = Number(b.tier);
    const na = Number.isFinite(ta) && ta >= 0 ? ta : Number.MAX_SAFE_INTEGER;
    const nb = Number.isFinite(tb) && tb >= 0 ? tb : Number.MAX_SAFE_INTEGER;
    return na - nb;
  });
}
