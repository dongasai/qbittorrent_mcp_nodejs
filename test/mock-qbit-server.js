/**
 * 测试用 mock qBittorrent Web API v2 服务器。
 *
 * 覆盖 MCP 工具实际用到的端点，行为尽量贴官方文档：
 *   POST /api/v2/auth/login        → 200 + Set-Cookie: SID=...
 *   GET  /api/v2/app/*             → 版本/构建信息/默认保存路径/偏好
 *   GET  /api/v2/transfer/info     → bytes/s 口径的限速与统计
 *   GET  /api/v2/sync/maindata     → server_state + torrents
 *   GET  /api/v2/sync/torrentPeers → peers 映射
 *   GET  /api/v2/torrents/*        → info/properties/trackers/webseeds/files/pieceStates/pieceHashes
 *
 * 未登录访问返回 403，用于验证客户端自动重登逻辑。
 */

import { createServer } from 'node:http';

export const TORRENT_HASH = '8c212779b4abde7c6bc608063a0d008b7e40ce32';

const FIXTURES = {
  torrents: [
    {
      hash: TORRENT_HASH,
      name: 'debian-13.0-amd64-CD-1.iso',
      size: 657457152,
      total_size: 657457152,
      progress: 0.16108787059783936,
      dlspeed: 9681262,
      upspeed: 0,
      downloaded: 105912350,
      uploaded: 0,
      ratio: 0,
      state: 'downloading',
      priority: 1,
      eta: 87,
      amount_left: 551544802,
      num_seeds: 54,
      num_complete: -1,
      num_leechs: 2,
      num_incomplete: -1,
      category: 'linux',
      tags: 'iso, test',
      save_path: '/downloads',
      content_path: '/downloads/debian-13.0-amd64-CD-1.iso',
      added_on: 1762300000,
      completion_on: 0,
      last_activity: 1762390000,
      time_active: 90000,
      seeding_time: 0,
      tracker: 'http://bttracker.debian.org:6969/announce',
      magnet_uri: `magnet:?xt=urn:btih:${TORRENT_HASH}`,
      isPrivate: true,
      dl_limit: -1,
      up_limit: 1048576,
      max_ratio: -1,
      downloaded_session: 105912350,
      uploaded_session: 0,
      force_start: false,
      seq_dl: false,
      f_l_piece_prio: false,
      super_seeding: false,
      auto_tmm: false,
      availability: 0.87,
      reannounce: 640,
    },
    {
      hash: '54eddd830a5b58480a6143d616a97e3a6c23c439',
      name: 'kubuntu-22.04.5-desktop-amd64.iso',
      size: 4000000000,
      total_size: 4000000000,
      progress: 1,
      dlspeed: 0,
      upspeed: 220000,
      downloaded: 4000000000,
      uploaded: 5500000,
      ratio: 0.0013,
      state: 'stalledUP',
      priority: -1,
      eta: 8640000,
      amount_left: 0,
      num_seeds: 0,
      num_complete: 300,
      num_leechs: 0,
      num_incomplete: 12,
      category: '',
      tags: '',
      save_path: '/downloads',
      content_path: '/downloads/kubuntu-22.04.5-desktop-amd64.iso',
      added_on: 1762200000,
      completion_on: 1762300000,
      last_activity: 1762380000,
      time_active: 180000,
      seeding_time: 100000,
      tracker: '',
      magnet_uri: '',
      isPrivate: false,
      dl_limit: 0,
      up_limit: 0,
      max_ratio: 2,
      downloaded_session: 0,
      uploaded_session: 5500000,
      force_start: false,
      seq_dl: true,
      f_l_piece_prio: false,
      super_seeding: false,
      auto_tmm: true,
      availability: 1,
      reannounce: 1799,
    },
  ],
  properties: {
    save_path: '/downloads',
    creation_date: 1433605214,
    piece_size: 524288,
    comment: 'Debian CD from cdimage.debian.org',
    total_wasted: 23481724,
    total_uploaded: 0,
    total_uploaded_session: 0,
    total_downloaded: 105912350,
    total_downloaded_session: 105912350,
    up_limit: 1048576,
    dl_limit: -1,
    time_elapsed: 90000,
    seeding_time: 0,
    nb_connections: 3,
    nb_connections_limit: 250,
    share_ratio: 0,
    addition_date: 1762300000,
    completion_date: 0,
    created_by: '',
    dl_speed: 9681262,
    up_speed: 0,
    dl_speed_avg: 9736015,
    up_speed_avg: 410,
    eta: 87,
    last_seen: 0,
    peers: 1,
    peers_total: 89,
    pieces_have: 202,
    pieces_num: 1254,
    reannounce: 640,
    seeds: 54,
    seeds_total: 254,
    total_size: 657457152,
    isPrivate: true,
  },
  trackers: [
    { url: 'http://bttracker.debian.org:6969/announce', status: 2, tier: 0, num_peers: 100, num_seeds: 54, num_leeches: 46, num_downloaded: 5000, msg: '' },
    { url: '** [DHT] **', status: 0, tier: -1, num_peers: 0, num_seeds: 0, num_leeches: 0, num_downloaded: -1, msg: '' },
    { url: 'udp://tracker.example:1337/announce', status: 4, tier: 1, num_peers: 0, num_seeds: 0, num_leeches: -1, num_downloaded: -1, msg: 'unreachable' },
  ],
  webseeds: [{ url: 'http://cdn.example/debian.iso' }],
  files: [
    { index: 0, name: 'debian-13.0-amd64-CD-1.iso', size: 657457152, progress: 0.161, priority: 1, is_seed: false, piece_range: [0, 1253], availability: 0.87 },
    { index: 1, name: 'docs/readme.txt', size: 1024, progress: 1, priority: 6, is_seed: true, piece_range: [1254, 1254], availability: 1 },
  ],
  pieceStates: [0, 0, 2, 1, 0, 0, 2, 1],
  pieceHashes: [
    '54eddd830a5b58480a6143d616a97e3a6c23c439',
    'f8a99d225aa4241db100f88407fc3bdaead583ab',
    '928fb615b9bd4dd8f9e9022552c8f8f37ef76f58',
  ],
  preferences: {
    locale: 'zh_CN',
    save_path: '/downloads',
    temp_path_enabled: true,
    temp_path: '/downloads/incomplete',
    max_active_downloads: 5,
    max_active_torrents: 10,
    max_active_uploads: 3,
    max_connec: 500,
    max_connec_per_torrent: 100,
    dl_limit: 0,
    up_limit: -1,
    alt_dl_limit: 1024,
    alt_up_limit: 512,
    queueing_enabled: true,
    dht: true,
    pex: true,
    lsd: false,
    encryption: 0,
    anonymous_mode: false,
    listen_port: 6881,
    upnp: true,
    random_port: false,
    web_ui_port: 8989,
    use_https: false,
    disk_cache: 64,
    enable_os_cache: true,
    enable_embedded_tracker: false,
    embedded_tracker_port: 9000,
    web_ui_password: 'should-not-leak',
    proxy_password: 'should-not-leak-2',
  },
  transferInfo: {
    dl_info_speed: 9681262,
    dl_info_data: 681521119,
    up_info_speed: 220000,
    up_info_data: 10747904,
    dl_rate_limit: 0,
    up_rate_limit: 1048576,
    dht_nodes: 386,
    connection_status: 'connected',
    use_alt_speed_limits: false,
    free_space_on_disk: 123456789000,
  },
  peers: {
    '1.2.3.4:6881': {
      client: 'qBittorrent/5.0.2',
      connection: 'uTP',
      connection_type: 1,
      flags: 0x08 | 0x20,
      flags_desc: 'E I',
      progress: 0.5,
      dl_speed: 5000,
      up_speed: 100,
      downloaded: 2000,
      uploaded: 100,
      country: 'CN',
      relevance: 1,
    },
    '5.6.7.8:51413': {
      client: 'Transmission 4.0',
      connection: 'TCP',
      connection_type: 0,
      flags: 0x01,
      flags_desc: 'C',
      progress: 1,
      dl_speed: 0,
      up_speed: 255,
      downloaded: 10000,
      uploaded: 5000,
      country: 'US',
      relevance: 0.8,
    },
  },
};

/**
 * 启动 mock 服务器。
 * @returns {Promise<{baseUrl: string, close: () => Promise<void>, hits: Array<{method: string, path: string, query: URLSearchParams}>, setAuthBroken: (v:boolean)=>void}>}
 */
export async function startMockQbit({
  username = 'admin',
  password = 'adminpass',
  // qBittorrent 4.x 用 SID，5.x 用 QBT_SID_<WebUI端口>；默认按 5.x 行为
  cookieName = 'QBT_SID_8080',
} = {}) {
  const hits = [];
  /** 写操作记录：{ path, params }，供测试断言实际下发的参数 */
  const writeLog = [];
  let speedLimitsMode = 0;
  let sidCounter = 0;
  /** @type {Set<string>} */
  const validSids = new Set();
  let authBroken = false;

  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://mock');
    const path = url.pathname.replace(/^\/api\/v2/, '');
    hits.push({ method: req.method, path, query: url.searchParams });

    /** 统一 JSON 响应 */
    const json = (code, payload) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(payload));
    };
    const text = (code, body, headers = {}) => {
      res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', ...headers });
      res.end(body);
    };

    // ---- 登录（不需要 SID） ----
    if (path === '/auth/login' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const params = new URLSearchParams(body);
        const user = params.get('username');
        const pass = params.get('password');
        if (user !== username || pass !== password) {
          return text(200, 'Fails.');
        }
        sidCounter += 1;
        const sid = `mockSid${sidCounter}`;
        validSids.add(sid);
        // 与真实 qBittorrent 一致：登录成功返回 204 + 空体 + 会话 cookie
        return text(204, '', { 'Set-Cookie': `${cookieName}=${sid}; HttpOnly; SameSite=Lax; path=/` });
      });
      return;
    }

    // ---- 认证检查（除登录外都要求 SID） ----
    const cookie = req.headers.cookie || '';
    const match = new RegExp(`${cookieName}=([^;]+)`).exec(cookie);
    if (!match || !validSids.has(match[1]) || authBroken) {
      return text(403, 'Forbidden');
    }

    if (path === '/auth/logout') return text(200, '');

    // ---- 写操作（POST，成功统一 200 + 空体） ----
    const writePaths = new Set([
      '/torrents/stop', '/torrents/start', '/torrents/delete', '/torrents/recheck',
      '/torrents/reannounce', '/torrents/add', '/torrents/addTrackers',
      '/torrents/setDownloadLimit', '/torrents/setUploadLimit', '/torrents/setShareLimits',
      '/torrents/setCategory', '/torrents/addTags', '/torrents/removeTags',
      '/torrents/setForceStart', '/torrents/setSuperSeeding', '/torrents/setAutoManagement',
      '/torrents/toggleSequentialDownload', '/torrents/toggleFirstLastPiecePrio',
      '/torrents/setLocation', '/torrents/rename', '/torrents/filePrio',
      '/transfer/setDownloadLimit', '/transfer/setUploadLimit', '/transfer/toggleSpeedLimitsMode',
    ]);
    if (writePaths.has(path) && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const params = path === '/torrents/add'
          ? { multipart_bytes: body.length }
          : Object.fromEntries(new URLSearchParams(body));
        writeLog.push({ path, params });
        if (path === '/transfer/setDownloadLimit') FIXTURES.transferInfo.dl_rate_limit = Number(params.limit ?? 0);
        if (path === '/transfer/setUploadLimit') FIXTURES.transferInfo.up_rate_limit = Number(params.limit ?? 0);
        if (path === '/transfer/toggleSpeedLimitsMode') speedLimitsMode = speedLimitsMode ? 0 : 1;
        return text(200, '');
      });
      return;
    }
    if (path === '/transfer/speedLimitsMode') return text(200, String(speedLimitsMode));

    // ---- Application ----
    if (path === '/app/version') return text(200, 'v5.0.2');
    if (path === '/app/webapiVersion') return text(200, '2.11.4');
    if (path === '/app/buildInfo') {
      return text(
        200,
        JSON.stringify({
          qt: '6.7.2',
          libtorrent: '2.0.9.0',
          boost: '1.85.0',
          openssl: '3.3.1',
          bitness: 64,
        }),
      );
    }
    if (path === '/app/defaultSavePath') return text(200, '/downloads');
    if (path === '/app/preferences') return json(200, FIXTURES.preferences);

    // ---- Transfer / Sync ----
    if (path === '/transfer/info') return json(200, FIXTURES.transferInfo);
    if (path === '/sync/maindata') {
      const torrents = {};
      for (const t of FIXTURES.torrents) torrents[t.hash] = t;
      return json(200, {
        rid: 15,
        full_update: true,
        torrents,
        categories: { linux: { name: 'linux', savePath: '/downloads/linux' } },
        tags: ['iso', 'test'],
        server_state: { ...FIXTURES.transferInfo },
      });
    }
    if (path === '/sync/torrentPeers') {
      const hash = url.searchParams.get('hash');
      if (hash && hash !== TORRENT_HASH) return text(404, 'Not Found');
      return json(200, { rid: 3, full_update: true, peers: FIXTURES.peers });
    }

    // ---- Torrents ----
    if (path === '/torrents/info') {
      let list = FIXTURES.torrents;
      const hashes = url.searchParams.get('hashes');
      if (hashes) {
        const wanted = hashes.split('|').map((h) => h.toLowerCase());
        list = list.filter((t) => wanted.includes(t.hash.toLowerCase()));
      }
      const filter = url.searchParams.get('filter');
      if (filter === 'seeding') list = list.filter((t) => t.state.includes('UP'));
      if (filter === 'downloading') list = list.filter((t) => t.state === 'downloading');
      const sort = url.searchParams.get('sort');
      if (sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
      const limit = url.searchParams.get('limit');
      const offset = url.searchParams.get('offset');
      if (offset) list = list.slice(Number(offset));
      if (limit) list = list.slice(0, Number(limit));
      return json(200, list);
    }
    if (path === '/torrents/properties') {
      if (url.searchParams.get('hash') !== TORRENT_HASH) return text(404, 'Not Found');
      return json(200, FIXTURES.properties);
    }
    if (path === '/torrents/trackers') {
      if (url.searchParams.get('hash') !== TORRENT_HASH) return text(404, 'Not Found');
      return json(200, FIXTURES.trackers);
    }
    if (path === '/torrents/webseeds') return json(200, FIXTURES.webseeds);
    if (path === '/torrents/files') {
      if (url.searchParams.get('hash') !== TORRENT_HASH) return text(404, 'Not Found');
      return json(200, FIXTURES.files);
    }
    if (path === '/torrents/pieceStates') return json(200, FIXTURES.pieceStates);
    if (path === '/torrents/pieceHashes') return json(200, FIXTURES.pieceHashes);

    return text(404, `Unknown endpoint: ${path}`);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    hits,
    writeLog,
    /** 模拟 qBittorrent 重启：已签发的 SID 全部失效，但重新登录仍可拿到新 SID */
    invalidateSids: () => {
      validSids.clear();
    },
    /** 模拟服务不可用/封禁：任何请求（含登录）都返回 403 */
    setAuthBroken: (v) => {
      authBroken = v;
    },
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      }),
  };
}
