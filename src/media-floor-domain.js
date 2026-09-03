function asRows(value) {
  if (!value || typeof value !== 'object') return [];
  return Array.isArray(value) ? value.filter(Boolean) : Object.values(value).filter(Boolean);
}

function toInteger(value, fallback = 0) {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) ? number : fallback;
}

function decodeNgaText(value) {
  return String(value == null ? '' : value)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#92;/gi, '\\')
    .replace(/&#36;/gi, '$')
    .replace(/&amp;/gi, '&');
}

function pageInfo(payload) {
  const data = payload && payload.data || {};
  const totalRows = Math.max(0, toInteger(data.__R__ROWS ?? data.__ROWS, 0));
  const rowsPerPage = Math.max(1, toInteger(data.__R__ROWS_PAGE, 20));
  return {
    currentPage: Math.max(1, toInteger(data.__PAGE, 1)),
    totalRows,
    rowsPerPage,
    totalPages: Math.max(1, Math.ceil(totalRows / rowsPerPage))
  };
}

function rowsFromPayload(payload) {
  const data = payload && payload.data || {};
  const users = data.__U && typeof data.__U === 'object' ? data.__U : {};
  return asRows(data.__R).map((row) => {
    const tid = toInteger(row.tid ?? data.__T?.tid, 0);
    const pid = toInteger(row.pid, 0);
    const lou = toInteger(row.lou, pid ? -1 : 0);
    const authorId = toInteger(row.authorid, 0);
    const user = users[authorId] || users[String(authorId)] || {};
    const authorName = String(user.username || row.author || '').trim();
    const rawSubject = pid > 0
      ? row.subject
      : (row.subject == null || row.subject === '' ? data.__T?.subject : row.subject);
    const subject = decodeNgaText(rawSubject).trim();
    return { tid, pid, lou, authorId, authorName, subject, editability: 'unknown' };
  }).filter((floor) => floor.tid > 0 && floor.lou >= 0);
}

function mergeFloors(groups, options = {}) {
  const currentPid = toInteger(options.currentPid, 0);
  const editability = options.editability instanceof Map ? options.editability : new Map();
  const byPid = new Map();
  for (const floor of groups.flatMap((group) => Array.isArray(group) ? group : [])) {
    const key = floor.pid > 0 ? String(floor.pid) : 'topic:' + floor.tid;
    const previous = byPid.get(key);
    if (!previous || floor.lou <= previous.lou) byPid.set(key, floor);
  }
  return [...byPid.values()].sort((left, right) => left.lou - right.lou || left.pid - right.pid).map((floor) => {
    const key = floor.tid + ':' + floor.pid;
    const authorSuffix = floor.authorName ? ' · ' + floor.authorName : '';
    return {
      ...floor,
      kind: floor.pid > 0 ? 'reply' : 'topic',
      label: (floor.pid > 0 ? floor.lou + '楼' : '主题层') + authorSuffix,
      originalUrl: 'https://bbs.nga.cn/read.php?tid=' + floor.tid + (floor.pid > 0 ? '&pid=' + floor.pid : ''),
      current: floor.pid === currentPid,
      editability: editability.get(key) || 'unknown'
    };
  });
}

function updateFloorSubject(floors, tid, pid, subject) {
  const targetTid = toInteger(tid, 0);
  const targetPid = toInteger(pid, 0);
  const nextSubject = String(subject == null ? '' : subject);
  let changed = false;
  const next = (Array.isArray(floors) ? floors : []).map((floor) => {
    if (toInteger(floor.tid, 0) !== targetTid || toInteger(floor.pid, 0) !== targetPid || String(floor.subject || '') === nextSubject) return floor;
    changed = true;
    return { ...floor, subject: nextSubject };
  });
  return changed ? next : floors;
}

function createdReplyPid(response, expectedTid) {
  const data = response && response.data || {};
  const message = data.__MESSAGE || response && response.__MESSAGE || [];
  const values = [message[5], message[6], data.pid, response && response.pid];
  const seen = new Set();
  const visit = (value, depth = 0) => {
    if (value === undefined || value === null || depth > 5 || seen.has(value)) return;
    if (typeof value === 'string' || typeof value === 'number') {
      values.push(String(value));
      return;
    }
    if (typeof value !== 'object') return;
    seen.add(value);
    for (const child of Object.values(value)) visit(child, depth + 1);
  };
  visit(response);
  for (const value of values) {
    if (value === undefined || value === null) continue;
    const text = String(value);
    const tidMatch = text.match(/(?:[?&]|\b)tid=(\d+)/i);
    if (tidMatch && expectedTid && toInteger(tidMatch[1]) !== toInteger(expectedTid)) continue;
    const match = text.match(/(?:[?&]|\b)pid=(\d+)/i) || text.match(/#pid(\d+)/i) || text.match(/"pid"\s*:\s*(\d+)/i);
    if (match) return toInteger(match[1], 0);
  }
  return 0;
}

function replyCreationResult(response, expectedTid) {
  const pid = createdReplyPid(response, expectedTid);
  const data = response && response.data || {};
  const message = data.__MESSAGE || response && response.__MESSAGE;
  const values = [response && response.error, message && message[0], message && message[1]]
    .filter((value) => value !== undefined && value !== null)
    .map((value) => String(value).trim())
    .filter(Boolean);
  const zeroCode = Array.isArray(message) && (message[0] === 0 || message[0] === '0' || message[0] === '');
  const explicitSuccess = values.some((value) => /^(?:0\s*:\s*)?回复成功[。！!]?$/.test(value));
  return { created: Boolean(pid || zeroCode || explicitSuccess), pid };
}

module.exports = { createdReplyPid, decodeNgaText, mergeFloors, pageInfo, replyCreationResult, rowsFromPayload, updateFloorSubject };
