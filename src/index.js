#!/usr/bin/env node
/**
 * 可执行入口（bin: qbitmcp）。默认 stdio 传输，供 MCP 客户端直接拉起。
 */

import { runStdio } from './server.js';

runStdio().catch((err) => {
  process.stderr.write(`qbitmcp 启动失败：${err?.message || err}\n`);
  process.exit(1);
});

// 客户端断开（stdin 关闭）时优雅退出
process.stdin.on('close', () => process.exit(0));
