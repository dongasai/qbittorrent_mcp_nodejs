/**
 * 工具公共辅助：统一 JSON 文本输出与错误包装。
 */

export function toText(payload) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
  };
}

/** 把异常包装成 MCP 工具的 isError 结果，中文前缀便于模型识别。 */
export function toError(prefix, err) {
  const message = err?.message || String(err);
  return {
    content: [{ type: 'text', text: `${prefix}: ${message}` }],
    isError: true,
  };
}

export const READ_ONLY = { readOnlyHint: true, idempotentHint: true, openWorldHint: true };
export const WRITE = { readOnlyHint: false, idempotentHint: false, openWorldHint: true };

/** 多数写接口成功时返回 200 + 空体，统一包装成可解析的 JSON 文本结果。 */
export function writeResult(action, extra = {}) {
  return toText({ success: true, action, ...extra });
}

/** 把 hashes 参数（字符串或字符串数组）归一化为 qBittorrent 要求的 `|` 分隔字符串。 */
export function normalizeHashes(hashes) {
  const list = Array.isArray(hashes) ? hashes : String(hashes ?? '').split(/[|,]/);
  const clean = list.map((h) => String(h).trim()).filter(Boolean);
  if (!clean.length) throw new Error('缺少 hashes 参数（种子哈希，多个用 | 分隔，或填 all）');
  return clean.join('|');
}
