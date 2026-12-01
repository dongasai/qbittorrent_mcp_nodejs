/**
 * qBittorrent Web API v2 客户端（基于全局 fetch，无第三方 HTTP 依赖）。
 *
 * 只做三件事：登录拿会话 cookie、发请求、必要时重登一次。
 * 所有路径都在 /api/v2 之下，调用方传相对路径（如 '/torrents/info'）。
 *
 * 文档来源：qbit_wiki/WebUI-API-(qBittorrent-5.0).md
 */

export class QbitError extends Error {
  constructor(message, { status = 0, body = '', path = '' } = {}) {
    super(message);
    this.name = 'QbitError';
    this.status = status;
    this.body = body;
    this.path = path;
  }
}

export class QbitClient {
  /**
   * @param {object} options
   * @param {string} options.url           形如 http://<host>:<port>/，不带 /api/v2
   * @param {string} [options.username]
   * @param {string} [options.password]
   * @param {number} [options.timeout]     单次请求超时（毫秒）
   * @param {boolean} [options.verifySSL]  false 时对自签证书放行
   */
  constructor({ url, username = '', password = '', timeout = 30000, verifySSL = true }) {
    if (!url) throw new QbitError('缺少 qBittorrent 地址（QBITTORRENT_URL）');
    this.baseUrl = url.replace(/\/+$/, '');
    this.username = username;
    this.password = password;
    this.timeout = timeout;
    this.verifySSL = verifySSL;
    /** @type {{name: string, value: string} | null} qBittorrent 会话 cookie（4.x 为 SID，5.x 为 QBT_SID_<port>） */
    this.session = null;
    this.connected = false;
    this.version = null;

    // Node 内置 fetch 没有按请求关闭证书校验的开关，只能改进程级环境变量；
    // 仅在 https + verifySSL=false 时生效，并在 stderr 明确告警，避免静默降级。
    if (!verifySSL && this.baseUrl.startsWith('https://')) {
      process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
      process.stderr.write('[qbitmcp] 警告：QBITTORRENT_VERIFY_SSL=false，已全局关闭 TLS 证书校验\n');
    }
  }

  /** 供工具回填 connection 信息，绝不包含密码。 */
  describe() {
    return {
      server_url: this.baseUrl,
      username: this.username || null,
      connected: this.connected,
      application_version: this.version,
    };
  }

  /** @returns {Promise<string>} 应用版本号，如 v5.0.2 */
  async login() {
    const res = await this.#raw('POST', '/auth/login', {
      form: { username: this.username, password: this.password },
      auth: false,
    });

    if (res.status === 403) {
      throw new QbitError('qBittorrent 因失败次数过多封禁了当前 IP，请稍后重试或在 WebUI 解除封禁', {
        status: 403,
        path: '/auth/login',
      });
    }

    if (!res.session) {
      const hint = res.status === 204 ? '已返回 204，但未下发会话 cookie' : `HTTP ${res.status}`;
      throw new QbitError(`登录失败：未获得会话 cookie（${hint}）`, {
        status: res.status,
        body: res.text,
        path: '/auth/login',
      });
    }

    this.session = res.session;
    this.connected = true;
    this.version = (await this.getText('/app/version')).trim() || null;
    return this.version;
  }

  async logout() {
    if (!this.session) return;
    try {
      await this.#raw('POST', '/auth/logout', { auth: false });
    } finally {
      this.session = null;
      this.connected = false;
    }
  }

  /**
   * 发一次请求；403/401 时自动重登并重试一次（qBittorrent 重启后 cookie 会失效）。
   * @param {'GET'|'POST'} method
   * @param {string} path   相对 /api/v2 的路径
   * @param {{query?: object, form?: object|URLSearchParams, multipart?: FormData, retry?: boolean}} [opts]
   */
  async #raw(method, path, { query, form, multipart, auth = true, retry = true } = {}) {
    if (auth && !this.session) {
      throw new QbitError('尚未登录 qBittorrent（内部调用顺序错误）', { path });
    }

    const url = new URL(`${this.baseUrl}/api/v2${path}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v === undefined || v === null) continue;
        url.searchParams.set(k, String(v));
      }
    }

    /** @type {Record<string,string>} */
    const headers = {
      // qBittorrent 要求 Referer/Origin 与 Host 同源，否则会拒绝请求。
      Referer: this.baseUrl,
      Origin: this.baseUrl,
    };
    if (auth && this.session) headers.Cookie = `${this.session.name}=${this.session.value}`;

    let body;
    if (multipart) {
      // FormData 由 fetch 自行加 multipart/form-data; boundary=...，不能手写 Content-Type
      body = multipart;
    } else if (form) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(form)) {
        if (v === undefined || v === null) continue;
        params.set(k, String(v));
      }
      body = params.toString();
    }

    let res;
    try {
      res = await fetch(url, {
        method,
        headers,
        body,
        redirect: 'follow',
        signal: AbortSignal.timeout(this.timeout),
      });
    } catch (err) {
      const reason = err?.name === 'TimeoutError' ? `请求超时（${this.timeout}ms）` : err?.message || String(err);
      throw new QbitError(`无法连接 qBittorrent（${this.baseUrl}）：${reason}`, { path });
    }

    const text = await res.text();

    // 解析会话 cookie：qBittorrent 4.x 用 SID，5.x 用 QBT_SID_<WebUI端口>。
    const setCookie = res.headers.getSetCookie?.() ?? [];
    /** @type {Record<string,string>} */
    const cookies = {};
    /** @type {{name: string, value: string} | null} */
    let session = null;
    for (const line of setCookie) {
      const pair = line.split(';')[0];
      const idx = pair.indexOf('=');
      if (idx <= 0) continue;
      const name = pair.slice(0, idx).trim();
      const value = pair.slice(idx + 1).trim();
      cookies[name] = value;
      if (!session && (name === 'SID' || /^QBT_SID_/.test(name)) && value) {
        session = { name, value };
      }
    }

    if (session) this.session = session;

    if ((res.status === 401 || res.status === 403) && auth && retry) {
      this.session = null;
      this.connected = false;
      await this.login();
      return this.#raw(method, path, { query, form, multipart, auth, retry: false });
    }

    return { status: res.status, headers: res.headers, text, cookies, session };
  }

  /** GET 并解析 JSON，HTTP 非 2xx 抛错。 */
  async getJSON(path, query) {
    const res = await this.#raw('GET', path, { query });
    this.#assertOk(res, path);
    try {
      return res.text.trim() === '' ? null : JSON.parse(res.text);
    } catch {
      throw new QbitError(`响应不是合法 JSON：${res.text.slice(0, 100)}`, { status: res.status, body: res.text, path });
    }
  }

  /** GET 纯文本（version / downloadLimit / pieceHashes 等都可能是裸文本）。 */
  async getText(path, query) {
    const res = await this.#raw('GET', path, { query });
    this.#assertOk(res, path);
    return res.text;
  }

  /** POST 表单。qBittorrent 的写接口多数返回 200 + 空体，失败也可能仍返回 200。 */
  async postForm(path, form) {
    const res = await this.#raw('POST', path, { form });
    this.#assertOk(res, path);
    return res.text;
  }

  /** POST multipart（仅 /torrents/add 需要上传 .torrent 文件时使用）。 */
  async postMultipart(path, formData) {
    const res = await this.#raw('POST', path, { multipart: formData });
    this.#assertOk(res, path);
    return res.text;
  }

  #assertOk(res, path) {
    if (res.status >= 200 && res.status < 300) return;
    const hint =
      res.status === 404 ? '（种子哈希不存在，或该端点在此版本中不可用）' : '';
    throw new QbitError(`qBittorrent 返回 HTTP ${res.status}${hint}：${res.text.trim().slice(0, 200)}`, {
      status: res.status,
      body: res.text,
      path,
    });
  }
}
