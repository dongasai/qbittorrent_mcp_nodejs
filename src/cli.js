#!/usr/bin/env node
/**
 * qbitmcp CLI —— 与 MCP 服务器共用同一套工具定义与 qBittorrent 客户端。
 *
 * 设计约定：
 *   - stdout 只输出 JSON：成功直接是工具结果对象，失败是 {"ok":false,"error":"..."}；
 *   - 诊断/提示走 stderr，退出码 0=成功，1=失败；
 *   - 输入支持三种：--json '<对象>'、管道 stdin（或 --json -）、逐参数 --key value。
 *
 * 用法：
 *   qbitmcp tools
 *   qbitmcp <tool> [--key value ...]
 *   qbitmcp call <tool> --json '{"hashes":"..."}'
 *   echo '{"tool":"list_torrents","arguments":{"limit":2}}' | qbitmcp
 *   qbitmcp --stdio          # 启动 MCP stdio 服务器（等价于 qbitmcp-mcp）
 */

import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

import { config } from './config.js';
import { tools, findTool } from './tools/index.js';
import { QbitService } from './qbit/service.js';
import { runStdio } from './server.js';

const USAGE = {
  usage: [
    'qbitmcp tools',
    'qbitmcp <tool> [--key value ...]',
    'qbitmcp call <tool> --json \'<json object>\'',
    'echo \'<json object>\' | qbitmcp [--json -]',
    'qbitmcp --stdio',
  ],
  notes: [
    'stdout 始终为 JSON；成功直接输出工具结果，失败输出 {"ok":false,"error":"..."}',
    '诊断信息走 stderr；退出码 0 成功、1 失败',
    'hashes 多个用 | 分隔或填 all；delete_torrents 需显式 --confirm',
    'add_torrent 可用 --file <本地.torrent> 代替 --torrent_base64',
  ],
  globalOptions: {
    '--url': '覆盖 QBITTORRENT_URL',
    '--username': '覆盖 QBITTORRENT_USERNAME',
    '--password': '覆盖 QBITTORRENT_PASSWORD',
    '--timeout': '覆盖 QBITTORRENT_TIMEOUT（毫秒）',
    '--insecure': '跳过 TLS 证书校验',
    '--compact': '输出单行 JSON（默认缩进 2 空格）',
  },
};

/** 输出 JSON 并设定退出码，绝不往 stdout 写非 JSON 内容。 */
function output(payload, code = 0) {
  const raw = JSON.stringify(payload, null, output.pretty ? 2 : 0);
  process.stdout.write(`${raw}\n`);
  process.exitCode = code;
}

output.pretty = true;

function fail(message) {
  output({ ok: false, error: String(message) }, 1);
}

/** 解析全局选项，返回剩余位置参数与覆盖后的配置。 */
function extractGlobals(argv) {
  const rest = [];
  const overrides = {};
  let jsonOption;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const take = () => (a.includes('=') ? a.slice(a.indexOf('=') + 1) : argv[++i]);
    if (a === '--compact') { output.pretty = false; continue; }
    if (a === '--insecure') { overrides.verifySSL = false; continue; }
    if (a === '--json' || a.startsWith('--json=')) {
      jsonOption = a.startsWith('--json=') ? a.slice(7) : argv[++i];
      if (jsonOption === undefined) throw new Error('--json 缺少值，可用 - 表示从 stdin 读取');
      continue;
    }
    if (a === '--stdin') { jsonOption = '-'; continue; }
    // 必须精确匹配：--urls 是 add_torrent/add_trackers 的参数，不能被 --url 吃掉
    if (a === '--url' || a.startsWith('--url=')) { overrides.url = take(); continue; }
    if (a === '--username' || a.startsWith('--username=')) { overrides.username = take(); continue; }
    if (a === '--password' || a.startsWith('--password=')) { overrides.password = take(); continue; }
    if (a === '--timeout' || a.startsWith('--timeout=')) {
      const v = Number(take());
      if (!Number.isFinite(v)) throw new Error('--timeout 必须是数字');
      overrides.timeout = v;
      continue;
    }
    rest.push(a);
  }
  return { rest, settings: { ...config, ...overrides }, jsonOption };
}

/** 从 stdin 读取 JSON；空输入视为未提供。 */
function readStdinJSON() {
  const raw = readFileSync(0, 'utf8').trim();
  if (!raw) return undefined;
  return JSON.parse(raw);
}

/** 取 zod 字段的真实类型名（解开 optional/default/nullable/union 外壳）。 */
function unwrap(shape, key) {
  let schema = shape?.[key];
  const seen = new Set();
  while (schema && !seen.has(schema)) {
    seen.add(schema);
    const t = schema._def?.typeName;
    if (['ZodOptional', 'ZodDefault', 'ZodNullable'].includes(t)) schema = schema._def.innerType;
    else break;
  }
  return schema?._def?.typeName ?? '';
}

/** 按工具声明的类型把命令行字符串转成合适的值。 */
function coerce(shape, key, raw) {
  const type = unwrap(shape, key);
  if (type === 'ZodBoolean' || type === 'ZodLiteral') {
    if (/^(true|1|yes)$/i.test(raw)) return true;
    if (/^(false|0|no)$/i.test(raw)) return false;
    if (type === 'ZodLiteral' && raw === 'true') return true;
    return raw;
  }
  if (type === 'ZodNumber') {
    const n = Number(raw);
    if (!Number.isFinite(n)) throw new Error(`参数 ${key} 需要数字，收到：${raw}`);
    return n;
  }
  if (type === 'ZodArray' || type === 'ZodUnion' || type === 'ZodObject') {
    if (/^[\[{]/.test(raw)) {
      try { return JSON.parse(raw); } catch { /* 保留原始字符串 */ }
    }
    return raw;
  }
  return raw;
}

/** CLI 里 --download-limit-bytes 与 schema 里的 download_limit_bytes / camelCase 互通。 */
function resolveKey(raw, shape) {
  if (raw in shape) return raw;
  const camel = raw.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  if (camel in shape) return camel;
  const snake = raw.replace(/-/g, '_');
  if (snake in shape) return snake;
  return camel;
}

/** 解析 `--key value` / `--key=value` / `--no-key` 形式的参数。 */
function parseFlags(argv, shape) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`无法识别的参数：${a}`);
    if (a === '--file') {
      const path = argv[++i];
      if (!path) throw new Error('--file 缺少文件路径');
      args.torrent_base64 = readFileSync(path).toString('base64');
      continue;
    }
    if (a.startsWith('--no-')) {
      args[resolveKey(a.slice(5), shape)] = false;
      continue;
    }
    const body = a.slice(2);
    const eq = body.indexOf('=');
    const keyRaw = eq >= 0 ? body.slice(0, eq) : body;
    const key = resolveKey(keyRaw, shape);
    const boolLike = ['ZodBoolean', 'ZodLiteral'].includes(unwrap(shape, key));
    let value;
    if (eq >= 0) value = body.slice(eq + 1);
    else if (boolLike && (!argv[i + 1] || argv[i + 1].startsWith('--'))) value = 'true';
    else value = argv[++i];
    if (value === undefined) throw new Error(`参数 --${keyRaw} 缺少值`);
    args[key] = coerce(shape, key, value);
  }
  return args;
}

/** 从 JSON 负载里提取工具名和参数对象，兼容 MCP tools/call 的形状。 */
function extractCall(payload, cliTool) {
  let name = cliTool;
  let args = {};
  if (payload !== undefined) {
    if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('JSON 输入必须是一个对象');
    }
    const candidate = payload.tool ?? payload.name ?? payload.params?.name;
    if (name) {
      // 工具名已在命令行给出：整个 JSON 对象当作参数；若有 arguments 则优先取它
      args = payload.arguments ?? payload.params?.arguments ?? payload;
    } else {
      name = candidate;
      args = payload.arguments ?? payload.params?.arguments ?? {};
    }
  }
  if (!name || typeof name !== 'string') {
    throw new Error('缺少工具名：用 qbitmcp <tool>，或在 JSON 里提供 tool/name 字段');
  }
  return { name, args: args && typeof args === 'object' ? args : {} };
}

async function main() {
  const { rest, settings, jsonOption } = extractGlobals(process.argv.slice(2));

  if (rest.includes('--stdio') || rest[0] === 'mcp') {
    // 启动 stdio MCP：诊断走 stderr，不影响 stdout 的 JSON-RPC 通道
    await runStdio();
    return;
  }
  const helpWanted = rest.includes('--help') || rest.includes('-h');
  if (helpWanted) {
    const restNoHelp = rest.filter((a) => a !== '--help' && a !== '-h');
    let targetName;
    if (restNoHelp[0] === 'call') targetName = restNoHelp[1];
    else if (restNoHelp[0] && !restNoHelp[0].startsWith('--')) targetName = restNoHelp[0];
    const targetTool = targetName ? findTool(targetName) : null;
    if (targetTool) {
      const schema = targetTool.def.inputSchema && Object.keys(targetTool.def.inputSchema).length
        ? zodToJsonSchema(z.object(targetTool.def.inputSchema))
        : { type: 'object', properties: {}, additionalProperties: false };
      output({
        name: targetTool.def.name,
        title: targetTool.def.title,
        description: targetTool.def.description,
        annotations: targetTool.def.annotations,
        usage: [
          `qbitmcp ${targetTool.def.name} [--key value ...]`,
          `qbitmcp call ${targetTool.def.name} --json '<json object>'`,
          `echo '{"tool":"${targetTool.def.name}","arguments":{...}}' | qbitmcp`,
        ],
        inputSchema: schema,
        inputExample: {
          tool: targetTool.def.name,
          arguments: {},
        },
      });
      return;
    }
    output(USAGE);
    return;
  }
  // 没有位置参数且 stdin 是终端：只打印帮助；stdin 是管道：尝试从管道读 JSON 调用
  if (!rest.length && process.stdin.isTTY) {
    output(USAGE);
    return;
  }

  const service = new QbitService(settings);
  try {
    let toolName;
    let flags = [];
    if (rest[0] === 'tools' || rest[0] === '--tools' || rest[0] === '--list') {
      const list = tools.map(({ def }) => ({
        name: def.name,
        title: def.title,
        description: def.description,
        annotations: def.annotations,
        inputSchema: def.inputSchema && Object.keys(def.inputSchema).length
          ? zodToJsonSchema(z.object(def.inputSchema))
          : { type: 'object', properties: {} },
      }));
      output(list);
      return;
    }
    if (rest[0] === 'call') {
      toolName = rest[1];
      flags = rest.slice(2);
    } else {
      toolName = rest[0];
      flags = rest.slice(1);
    }

    // JSON 来源优先级：--json > --stdin > 管道 stdin（仅当有数据时）
    let jsonPayload;
    if (jsonOption !== undefined) {
      jsonPayload = jsonOption === '-' ? readStdinJSON() : JSON.parse(jsonOption);
    }
    let jsonFlags = [];
    for (let i = 0; i < flags.length; i += 1) {
      const a = flags[i];
      if (a === '--json' || a.startsWith('--json=')) {
        const inline = a.startsWith('--json=') ? a.slice(7) : flags[++i];
        if (inline === undefined) throw new Error('--json 缺少值，可用 - 表示从 stdin 读取');
        jsonPayload = inline === '-' ? readStdinJSON() : JSON.parse(inline);
      } else if (a === '--stdin') {
        jsonPayload = readStdinJSON();
      } else {
        jsonFlags.push(a);
      }
    }
    // 只在没有位置参数时自动读管道；有子命令时强行读 stdin 会在 CI 里阻塞
    if (jsonPayload === undefined && !toolName && !process.stdin.isTTY) {
      try { jsonPayload = readStdinJSON(); } catch { /* 管道里不是 JSON，忽略 */ }
    }

    const { name, args: jsonArgs } = extractCall(jsonPayload, toolName);
    const tool = findTool(name);
    if (!tool) {
      const names = tools.map((t) => t.def.name);
      throw new Error(`未知工具：${name}。可用工具：${names.join(', ')}`);
    }

    const cliArgs = parseFlags(jsonFlags, tool.def.inputSchema);
    const finalArgs = { ...jsonArgs, ...cliArgs };

    const result = await tool.handler(finalArgs, { service });
    const text = result.content?.[0]?.text ?? '';
    if (result.isError) {
      output({ ok: false, error: text }, 1);
    } else {
      let parsed;
      try { parsed = JSON.parse(text); } catch { parsed = { ok: true, result: text }; }
      output(parsed);
    }
  } catch (err) {
    fail(err?.message || String(err));
  } finally {
    await service.close().catch(() => {});
  }
}

main().catch((err) => {
  fail(err?.message || String(err));
});
