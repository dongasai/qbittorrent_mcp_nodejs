/**
 * 工具级集成测试：用 InMemoryTransport 把 MCP 客户端接到服务器，
 * 后端指向 mock qBittorrent，逐工具断言真实输出。
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';
import { startMockQbit, TORRENT_HASH } from './mock-qbit-server.js';

let mock;
let client;
let server;

before(async () => {
  mock = await startMockQbit();
  const settings = { url: mock.baseUrl, username: 'admin', password: 'adminpass', timeout: 5000, verifySSL: true };
  ({ server } = createServer(settings));
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(clientTransport);
});

after(async () => {
  await client.close();
  await server.close();
  await mock.close();
});

/** 调用工具并解析 JSON 输出。 */
async function call(name, args = {}) {
  const res = await client.callTool({ name, arguments: args });
  assert.ok(res.content?.[0]?.type === 'text', `${name} 应返回文本内容`);
  if (res.isError) return { error: res.content[0].text };
  return JSON.parse(res.content[0].text);
}

test('tools/list 暴露 28 个工具（12 只读 + 16 写操作）', async () => {
  const list = await client.listTools();
  const names = list.tools.map((t) => t.name).sort();
  assert.deepEqual(names, [
    'add_torrent',
    'add_trackers',
    'delete_torrents',
    'get_app_preferences',
    'get_global_limits',
    'get_main_data',
    'get_server_info',
    'get_torrent_contents',
    'get_torrent_peers_data',
    'get_torrent_piece_hashes',
    'get_torrent_piece_states',
    'get_torrent_properties',
    'get_torrent_trackers',
    'get_torrent_web_seeds',
    'list_torrents',
    'manage_tags',
    'pause_torrents',
    'reannounce_torrents',
    'recheck_torrents',
    'rename_torrent',
    'resume_torrents',
    'set_file_priority',
    'set_global_limits',
    'set_torrent_category',
    'set_torrent_flags',
    'set_torrent_limits',
    'set_torrent_location',
    'toggle_speed_limits',
  ]);
  assert.equal(list.tools.filter((t) => t.annotations?.readOnlyHint).length, 12);
  assert.equal(list.tools.filter((t) => !t.annotations?.readOnlyHint).length, 16);
});

test('get_server_info 返回版本、构建信息和默认保存路径', async () => {
  const out = await call('get_server_info');
  assert.equal(out.application_version, 'v5.0.2');
  assert.equal(out.api_version, '2.11.4');
  assert.equal(out.build_info.libtorrent, '2.0.9.0');
  assert.equal(out.default_save_path, '/downloads');
  assert.equal(out.connection_config.connected, true);
  assert.equal(out.connection_config.password, undefined, '连接信息不得回显密码');
});

test('get_app_preferences 分组正确且敏感字段被打码', async () => {
  const out = await call('get_app_preferences');
  assert.equal(out.success, true);
  assert.equal(out.preferences.downloads.save_path, '/downloads');
  assert.equal(out.preferences.connection.listen_port, 6881);
  assert.equal(out.preferences.advanced.disk_cache_mib, 64);
  assert.equal(out.preferences.speed_limits.dl_limit_kib_per_s, 0);
  assert.equal(out.preferences.speed_limits.up_limit_kib_per_s, -1);
  assert.equal(out.preferences.raw.web_ui_password, '***（已隐藏）');
  assert.equal(out.preferences.raw.proxy_password, '***（已隐藏）');
  assert.equal(JSON.stringify(out).includes('should-not-leak'), false);
});

test('get_global_limits 用 bytes/s 口径并给出限制档位', async () => {
  const out = await call('get_global_limits');
  assert.equal(out.limits.download.raw_limit_bytes_per_s, 0);
  assert.equal(out.limits.download.formatted_limit, '无限制');
  assert.equal(out.limits.download.limit_level, '无限制');
  assert.equal(out.limits.upload.raw_limit_bytes_per_s, 1048576);
  assert.equal(out.limits.upload.formatted_limit, '1 MB/s');
  assert.equal(out.limits.upload.limit_level, '中速限制');
  assert.equal(out.limits.summary.both_unlimited, false);
});

test('get_main_data 汇总传输统计与种子计数', async () => {
  const out = await call('get_main_data');
  assert.equal(out.transfer_info.download_speed, 9681262);
  assert.equal(out.transfer_info.connection_status, 'connected');
  assert.equal(out.formatted_speeds.download_limit, '无限制');
  assert.equal(out.formatted_data.total_downloaded, '649.95 MB');
  assert.equal(out.torrent_counts.total, 2);
  assert.equal(out.torrent_counts.categories, 1);
});

test('list_torrents 映射 v5 字段名（dlspeed/upspeed/-1 限速）', async () => {
  const out = await call('list_torrents', {});
  assert.equal(out.total_count, 2);
  const first = out.torrents.find((t) => t.hash === TORRENT_HASH);
  assert.equal(first.download_speed, 9681262);
  assert.equal(first.formatted_download_speed, '9.23 MB/s');
  assert.equal(first.progress_percentage, '16.11%');
  assert.equal(first.dl_limit, -1);
  assert.equal(first.formatted_dl_limit, '无限制');
  assert.equal(first.up_limit, 1048576);
  assert.equal(first.formatted_up_limit, '1 MB/s');
  assert.equal(first.tags, 'iso, test');
  assert.equal(first.is_private, true);
  assert.equal(first.finished, false);
  const second = out.torrents.find((t) => t.state === 'stalledUP');
  assert.equal(second.finished, true);
  assert.equal(second.stalled, true);
});

test('list_torrents 支持 filter/sort/limit 并回显过滤条件', async () => {
  const out = await call('list_torrents', { filter: 'seeding', sort: 'name', limit: 1 });
  assert.equal(out.total_count, 1);
  assert.equal(out.torrents[0].state, 'stalledUP');
  assert.equal(out.filters_applied.filter, 'seeding');
  assert.equal(out.filters_applied.limit, 1);
  const queries = mock.hits.filter((h) => h.path === '/torrents/info');
  const last = queries.at(-1);
  assert.equal(last.query.get('filter'), 'seeding');
  assert.equal(last.query.get('limit'), '1');
});

test('list_torrents 的 all 过滤不应下发给服务器', async () => {
  await call('list_torrents', { filter: 'all' });
  const last = mock.hits.filter((h) => h.path === '/torrents/info').at(-1);
  assert.equal(last.query.get('filter'), null);
});

test('get_torrent_properties 组合属性、trackers 与文件列表', async () => {
  const out = await call('get_torrent_properties', { hash: TORRENT_HASH });
  assert.equal(out.torrent_info.name, 'debian-13.0-amd64-CD-1.iso');
  assert.equal(out.properties.formatted_piece_size, '512 KB');
  assert.equal(out.properties.pieces_num, 1254);
  assert.equal(out.properties.formatted_dl_limit, '无限制');
  assert.equal(out.trackers.length, 3);
  assert.equal(out.trackers[0].tier, 0, 'tier 0 应排在特殊项之前');
  assert.equal(out.trackers.at(-1).tier, -1, 'tier 为负的特殊项应排最后');
  assert.equal(out.file_count, 2);
  assert.equal(out.files[1].progress_percentage, '100.00%', '文件 progress 是 0..1 小数');
  assert.equal(out.files[1].priority_description, '高');
  assert.equal(out.files[1].path, 'docs');
});

test('get_torrent_properties 可关闭文件列表', async () => {
  const out = await call('get_torrent_properties', { hash: TORRENT_HASH, include_files: false });
  assert.equal(out.files.length, 0);
  assert.equal(out.file_count, 0);
});

test('get_torrent_properties 对不存在的哈希返回错误而不是抛异常', async () => {
  const out = await call('get_torrent_properties', { hash: 'deadbeef' });
  assert.match(out.error, /未找到哈希为 deadbeef 的种子/);
});

test('get_torrent_trackers 统计工作中的 tracker', async () => {
  const out = await call('get_torrent_trackers', { hash: TORRENT_HASH });
  assert.equal(out.tracker_count, 3);
  assert.equal(out.working_trackers, 1);
  const working = out.trackers.find((t) => t.status === 2);
  assert.equal(working.status_description, '正常工作');
  const disabled = out.trackers.find((t) => t.url.startsWith('**'));
  assert.equal(disabled.status_description, '已禁用（DHT/PeX/LSD 等特殊项）');
});

test('get_torrent_web_seeds 返回 URL 列表', async () => {
  const out = await call('get_torrent_web_seeds', { hash: TORRENT_HASH });
  assert.equal(out.web_seed_count, 1);
  assert.equal(out.web_seeds[0].url, 'http://cdn.example/debian.iso');
});

test('get_torrent_contents 汇总大小并按 0..1 计算总进度', async () => {
  const out = await call('get_torrent_contents', { hash: TORRENT_HASH });
  assert.equal(out.file_count, 2);
  assert.equal(out.total_size, 657458176);
  assert.equal(out.files[0].progress_percentage, '16.10%');
  const ratio = Number.parseFloat(out.overall_progress);
  assert.ok(ratio > 16 && ratio < 17, `整体进度应在 16-17%，实际 ${out.overall_progress}`);
});

test('get_torrent_contents 支持分页', async () => {
  const out = await call('get_torrent_contents', { hash: TORRENT_HASH, limit: 1, offset: 1 });
  assert.equal(out.files.length, 1);
  assert.equal(out.files[0].index, 1);
  assert.deepEqual(out.pagination, { limit: 1, offset: 1, returned_count: 1 });
});

test('get_torrent_piece_states 统计已下载片段', async () => {
  const out = await call('get_torrent_piece_states', { hash: TORRENT_HASH });
  assert.equal(out.total_pieces, 8);
  assert.equal(out.downloaded_pieces, 2);
  assert.equal(out.downloading_pieces, 2);
  assert.equal(out.downloaded_percentage, '25.00%');
  assert.equal(out.pieces[2].state_description, '已下载');
});

test('get_torrent_piece_states 分页后 index 连续', async () => {
  const out = await call('get_torrent_piece_states', { hash: TORRENT_HASH, limit: 3, offset: 2 });
  assert.equal(out.pieces.length, 3);
  assert.deepEqual(out.pieces.map((p) => p.index), [2, 3, 4]);
});

test('get_torrent_piece_hashes 返回 SHA1 列表', async () => {
  const out = await call('get_torrent_piece_hashes', { hash: TORRENT_HASH });
  assert.equal(out.total_pieces, 3);
  assert.equal(out.hash_algorithm, 'SHA1');
  assert.equal(out.pieces[0].hash, '54eddd830a5b58480a6143d616a97e3a6c23c439');
});

test('get_torrent_peers_data 走 /sync/torrentPeers 并解析 flags', async () => {
  const out = await call('get_torrent_peers_data', { hash: TORRENT_HASH });
  assert.equal(out.peers_data.total_peers, 2);
  assert.equal(out.peers_data.seeding_peers, 1);
  const p1 = out.peers_data.peers.find((p) => p.address === '1.2.3.4:6881');
  assert.equal(p1.ip, '1.2.3.4');
  assert.equal(p1.port, 6881);
  assert.equal(p1.progress_percentage, '50.00%');
  assert.equal(p1.flags.remote_interested, true);
  assert.equal(p1.flags.supports_extensions, true);
  assert.equal(p1.flags.choked, false);
  assert.equal(out.peers_data.peers.find((p) => p.address === '5.6.7.8:51413').flags.choked, true);
  assert.equal(out.statistics.total_download_speed, 5000);
});

test('get_torrent_peers_data 对不存在的哈希返回错误', async () => {
  const out = await call('get_torrent_peers_data', { hash: 'not-a-hash' });
  assert.match(out.error, /种子不存在/);
});

test('SID 失效时自动重登并成功重试', async () => {
  const loginsBefore = mock.hits.filter((h) => h.path === '/auth/login').length;

  // 模拟 qBittorrent 重启：旧 SID 失效，但重新登录能拿到新 SID
  mock.invalidateSids();

  const out = await call('get_server_info');
  assert.equal(out.application_version, 'v5.0.2', '重登后应正常返回');

  const loginsAfter = mock.hits.filter((h) => h.path === '/auth/login').length;
  assert.equal(loginsAfter, loginsBefore + 1, '旧 SID 收到 403 后应恰好重登一次');

  // 首个失败请求确实拿到了 403，证明走的是重试分支
  const paths = mock.hits.slice(-6).map((h) => `${h.method} ${h.path}`);
  assert.ok(paths.some((p) => p.includes('/app/version'), '重登后应重放原请求'));
});

test('凭据错误时返回可读错误而不是崩溃', async () => {
  const { server: badServer } = createServer({
    url: mock.baseUrl,
    username: 'admin',
    password: 'wrong-password',
    timeout: 3000,
    verifySSL: true,
  });
  const [srvT, cliT] = InMemoryTransport.createLinkedPair();
  await badServer.connect(srvT);
  const badClient = new Client({ name: 'bad-client', version: '1.0.0' });
  await badClient.connect(cliT);

  const res = await badClient.callTool({ name: 'get_server_info', arguments: {} });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /登录失败/);

  await badClient.close();
  await badServer.close();
});

test('服务端不可达时给出连接错误', async () => {
  const { server: deadServer } = createServer({
    url: 'http://127.0.0.1:1',
    username: 'admin',
    password: 'adminpass',
    timeout: 1500,
    verifySSL: true,
  });
  const [srvT, cliT] = InMemoryTransport.createLinkedPair();
  await deadServer.connect(srvT);
  const deadClient = new Client({ name: 'dead-client', version: '1.0.0' });
  await deadClient.connect(cliT);

  const res = await deadClient.callTool({ name: 'list_torrents', arguments: {} });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /无法连接 qBittorrent/);

  await deadClient.close();
  await deadServer.close();
});


test('兼容 qBittorrent 4.x 的 SID cookie 命名', async () => {
  const oldMock = await startMockQbit({ cookieName: 'SID' });
  const { server: oldServer } = createServer({
    url: oldMock.baseUrl,
    username: 'admin',
    password: 'adminpass',
    timeout: 5000,
    verifySSL: true,
  });
  const [srvT, cliT] = InMemoryTransport.createLinkedPair();
  await oldServer.connect(srvT);
  const oldClient = new Client({ name: 'old-client', version: '1.0.0' });
  await oldClient.connect(cliT);

  const res = await oldClient.callTool({ name: 'get_server_info', arguments: {} });
  assert.equal(res.isError, undefined);
  assert.equal(JSON.parse(res.content[0].text).application_version, 'v5.0.2');

  await oldClient.close();
  await oldServer.close();
  await oldMock.close();
});
