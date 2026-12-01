/**
 * stdio 端到端测试：像真实 MCP 客户端那样把 `node src/index.js` 拉起为子进程，
 * 通过环境变量注入配置，验证握手、tools/list、tools/call 全链路可用。
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMockQbit, TORRENT_HASH } from './mock-qbit-server.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

let mock;
let client;
let transport;

before(async () => {
  mock = await startMockQbit();
  transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(ROOT, 'src', 'index.js')],
    cwd: ROOT,
    env: {
      ...getDefaultEnvironment(),
      QBITTORRENT_URL: mock.baseUrl,
      QBITTORRENT_USERNAME: 'admin',
      QBITTORRENT_PASSWORD: 'adminpass',
      QBITTORRENT_TIMEOUT: '5000',
      QBITTORRENT_VERIFY_SSL: 'true',
    },
    stderr: 'pipe',
  });
  client = new Client({ name: 'stdio-e2e', version: '1.0.0' });
  await client.connect(transport);
});

after(async () => {
  await client?.close();
  await mock?.close();
});

async function call(name, args = {}) {
  const res = await client.callTool({ name, arguments: args });
  if (res.isError) return { error: res.content[0].text };
  return JSON.parse(res.content[0].text);
}

test('stdio 子进程可完成握手并列出全部 27 个工具', async () => {
  const list = await client.listTools();
  assert.equal(list.tools.length, 27);
  const byName = new Map(list.tools.map((t) => [t.name, t]));
  const prop = byName.get('get_torrent_properties');
  assert.equal(prop.inputSchema.required.includes('hash'), true, 'hash 应为必填参数');
  const noArg = byName.get('get_server_info').inputSchema;
  assert.equal(Object.keys(noArg.properties ?? {}).length, 0, '无参工具不应声明任何属性');
  assert.equal((noArg.required ?? []).length, 0, '无参工具不应有必填项');
});

test('stdio 子进程能真实调用工具并拿到数据', async () => {
  const info = await call('get_server_info');
  assert.equal(info.application_version, 'v5.0.2');

  const torrents = await call('list_torrents', { filter: 'downloading' });
  assert.equal(torrents.total_count, 1);
  assert.equal(torrents.torrents[0].hash, TORRENT_HASH);

  const trackers = await call('get_torrent_trackers', { hash: TORRENT_HASH });
  assert.equal(trackers.working_trackers, 1);
});

test('stdio 子进程的服务器 instructions 被下发', async () => {
  const info = client.getInstructions();
  assert.match(info, /qBittorrent MCP 服务器/);
  assert.match(info, /QBITTORRENT_URL/);
});
