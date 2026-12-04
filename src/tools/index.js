/**
 * 工具注册表：一处列出全部工具定义与处理函数，MCP 与 CLI 共用。
 *
 * 只读工具（12 个）与 qbit_laravel 的 MCP 工具清单一一对应：
 *   get_server_info, get_app_preferences, get_global_limits, get_main_data,
 *   list_torrents, get_torrent_peers_data, get_torrent_properties,
 *   get_torrent_trackers, get_torrent_web_seeds, get_torrent_contents,
 *   get_torrent_piece_states, get_torrent_piece_hashes
 *
 * 写工具（16 个）：
 *   pause_torrents, resume_torrents, delete_torrents, recheck_torrents,
 *   reannounce_torrents, add_torrent, set_global_limits, toggle_speed_limits,
 *   set_torrent_limits, set_torrent_category, manage_tags, set_torrent_flags,
 *   set_torrent_location, rename_torrent, add_trackers, set_file_priority
 */

import * as serverInfo from './get_server_info.js';
import * as appPreferences from './get_app_preferences.js';
import * as globalLimits from './get_global_limits.js';
import * as mainData from './get_main_data.js';
import * as listTorrents from './list_torrents.js';
import * as peersData from './get_torrent_peers_data.js';
import * as properties from './get_torrent_properties.js';
import * as trackers from './get_torrent_trackers.js';
import * as webSeeds from './get_torrent_web_seeds.js';
import * as contents from './get_torrent_contents.js';
import * as pieceStates from './get_torrent_piece_states.js';
import * as pieceHashes from './get_torrent_piece_hashes.js';

import * as writeActions from './write-actions.js';
import * as writeTransfer from './write-transfer.js';
import * as writeTorrent from './write-torrent.js';
import * as addTorrent from './add-torrent.js';

const modules = [
  serverInfo,
  appPreferences,
  globalLimits,
  mainData,
  listTorrents,
  peersData,
  properties,
  trackers,
  webSeeds,
  contents,
  pieceStates,
  pieceHashes,
  writeActions.pauseTorrents,
  writeActions.resumeTorrents,
  writeActions.deleteTorrents,
  writeActions.recheckTorrents,
  writeActions.reannounceTorrents,
  addTorrent.addTorrent,
  writeTransfer.setGlobalLimits,
  writeTransfer.toggleSpeedLimits,
  writeTorrent.setTorrentLimits,
  writeTorrent.setTorrentCategory,
  writeTorrent.manageTags,
  writeTorrent.setTorrentFlags,
  writeTorrent.setTorrentLocation,
  writeTorrent.renameTorrent,
  writeTorrent.addTrackers,
  writeTorrent.setFilePriority,
];

/** @returns {Array<{def: object, handler: Function}>} */
export const tools = modules.map((m) => ({ def: m.def, handler: m.handler }));

/** 按名字查找工具（CLI 用）。 */
export function findTool(name) {
  return tools.find((t) => t.def.name === name) ?? null;
}
