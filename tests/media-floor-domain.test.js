const assert = require('node:assert/strict');
const test = require('node:test');

const {
  createdReplyPid,
  mergeFloors,
  pageInfo,
  replyCreationResult,
  rowsFromPayload,
  updateFloorSubject,
} = require('../src/media-floor-domain');

test('floor rows include every author and preserve unknown editability', () => {
  const payload = {
    data: {
      __R: {
        0: { tid: 88, pid: 0, lou: 0, authorid: 10, author: 'topic-owner' },
        1: { tid: 88, pid: 101, lou: 1, authorid: 11, author: 'other-user' },
        2: { tid: 88, pid: 102, lou: 2, authorid: 12, author: 'admin-editable' },
      },
      __U: {
        10: { username: 'topic-owner' },
        11: { username: 'other-user' },
        12: { username: 'admin-editable' },
      },
    },
  };

  const rows = rowsFromPayload(payload, 88);
  assert.deepEqual(rows.map((row) => row.pid), [0, 101, 102]);
  assert.deepEqual(rows.map((row) => row.authorName), ['topic-owner', 'other-user', 'admin-editable']);
  assert.ok(rows.every((row) => row.editability === 'unknown'));
  assert.ok(rows.every((row) => row.subject === ''));
});

test('floor rows decode reply subjects and fall back to the thread subject for the topic', () => {
  const rows = rowsFromPayload({
    data: {
      __T: { tid: 88, subject: '主题 &amp; 标题' },
      __R: {
        0: { tid: 88, pid: 0, lou: 0, subject: '' },
        1: { tid: 88, pid: 101, lou: 1, subject: '  回复 &lt;标题&gt;  ' },
        2: { tid: 88, pid: 102, lou: 2 },
      },
    },
  });

  assert.deepEqual(rows.map((row) => row.subject), ['主题 & 标题', '回复 <标题>', '']);
});

test('floor pages merge by pid, sort by floor and keep cached permission', () => {
  const previous = [
    { tid: 88, pid: 101, lou: 1, authorName: 'A', subject: '旧标题', editability: 'denied' },
    { tid: 88, pid: 0, lou: 0, authorName: 'T', subject: '主题', editability: 'editable' },
  ];
  const next = [
    { tid: 88, pid: 102, lou: 2, authorName: 'B', subject: '第二页', editability: 'unknown' },
    { tid: 88, pid: 101, lou: 1, authorName: 'A2', subject: '新标题', editability: 'unknown' },
  ];

  const editability = new Map([['88:0', 'editable'], ['88:101', 'denied']]);
  const merged = mergeFloors([previous, next], { currentPid: 102, editability });
  assert.deepEqual(merged.map((row) => row.pid), [0, 101, 102]);
  assert.equal(merged[0].label, '主题层 · T');
  assert.equal(merged[1].authorName, 'A2');
  assert.equal(merged[1].subject, '新标题');
  assert.equal(merged[1].editability, 'denied');
  assert.equal(merged[2].current, true);
  assert.equal(merged[2].label, '2楼 · B');
});

test('a saved title updates only the matching cached floor, including an empty reply title', () => {
  const floors = [
    { tid: 88, pid: 0, subject: '主题' },
    { tid: 88, pid: 101, subject: '回复' },
    { tid: 99, pid: 101, subject: '其他主题中的同 pid' },
  ];
  const updated = updateFloorSubject(floors, 88, 101, '');
  assert.notEqual(updated, floors);
  assert.equal(updated[0], floors[0]);
  assert.equal(updated[1].subject, '');
  assert.equal(updated[2], floors[2]);
  assert.equal(updateFloorSubject(updated, 88, 101, ''), updated, 'unchanged caches retain their identity');
});

test('NGA pagination metadata supports the read.php JSON response shape', () => {
  assert.deepEqual(pageInfo({ data: { __PAGE: 2, __ROWS: 43, __R__ROWS_PAGE: 20 } }), {
    currentPage: 2,
    totalPages: 3,
    totalRows: 43,
    rowsPerPage: 20,
  });
});

test('created reply pid is parsed from redirect urls and nested NGA payloads', () => {
  assert.equal(createdReplyPid({ url: 'https://bbs.nga.cn/read.php?tid=88&pid=123#pid123' }, 88), 123);
  assert.equal(createdReplyPid({ data: { redirect: '/read.php?tid=88&pid=456' } }, 88), 456);
  assert.equal(createdReplyPid({ message: 'ok' }, 88), 0);
});

test('reply creation accepts NGA success messages without hiding real errors', () => {
  assert.deepEqual(replyCreationResult({ error: '回复成功' }, 88), { created: true, pid: 0 });
  assert.deepEqual(replyCreationResult({ data: { __MESSAGE: [0, '回复成功', null, null, null, null, '/read.php?tid=88&pid=456'] } }, 88), { created: true, pid: 456 });
  assert.deepEqual(replyCreationResult({ url: '/read.php?tid=88&pid=123' }, 88), { created: true, pid: 123 });
  assert.deepEqual(replyCreationResult({ error: '39:请稍后再试' }, 88), { created: false, pid: 0 });
});
