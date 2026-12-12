'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createNgaClient, parseNgaPayload, parsePostUrl } = require('../src/nga-client');

test('post addresses normalize without depending on Electron', () => {
  assert.deepEqual(parsePostUrl('/read.php?tid=42&pid=7'), {
    originalUrl: 'https://bbs.nga.cn/read.php?tid=42&pid=7', requestedUrl: 'https://bbs.nga.cn/read.php?tid=42&pid=7',
    kind: 'post', action: 'modify', fid: undefined, tid: 42, pid: 7, stid: undefined
  });
  assert.deepEqual(parsePostUrl('/thread.php?fid=-7'), { originalUrl: 'https://bbs.nga.cn/thread.php?fid=-7', kind: 'board-banner', fid: -7 });
});

test('NGA payload parser accepts raw control characters in strings', () => {
  assert.equal(parseNgaPayload('{"data":{"content":"a\tb"}}').data.content, 'a\tb');
  assert.equal(parseNgaPayload('var __U={"tid":42};').data.tid, 42);
});

test('client transport decodes and reports every parsed payload', async () => {
  const seen = [];
  const session = { fetch: async () => ({ ok: true, headers: { get: () => 'application/json; charset=utf-8' }, arrayBuffer: async () => Buffer.from('{"data":{"ok":1}}') }) };
  const client = createNgaClient({ onPayload: (payload) => seen.push(payload) });
  const payload = await client.requestJson(session, 'https://bbs.nga.cn/nuke.php', { a: 1 });
  assert.equal(payload.data.ok, 1);
  assert.deepEqual(seen, [payload]);
});

test('submission-only operations can require HTTP success instead of treating HTTP failures as submissions', async () => {
  const session = { fetch: async () => ({ ok: false, status: 403, headers: { get: () => 'application/json; charset=utf-8' }, arrayBuffer: async () => Buffer.from('{}') }) };
  const client = createNgaClient({ logger: { error: () => {} } });
  await assert.rejects(client.requestJson(session, 'https://bbs.nga.cn/nuke.php', {}, undefined, { allowHttpError: false }), /HTTP 403/);
  assert.deepEqual(await client.requestJson(session, 'https://bbs.nga.cn/nuke.php', {}), {});
});
