/**
 * 服务层：持有单例 client，负责首次调用时登录、失败时清空状态以便下次重登。
 */

import { QbitClient, QbitError } from './client.js';

export class QbitService {
  constructor(settings) {
    this.settings = settings;
    this.client = null;
  }

  /** @returns {Promise<QbitClient>} 已登录的客户端 */
  async connect() {
    if (this.client?.session) return this.client;
    const client = new QbitClient({
      url: this.settings.url,
      username: this.settings.username,
      password: this.settings.password,
      timeout: this.settings.timeout,
      verifySSL: this.settings.verifySSL,
    });
    try {
      await client.login();
    } catch (err) {
      throw err;
    }
    this.client = client;
    return client;
  }

  /** 连接信息（不回显密码），未连接时 connected=false。 */
  info() {
    if (!this.client) {
      return {
        server_url: this.settings.url,
        username: this.settings.username || null,
        connected: false,
      };
    }
    return this.client.describe();
  }

  /** 关服时调用，尽力登出。 */
  async close() {
    const client = this.client;
    this.client = null;
    if (!client) return;
    try {
      await client.logout();
    } catch {
      /* 退出流程中忽略错误 */
    }
  }
}

export { QbitError };
