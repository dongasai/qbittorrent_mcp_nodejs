/**
 * 写操作工具 + CLI 入口的集成测试。
 * 后端仍是 mock qBittorrent；CLI 用子进程真实拉起 src/cli.js。
 */

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';
import { startMockQbit, TORRENT_HASH } from './mock-qbit-server.js';

const HASH = TORRENT_HASH;
let mock;
let client;
let server;
let env;

before(async () => {
  mock = await startMockQbit();
  env = {
    ...process.env,
    QBITTORRENT_URL: mock.baseUrl,
    QBITTORRENT_USERNAME: 'admin',
    QBITTORRENT_PASSWORD: 'adminpass',
    QBITTORRENT_TIMEOUT: '5000',
  };
  const { server: s } = createServer({
    url: mock.baseUrl, username: 'admin', password: 'adminpass', timeout: 5000, verifySSL: true,
  });
  server = s;
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  client = new Client({ name: 'write-test', version: '1' });
  await client.connect(b);
});

after(async () => {
  await client.close();
  await server.close();
  await mock.close();
});

async function call(name, args = {}) {
  const res = await client.callTool({ name, arguments: args });
  return {
    isError: !!res.isError,
    value: res.isError ? res.content[0].text : JSON.parse(res.content[0].text),
  };
}

function lastWrite(path) {
  return [...mock.writeLog].reverse().find((w) => w.path === path);
}

describe('写操作工具（MCP 通道）', () => {
  test('pause / resume / recheck / reannounce 端点与参数正确', async () => {
    for (const [name, endpoint] of [
      ['pause_torrents', '/torrents/stop'],
      ['resume_torrents', '/torrents/start'],
      ['recheck_torrents', '/torrents/recheck'],
      ['reannounce_torrents', '/torrents/reannounce'],
    ]) {
      const r = await call(name, { hashes: HASH });
      assert.equal(r.isError, false, `${name} 不应报错`);
      assert.equal(r.value.success, true);
      assert.equal(lastWrite(endpoint).params.hashes, HASH);
    }
  });

  test('delete_torrents 必须显式 confirm=true，且 deleteFiles 正确下发', async () => {
    const denied = await call('delete_torrents', { hashes: HASH });
    assert.equal(denied.isError, true);
    assert.match(denied.value, /confirm/i);

    const ok = await call('delete_torrents', { hashes: HASH, confirm: true, deleteFiles: true });
    assert.equal(ok.isError, false);
    assert.equal(ok.value.delete_files, true);
    assert.equal(lastWrite('/torrents/delete').params.deleteFiles, 'true');
  });

  test('全局限速 bytes/s 与备选速度模式', async () => {
    const r = await call('set_global_limits', { download_limit_bytes: 1048576, upload_limit_bytes: 0 });
    assert.equal(r.isError, false);
    assert.equal(lastWrite('/transfer/setDownloadLimit').params.limit, '1048576');
    assert.equal(lastWrite('/transfer/setUploadLimit').params.limit, '0');

    const toggle = await call('toggle_speed_limits');
    assert.equal(toggle.isError, false);
    assert.equal(toggle.value.alternative_limits_enabled, true);
  });

  test('种子限速与分享限额走三个不同端点', async () => {
    const r = await call('set_torrent_limits', {
      hashes: HASH, download_limit_bytes: 1024, ratio_limit: 1.5, seeding_time_limit: -1,
    });
    assert.equal(r.isError, false);
    assert.deepEqual(Object.keys(r.value.applied).sort(), ['download_limit_bytes', 'share_limits']);
    assert.equal(lastWrite('/torrents/setDownloadLimit').params.limit, '1024');
    assert.equal(lastWrite('/torrents/setShareLimits').params.ratioLimit, '1.5');
    const share = lastWrite('/torrents/setShareLimits').params;
    assert.equal(share.seedingTimeLimit, '-1');
    // 5.3 要求六个参数齐全，缺一即 400
    assert.equal(share.inactiveSeedingTimeLimit, '-2');
    assert.equal(share.shareLimitAction, '-1');
    assert.equal(share.shareLimitsMode, '-1');
  });

  test('分类、标签、标志位、路径、重命名、tracker', async () => {
    assert.equal((await call('set_torrent_category', { hashes: HASH, category: 'linux' })).isError, false);
    assert.equal(lastWrite('/torrents/setCategory').params.category, 'linux');

    const tags = await call('manage_tags', { hashes: HASH, add_tags: ['a', 'b'], remove_tags: 'c' });
    assert.equal(tags.isError, false);
    assert.equal(lastWrite('/torrents/addTags').params.tags, 'a,b');
    assert.equal(lastWrite('/torrents/removeTags').params.tags, 'c');

    const flags = await call('set_torrent_flags', {
      hashes: HASH, force_start: true, toggle_sequential_download: true,
    });
    assert.equal(flags.isError, false);
    assert.equal(lastWrite('/torrents/setForceStart').params.value, 'true');
    assert.ok(lastWrite('/torrents/toggleSequentialDownload'));

    assert.equal((await call('set_torrent_location', { hashes: HASH, location: '/downloads/new', move: true })).isError, false);
    assert.equal(lastWrite('/torrents/setLocation').params.move, 'true');
    assert.equal((await call('rename_torrent', { hash: HASH, name: 'renamed' })).isError, false);
    assert.equal(lastWrite('/torrents/rename').params.name, 'renamed');
    assert.equal((await call('add_trackers', { hash: HASH, urls: ['http://t1', 'http://t2'] })).isError, false);
    assert.equal(lastWrite('/torrents/addTrackers').params.urls, 'http://t1\nhttp://t2');
  });

  test('set_file_priority 设置文件优先级', async () => {
    const r = await call('set_file_priority', { hash: HASH, id: [0, 2], priority: 7 });
    assert.equal(r.isError, false);
    assert.equal(r.value.success, true);
    assert.equal(lastWrite('/torrents/filePrio').params.hash, HASH);
    assert.equal(lastWrite('/torrents/filePrio').params.id, '0|2');
    assert.equal(lastWrite('/torrents/filePrio').params.priority, '7');

    const single = await call('set_file_priority', { hash: HASH, id: '3', priority: 0 });
    assert.equal(single.isError, false);
    assert.equal(lastWrite('/torrents/filePrio').params.id, '3');
    assert.equal(lastWrite('/torrents/filePrio').params.priority, '0');

    const bad = await call('set_file_priority', { hash: HASH, id: 0, priority: 5 });
    assert.equal(bad.isError, true);
    assert.match(bad.value, /priority/);
  });

  test('add_torrent 用 base64 走 multipart，urls 走表单', async () => {
    const b64 = Buffer.from('fake torrent bytes').toString('base64');
    const r = await call('add_torrent', { torrent_base64: b64, paused: true });
    assert.equal(r.isError, false);
    assert.equal(r.value.from, 'torrent_base64');
    assert.ok(lastWrite('/torrents/add').params.multipart_bytes > 0);
  });

  test('写工具缺少必要参数时返回 isError 而不是崩溃', async () => {
    const r = await call('set_global_limits', {});
    assert.equal(r.isError, true);
    assert.match(r.value, /至少要提供/);
  });
});

/** 拉起 CLI 子进程，收集 stdout/stderr 与退出码。 */
function runCli(args, input = '') {
  return new Promise((resolve) => {
    const p = spawn('node', ['src/cli.js', ...args], { env, cwd: process.cwd(), stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => resolve({ code, out: out.trim(), err: err.trim() }));
    p.stdin.end(input);
  });
}

function parseOut(r) {
  return JSON.parse(r.out);
}

describe('CLI 入口', () => {
  test('tools 输出 28 个工具的 JSON Schema 列表', async () => {
    const r = await runCli(['tools']);
    assert.equal(r.code, 0);
    const list = parseOut(r);
    assert.equal(list.length, 28);
    assert.ok(list.find((t) => t.name === 'delete_torrents').inputSchema.properties.confirm);
    assert.ok(list.find((t) => t.name === 'list_torrents').inputSchema.properties.filter.enum.length > 0);
  });

  test('<tool> --key value 简写：字符串/数字/布尔自动转型', async () => {
    const r = await runCli(['list_torrents', '--filter', 'downloading', '--limit', '1', '--reverse']);
    assert.equal(r.code, 0);
    const out = parseOut(r);
    assert.equal(out.total_count, 1);
    assert.equal(out.filters_applied.reverse, true);
    assert.equal(out.filters_applied.limit, 1);
  });

  test('call <tool> --json 传参，输出为工具原始 JSON', async () => {
    const r = await runCli(['call', 'get_torrent_properties', '--json',
      JSON.stringify({ hash: HASH, include_files: false })]);
    assert.equal(r.code, 0);
    const out = parseOut(r);
    assert.equal(out.torrent_info.hash, HASH);
    assert.equal(out.include_files, undefined);
  });

  test('顶层 --json 支持 {tool, arguments}（MCP tools/call 形状也可）', async () => {
    const r = await runCli(['--json', JSON.stringify({ method: 'tools/call', params: { name: 'get_server_info', arguments: {} } })]);
    assert.equal(r.code, 0);
    assert.equal(parseOut(r).application_version, 'v5.0.2');
  });

  test('stdin 管道输入（无参数 + --json - 两种方式）', async () => {
    const payload = JSON.stringify({ tool: 'get_global_limits', arguments: {} });
    const a = await runCli([], payload);
    const b = await runCli(['--json', '-'], payload);
    assert.equal(a.code, 0);
    assert.equal(b.code, 0);
    assert.equal(parseOut(a).success, true);
    assert.equal(parseOut(b).success, true);
  });

  test('--compact 单行输出，--help 输出 JSON 用法', async () => {
    const c = await runCli(['get_server_info', '--compact']);
    assert.equal(c.code, 0);
    assert.ok(!c.out.includes('\n  '));
    const h = await runCli(['--help']);
    assert.equal(h.code, 0);
    assert.ok(Array.isArray(parseOut(h).usage));
  });

  test('失败时 stdout 是 {ok:false,error}，退出码 1，stderr 无诊断噪声', async () => {
    const r = await runCli(['unknown_tool']);
    assert.equal(r.code, 1);
    const out = parseOut(r);
    assert.equal(out.ok, false);
    assert.match(out.error, /未知工具/);
    assert.equal(r.err, '');
  });

  test('CLI 写操作：--confirm 无值即 true，--file 读本地文件转 base64', async () => {
    const d = await runCli(['delete_torrents', '--hashes', HASH]);
    assert.equal(d.code, 1);
    const f = await runCli(['add_torrent', '--file', 'package.json', '--paused', '--compact']);
    assert.equal(f.code, 0);
    assert.equal(parseOut(f).from, 'torrent_base64');
  });

  test('CLI 的 --urls 参数不能被全局 --url 吃掉', async () => {
    const u = await runCli(['add_torrent', '--urls', 'magnet:?xt=urn:btih:abc', '--compact']);
    assert.equal(u.code, 0);
    assert.equal(parseOut(u).from, 'urls');
  });
});
