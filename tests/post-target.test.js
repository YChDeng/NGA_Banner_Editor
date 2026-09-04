'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveEditablePostTarget } = require('../src/post-target');
const { parsePostUrl } = require('../src/nga-client');
const { extractBoardBannerHref } = require('../src/board-banner-domain');

test('board target resolves the current banner link while preserving requested address', async () => {
  const parsed = parsePostUrl('https://bbs.nga.cn/thread.php?fid=428');
  const resolved = await resolveEditablePostTarget(parsed, {
    readBoard: async () => '<div id="toptopics"><h3><a href="/read.php?tid=47168557">版头</a></h3></div>',
    parsePostUrl,
    extractBoardBannerHref
  });
  assert.equal(resolved.tid, 47168557);
  assert.equal(resolved.requestedUrl, parsed.originalUrl);
  assert.equal(resolved.boardFid, 428);
});

test('post targets pass through and boards without a banner fail clearly', async () => {
  const post = parsePostUrl('https://bbs.nga.cn/read.php?tid=12&pid=34');
  assert.equal(await resolveEditablePostTarget(post, { readBoard: async () => '', parsePostUrl, extractBoardBannerHref }), post);
  await assert.rejects(
    resolveEditablePostTarget(parsePostUrl('https://bbs.nga.cn/thread.php?fid=428'), {
      readBoard: async () => '<html>没有版头</html>', parsePostUrl, extractBoardBannerHref
    }),
    /没有可编辑的版头帖/
  );
});
