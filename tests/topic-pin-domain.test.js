const assert = require('node:assert/strict');
const test = require('node:test');

const { topicPinParams } = require('../src/topic-pin-domain');

test('topic pin defaults map to direct display while preserving featured and recommendation state', () => {
  assert.deepEqual(topicPinParams({ level: 'direct', featured: 'keep', recommended: 'keep' }), { level: 9, opt: 48 });
});

test('topic pin modes and option flags map to NGA values', () => {
  assert.deepEqual(topicPinParams({ level: 'remove', featured: 'remove', recommended: 'add' }), { level: 0, opt: 6 });
  assert.deepEqual(topicPinParams({ level: 'first', featured: 'add', recommended: 'remove' }), { level: 8, opt: 9 });
  assert.deepEqual(topicPinParams({ level: 'app', featured: 'keep', recommended: 'keep' }), { level: 7, opt: 48 });
  assert.deepEqual(topicPinParams({ level: 'normal', featured: 'keep', recommended: 'keep' }), { level: 1, opt: 48 });
});

test('topic pin rejects unknown renderer values', () => {
  assert.throws(() => topicPinParams({ level: 'other', featured: 'keep', recommended: 'keep' }), /置顶方式/);
  assert.throws(() => topicPinParams({ level: 'direct', featured: 'other', recommended: 'keep' }), /精华设置/);
  assert.throws(() => topicPinParams({ level: 'direct', featured: 'keep', recommended: 'other' }), /推荐值设置/);
});
