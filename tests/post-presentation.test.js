'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

test('post presentation consistently handles topics, replies and missing posts', async () => {
  const { isTopicPost, postDisplayName, postStatusText } = await import('../src/post-presentation.js');
  assert.equal(isTopicPost({ tid: 1, pid: 0 }), true);
  assert.equal(postDisplayName({ tid: 1, pid: 9, subject: '回复标题' }), '回复标题');
  assert.equal(postDisplayName({ tid: 1, pid: 9, subject: '' }), '无标题');
  assert.equal(postStatusText({ tid: 7, pid: 8, subject: '' }, '版头帖', '版头帖子').text, '版头帖：tid=7');
  assert.equal(postStatusText(null, '图片', '图片资源帖').tooltip, '尚未打开图片资源帖，单击可打开帖子');
});
