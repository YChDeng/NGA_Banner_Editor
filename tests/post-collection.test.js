'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { collectionFromData } = require('../src/post-collection-domain');
const { decodeNgaEditText, formatNgaValue } = require('../src/nga-client');

test('collection membership supports read headers, edit forms and packed topic_misc', () => {
  for (const data of [{ __T: { stid: 44346835 } }, { __ST: { tid: 44346835, subject: '[剧情]瑝览类书' } }, { stid: '44346835' }]) assert.equal(collectionFromData(data).stid, 44346835);
  const bytes = Buffer.alloc(11); bytes[0] = 1; bytes.writeUInt32BE(32, 1); bytes[5] = 2; bytes.writeUInt32BE(44346835, 6);
  assert.equal(collectionFromData({ __T: { topic_misc: bytes.toString('base64') } }).stid, 44346835);
  assert.equal(collectionFromData({}, { raw: { __ST: { tid: 44346835 } } }).stid, 44346835);
  assert.equal(collectionFromData({ __T: { stid: 0 } }, { stid: 44346835 }).stid, 0);
  assert.equal(collectionFromData({}).stid, 0);
  assert.throws(() => collectionFromData({ stid: -1 }), /无效/);
  assert.throws(() => collectionFromData({ __T: { topic_misc: 'AgA=' } }), /不完整/);
});

// Sanitized structure observed from the authenticated collection-list endpoint.
function fixture(stid, collectionResponse = { data: {
  __F: { fid: 854, name: '鸣潮', set_topic_tid: 44346835, set_topic_subject: '[剧情]瑝览类书' },
  __T: { 0: { tid: 47401315, subject: '普通主题' } }
} }) {
  const source = fs.readFileSync('src/main.js', 'utf8');
  const code = source.slice(source.indexOf('async function getPublishBoard('), source.indexOf('async function publishNewTopic('));
  const calls = [];
  const scope = { collectionFromData, decodeNgaEditText, formatNgaValue, mainPostContext: { tid: 47401315, fid: 854 }, BBS_ORIGIN: 'https://bbs.nga.cn', getNgaSession: () => ({}),
    requestJson: async (_session, url, params) => {
      calls.push({ url, params });
      if (url.endsWith('/read.php')) return { data: { __T: { fid: 854, stid } } };
      return params.stid && !params.fid ? collectionResponse : { data: { __F: { name: '鸣潮' } } };
    } };
  vm.createContext(scope); vm.runInContext(code, scope);
  return { scope, calls };
}

test('publish target retains the source collection and resolves its name instead of only the parent board', async () => {
  const { scope, calls } = fixture(44346835);
  const board = await scope.getPublishBoard();
  assert.equal(board.fid, 854);
  assert.equal(board.stid, 44346835);
  assert.equal(board.collectionName, '[剧情]瑝览类书');
  assert.equal(calls[2].params.stid, 44346835);
  assert.equal(calls[2].params.fid, undefined);
  assert.equal((await fixture(0).scope.getPublishBoard()).stid, 0);
  await assert.rejects(fixture(44346835, { data: {} }).scope.getPublishBoard(), /不会改发到父版面/);
  await assert.rejects(fixture(44346835, { error: '没有权限' }).scope.getPublishBoard(), /没有权限/);
});

test('collection identity is checked independently of its optional display name', async () => {
  const board = await fixture(44346835, { data: { __F: { fid: 854, set_topic_tid: 44346835, set_topic_subject: '' } } }).scope.getPublishBoard();
  assert.equal(board.collectionName, '集合');
  assert.equal(board.stid, 44346835);
  for (const data of [
    { __F: { fid: 854, set_topic_tid: 1, set_topic_subject: '错误集合' } },
    { __F: { fid: 414, set_topic_tid: 44346835, set_topic_subject: '错误版面' } },
    { __T: { subject: '错误的旧字段' } }
  ]) await assert.rejects(fixture(44346835, { data }).scope.getPublishBoard(), /不会改发到父版面/);
});

test('new form collection confirmation cannot fall back to the requested destination', async () => {
  const source = fs.readFileSync('src/main.js', 'utf8');
  const code = source.slice(source.indexOf('async function getPostContext('), source.indexOf('function sleep('));
  const scope = {
    collectionFromData, decodeNgaEditText, formatNgaValue,
    BBS_ORIGIN: 'https://bbs.nga.cn', getNgaSession: () => ({}),
    noteUploadUrl: () => {}, asAttachmentArray: () => [], buildAttachmentCatalog: () => [], attachmentState: () => [], lastUploadUrl: '',
    requestJson: async () => ({ data: { action: 'new', fid: 854, auth: 'test-auth', __F: { fid: 854 } } })
  };
  vm.createContext(scope); vm.runInContext(code, scope);
  const requested = { action: 'new', fid: 854, stid: 44346835 };
  assert.equal((await scope.getPostContext(requested)).stid, 0);
  scope.requestJson = async () => ({ data: { action: 'new', fid: 854, auth: 'test-auth', __ST: { tid: 44346835, subject: '[剧情]瑝览类书' } } });
  assert.equal((await scope.getPostContext(requested)).stid, 44346835);
});
