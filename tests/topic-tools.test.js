'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { topicCategories, topicColorParams, topicColorSettings, topicColorResult } = require('../src/topic-tools-domain');
const { decodeNgaEditText, formatNgaValue } = require('../src/nga-client');
const style = (changes = {}) => ({ color: '', bold: false, italic: false, strike: false, featured: 'keep', recommended: 'keep', ...changes });

test('categories decode NGA edit text and support direct, nested and PHP object rows', () => {
  const rows = [['[综合]', 1], ['[A&amp;B]', 0], ['[综合]', 0]];
  for (const data of [rows, [rows], { 0: rows[0], 1: rows[1], 2: rows[2] }]) {
    assert.deepEqual(topicCategories({ data }), [{ label: '[综合]', official: true }, { label: '[A&B]', official: false }]);
  }
  assert.deepEqual(topicCategories({ data: [] }), []);
  assert.throws(() => topicCategories({ error: ['没有登录'] }), /没有登录/);
  assert.throws(() => topicCategories({ data: { __MESSAGE: [39, '请等待'] } }), /39/);
  assert.throws(() => topicCategories({}), /未返回/);
});

test('title styles match NGA topic_misc big-endian bits and legacy fonts', () => {
  const packed = Buffer.from([2, 0, 0, 0, 5, 1, 0, 0, 0, 225, 0]).toString('base64');
  assert.deepEqual(topicColorSettings({ topic_misc: packed }), { color: 'red', bold: true, italic: true, strike: true });
  assert.deepEqual(topicColorSettings({ topic_misc: 'blue~1~1' }), { color: 'blue', bold: true, italic: true, strike: false });
  assert.deepEqual(topicColorSettings({}), { color: '', bold: false, italic: false, strike: false });
  assert.throws(() => topicColorSettings({ topic_misc: Buffer.from([1, 0]).toString('base64') }), /不完整/);
  assert.throws(() => topicColorSettings({ topic_misc: 'invalid!' }), /无法读取/);
});

test('color parameters preserve featured and recommendation values and can clear all styling', () => {
  assert.deepEqual(topicColorParams(style({ color: 'green', bold: true, italic: true, strike: true })), { font: ',B,I,U,green', opt: 48 });
  assert.deepEqual(topicColorParams(style()), { font: '', opt: 48 });
  assert.equal(topicColorParams(style({ featured: 'add', recommended: 'add' })).opt, 5);
  assert.equal(topicColorParams(style({ featured: 'remove', recommended: 'remove' })).opt, 10);
  assert.equal(topicColorParams(style({ featured: 'add', recommended: 'remove' })).opt, 9);
  assert.throws(() => topicColorParams(style({ featured: 'invalid' })), /精华/);
  assert.throws(() => topicColorParams(style({ recommended: 'invalid' })), /推荐/);
  for (const settings of [{}, { color: 'purple', bold: false, italic: false, strike: false }, { color: 'red', bold: 'false', italic: false, strike: false }]) assert.throws(() => topicColorParams(settings), /无效/);
});

test('topic operation classification distinguishes confirmed responses, submissions and explicit failures', () => {
  for (const response of [{ error: '操作成功' }, { data: { __MESSAGE: [0, '完成'] } }, { data: { __MESSAGE: { 0: '设置成功' } } }, { __MESSAGE: [null, '成功'] }, { data: { 0: '操作成功' } }]) {
    assert.equal(topicColorResult(response).ok, true);
    assert.equal(topicColorResult(response).confirmed, true);
  }
  for (const response of [{}, { data: {} }, { data: { __MESSAGE: [] } }, { data: { __MESSAGE: [null, null] } }, { data: { 0: ['未知响应格式'] } }]) {
    assert.equal(topicColorResult(response).ok, true);
    assert.equal(topicColorResult(response).confirmed, false);
    assert.equal(topicColorResult(response).message, '已提交标题样式修改');
  }
  for (const response of [{ data: { __MESSAGE: [39, '请等待'] } }, { data: { __MESSAGE: [null, '权限不足'] } }, { error: '没有权限', data: { __MESSAGE: [0, '成功'] } }, { error: '操作成功前请登录' }]) assert.equal(topicColorResult(response).ok, false);
});

function fixture(response) {
  const source = fs.readFileSync('src/main.js', 'utf8');
  const code = source.slice(source.indexOf('async function getTopicCategories('), source.indexOf('function samePost('));
  const calls = [];
  const context = { tid: 123, pid: 0, fid: 854, raw: { __F: { name: '鸣潮' } }, content: '已发布正文', subject: '标题' };
  const scope = { mainPostContext: context, topicCategories, topicColorParams, topicColorSettings, topicColorResult, decodeNgaEditText, formatNgaValue,
    console: { info: () => {} },
    BBS_ORIGIN: 'https://bbs.nga.cn', getNgaSession: () => ({}), getPublishBoard: async () => { throw new Error('集合名称无法读取'); },
    requestJson: async (_session, url, params, _signal, options) => { calls.push({ url, params, options }); return response; } };
  vm.createContext(scope); vm.runInContext(code, scope);
  return { scope, calls, context };
}

test('categories use the board topic_key endpoint and do not publish the title', async () => {
  const { scope, calls, context } = fixture({ data: [['[综合]', 1]] });
  const result = await scope.getTopicCategories();
  assert.equal(result.categories[0].label, '[综合]');
  assert.equal(calls[0].params.__lib, 'topic_key');
  assert.equal(calls[0].params.fid, 854);
  assert.equal(calls[0].params.stid, undefined);
  assert.equal(calls.length, 1);
  assert.equal(result.board.name, '鸣潮');
  assert.equal(scope.mainPostContext, context);
  assert.equal(context.subject, '标题');
});

test('collection categories use only the parent fid, and invalid fids never send requests', async () => {
  const { scope, calls, context } = fixture({ data: [['[剧情讨论]', 1]] });
  context.stid = 44346835;
  assert.equal((await scope.getTopicCategories()).categories[0].label, '[剧情讨论]');
  assert.equal(calls[0].params.fid, 854);
  assert.equal(calls[0].url, 'https://bbs.nga.cn/nuke.php');
  for (const fid of [undefined, 0, 'invalid', 1.5]) {
    context.fid = fid;
    await assert.rejects(scope.getTopicCategories(), /无法获取/);
  }
  assert.equal(calls.length, 1);
});

test('color saves use topic operations without posting the editor or altering its baseline', async () => {
  const { scope, calls, context } = fixture({ data: { __MESSAGE: [0, '成功'] } });
  const result = await scope.setTopicColor(style({ tid: 123 }));
  assert.equal(result.message, '已提交标题样式修改');
  assert.equal(calls[0].url, 'https://bbs.nga.cn/nuke.php');
  assert.equal(calls[0].params.__lib, 'topic_color');
  assert.equal(calls[0].params.opt, 48);
  assert.equal(calls[0].params.__output, 3);
  assert.equal(calls[0].options.allowHttpError, false);
  assert.equal(calls[0].params.post_content, undefined);
  assert.equal(calls[0].options.keepEmptyKeys[0], 'font');
  assert.equal(scope.mainPostContext, context);
  await assert.rejects(scope.setTopicColor({ tid: 456 }), /已变化/);
  scope.mainPostContext = { tid: 123, pid: 9 };
  await assert.rejects(scope.setTopicColor({ tid: 123 }), /主楼/);
  await assert.rejects(scope.getTopicColor(), /主楼/);
  assert.equal(calls.length, 1);
});

test('an unrecognized style response does not falsely report failure; server rejections still fail', async () => {
  const { scope } = fixture({ data: { changed: true } });
  const result = await scope.setTopicColor(style({ tid: 123, featured: 'add', recommended: 'remove' }));
  assert.equal(result.ok, true);
  assert.equal(result.confirmed, false);
  assert.equal(result.message, '已提交标题样式修改');
  const denied = fixture({ error: '权限不足' });
  await assert.rejects(denied.scope.setTopicColor(style({ tid: 123 })), /权限不足/);
});
