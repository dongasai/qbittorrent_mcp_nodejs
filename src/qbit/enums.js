/**
 * qBittorrent 枚举值的可读描述，集中一处避免各工具重复定义。
 *
 * 取值语义见 qbit_wiki/WebUI-API-(qBittorrent-5.0).md：
 *   tracker status 0-4、文件 priority 0/1/6/7、piece state 0-2。
 */

export const TRACKER_STATUS = {
  0: '已禁用（DHT/PeX/LSD 等特殊项）',
  1: '尚未联系',
  2: '正常工作',
  3: '正在更新',
  4: '已联系但不可用',
};

export const FILE_PRIORITY = {
  0: '不下载',
  1: '普通',
  6: '高',
  7: '最高',
};

export const PIECE_STATE = {
  0: '未下载',
  1: '下载中',
  2: '已下载',
};

export function trackerStatus(status) {
  return TRACKER_STATUS[Number(status)] ?? '未知状态';
}

export function filePriority(priority) {
  return FILE_PRIORITY[Number(priority)] ?? '未知';
}

export function pieceState(state) {
  return PIECE_STATE[Number(state)] ?? '未知';
}
