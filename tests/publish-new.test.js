const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { postPublicationResult } = require('../src/post-publication-domain');
const { parseNgaPayload, parsePostUrl } = require('../src/nga-client');

function fixture(response) {
  const requests = [];
  const cooldowns = [];
  const formOptions = [];
  const opened = [];
  const source = fs.readFileSync('src/main.js', 'utf8');
  const code = source.slice(source.indexOf('async function submitPost('), source.indexOf('async function getPublishBoard(')) + source.slice(source.indexOf('async function publishNewTopic('), source.indexOf('async function savePost('));
  const original = { tid: 123, pid: 456, subject: '原回复', content: '原正文' };
  const scope = {
    postPublicationResult,
    URL, parsePostUrl,
    openEditablePostContext: async (parsed) => {
      opened.push(parsed);
      return { ...parsed, pid: 0, subject: '新主题', content: '草稿正文', attachments: [] };
    },
    mainPostContext: original, saveTraceSequence: 0, DEFAULT_POST_SAVE_COOLDOWN_MS: 3000,
    BBS_ORIGIN: 'https://bbs.nga.cn', getNgaSession: () => ({}),
    getPublishBoard: async () => ({ fid: 854, name: '鸣潮' }),
    updatePublishedPostList: async () => ({ status: 'disabled', message: '' }),
    validatePostListBeforePublish: async () => {},
    waitForSaveCooldown: async () => {}, startSaveCooldown: (ms, reason) => cooldowns.push({ ms, reason }), retryDelay: () => 2000,
    saveLog: () => {}, console: { info: () => {} }, refreshPostContext: async (context) => context,
    getPostContext: async (params) => { requests.push(params); return { auth: 'new-auth', stid: params.stid || 0 }; },
    requestJson: async (_session, _url, params, _signal, options) => { requests.push(params); formOptions.push(options); return typeof response === 'function' ? response(params) : response; },
    responseError: (value) => value.error || '39:请等待',
  };
  vm.createContext(scope);
  vm.runInContext(code, scope);
  return { scope, requests, original, cooldowns, formOptions, opened };
}

test('new topics pass the original collection to both the new form and final submission', async () => {
  const { scope, requests } = fixture({ data: { __MESSAGE: [0, '成功'] } });
  scope.getPublishBoard = async () => ({ fid: 854, name: '鸣潮', stid: 44346835, collectionName: '[剧情]瑝览类书' });
  const result = await scope.publishNewTopic('正文', '标题');
  assert.equal(requests[0].stid, 44346835);
  assert.equal(requests[1].stid, 44346835);
  assert.equal(requests[1].fid, 854);
  assert.match(result.message, /瑝览类书.*stid=44346835/);
});

test('a new form that loses the collection aborts before submitting, with no parent-board fallback', async () => {
  const { scope, requests } = fixture({ data: { __MESSAGE: [0, '成功'] } });
  scope.getPublishBoard = async () => ({ fid: 854, name: '鸣潮', stid: 44346835, collectionName: '[剧情]瑝览类书' });
  scope.getPostContext = async (params) => { requests.push(params); return { auth: 'new-auth', stid: 0 }; };
  await assert.rejects(scope.publishNewTopic('正文', '标题'), /不会改发到父版面/);
  assert.equal(requests.length, 1);
});

test('new-topic aggregation receives the new address and cannot turn a published topic into a failed submission', async () => {
  const { scope, requests } = fixture({ data: { __MESSAGE: [0, '成功', null, null, null, null, '/read.php?tid=999'] } });
  const calls = [];
  scope.updatePublishedPostList = async (content, href) => { calls.push({ content, href, requestCount: requests.length }); return { status: 'failed', message: '帖子已发布，但列表更新失败：没有权限' }; };
  const result = await scope.publishNewTopic('新帖正文', '标题');
  assert.equal(result.ok, true);assert.equal(result.switched, true);
  assert.deepEqual(calls,[{content:'新帖正文',href:'/read.php?tid=999',requestCount:2}]);
  assert.match(result.message,/列表更新失败/);assert.equal(requests.length,2);
});

test('invalid list directives reject a new publication before any NGA form or submission', async () => {
  const { preparePostList } = require('../src/post-list-domain');
  const { scope, requests } = fixture({ data: { __MESSAGE: [0, '成功'] } });
  scope.validatePostListBeforePublish = content => preparePostList(content, () => { throw Error('不应解析单条声明'); });
  for (const content of ['[comment //$#list = /read.php?tid=1]', '[comment //$#title_in_list = 具体介绍]']) {
    await assert.rejects(scope.publishNewTopic(content,'标题'), /同时声明/);
  }
  assert.equal(requests.length,0);
});

test('new topic switches the editable context to its main floor without changing the source post', async () => {
  const { scope, original, requests, opened } = fixture({ data: { __MESSAGE: [0, '成功', null, null, null, null, '/read.php?tid=999'] } });
  const result = await scope.publishNewTopic('草稿正文', '新主题');
  assert.equal(result.switched, true);
  assert.equal(result.context, scope.mainPostContext);
  assert.equal(result.context.tid, 999);
  assert.equal(result.context.pid, 0);
  assert.equal(result.context.requestedUrl, 'https://bbs.nga.cn/read.php?tid=999');
  assert.equal(opened.length, 1);
  assert.equal(requests.length, 2);
  assert.equal(original.tid, 123);
  assert.equal(original.content, '原正文');
});

test('a successful publication with a failed reload remains successful and is never submitted twice', async () => {
  const { scope, original, requests } = fixture({ data: { __MESSAGE: [0, '成功', null, null, null, null, '/read.php?tid=999'] } });
  scope.openEditablePostContext = async () => { throw new Error('网络中断'); };
  const result = await scope.publishNewTopic('正文', '标题');
  assert.equal(result.ok, true);
  assert.equal(result.switched, false);
  assert.match(result.message, /已发布.*网络中断.*请勿重复发布/);
  assert.equal(scope.mainPostContext, original);
  assert.equal(requests.length, 2);
});

test('missing or unsafe new-topic addresses cannot replace the current editable post', async () => {
  for (const address of [undefined, 'https://example.com/read.php?tid=999', 'javascript:alert(1)', '/read.php?tid=999&pid=123', '/read.php?tid=999&action=new', '/thread.php?fid=854']) {
    const { scope, original, opened } = fixture({ data: { __MESSAGE: [0, '成功', null, null, null, null, address] } });
    const result = await scope.publishNewTopic('正文', '标题');
    assert.equal(result.ok, true);
    assert.equal(result.switched, false);
    assert.equal(scope.mainPostContext, original);
    assert.equal(opened.length, 0);
  }
});

test('new topic uses its own form and board, leaving the source reply untouched', async () => {
  const { scope, requests, original } = fixture({ data: { __MESSAGE: [0, '成功'] } });
  const result = await scope.publishNewTopic('草稿正文', ' 新主题 ');
  assert.equal(result.ok, true);
  assert.equal(requests[0].action, 'new');
  assert.equal(requests[1].fid, 854);
  assert.equal(requests[1].post_subject, '新主题');
  assert.equal(requests[1].post_content, '草稿正文');
  assert.equal(requests[1].tid, undefined);
  assert.equal(requests[1].pid, undefined);
  assert.equal(requests[1].attachments, undefined);
  assert.equal(scope.mainPostContext, original);
  assert.equal(original.content, '原正文');
});

test('NGA completion notices and nullable success codes are accepted without resubmitting', async () => {
  for (const response of [
    { error: ':发贴完毕 ...' },
    { error: [':发贴完毕 ...'] },
    { error: { 0: ':发贴完毕 ...' } },
    { error: { message: ':发贴完毕 ...' } },
    { error: '发帖完毕 …' },
    { data: { __MESSAGE: [null, '发贴完毕 ...', null, null, null, null, '/read.php?tid=999'] } },
    { data: { __MESSAGE: [false, '发帖完毕'] } },
    { data: { __MESSAGE: ['0', '成功'] } },
    { data: { __MESSAGE: { 0: '', 1: '发贴完毕 ...', 6: '/read.php?tid=999' } } },
    { data: { __MESSAGE: { 0: ' ', 1: '发贴完毕 ...' } } },
    { data: { __MESSAGE: { 1: '发贴完毕 ...' } } },
  ]) {
    const { scope, requests } = fixture(response);
    assert.equal((await scope.publishNewTopic('正文', '标题')).ok, true);
    assert.equal(requests.length, 2);
  }
  assert.equal(postPublicationResult({ data: { __MESSAGE: [null, '完成', null, null, null, null, '/read.php?tid=999'] } }).redirectUrl, '/read.php?tid=999');
});

test('real failures and ambiguous responses are never mistaken for publication success', () => {
  for (const response of [
    {}, { error: '39:发帖完毕前请等待' },
    { error: '权限不足，不能发帖成功' },
    { error: ['39:请等待'] },
    { error: { 0: '权限不足' } },
    { error: ['发贴完毕 ...', '39:请等待'] },
    { error: '39:请等待', data: { __MESSAGE: [0, '成功'] } },
    { data: { __MESSAGE: [39, '发帖完毕'] } },
    { data: { __MESSAGE: [] } },
    { data: { __MESSAGE: { 0: 39, 1: '请等待' } } },
    { data: { __MESSAGE: { 0: 39, 1: '发贴完毕 ...' } } },
    { data: { __MESSAGE: { 6: '/read.php?tid=999' } } },
  ]) assert.equal(postPublicationResult(response).ok, false);
});

test('the network parser preserves structured completion errors for publication classification', async () => {
  for (const text of [
    '{"error":[":发贴完毕 ..."]}',
    '{"error":{"0":":发贴完毕 ..."}}',
    'var script_muti_get_var_store={error:[":发贴完毕 ..."]};',
  ]) {
    const response = parseNgaPayload(text);
    const { scope, requests } = fixture(response);
    assert.equal((await scope.publishNewTopic('正文', '标题')).ok, true);
    assert.equal(requests.length, 2);
    assert.equal(postPublicationResult(response).diagnostic.errorText, ':发贴完毕 ...');
  }
});

test('invalid new topic titles do not submit; failures never automatically create another topic', async () => {
  const { scope, requests } = fixture({ error: '39:请等待' });
  await assert.rejects(scope.publishNewTopic('正文', ' '), /不能为空/);
  assert.equal(requests.length, 0);
  await assert.rejects(scope.publishNewTopic('正文', 'x'.repeat(101)), /100/);
  assert.equal(requests.length, 0);
  await assert.rejects(scope.publishNewTopic('正文', '标题'), /39/);
  assert.equal(requests.length, 2);
});

test('modification and new topics share submission, response handling and success cooldown', async () => {
  for (const response of [{ data: { __MESSAGE: [0, '保存成功'] } }, { error: [':发贴完毕 ...'] }]) {
    const { scope, requests, cooldowns, formOptions } = fixture(response);
    const context = { fid: 854, tid: 123, pid: 456, subject: '', attachmentsValue: 'attach', attachmentsCheckValue: 'check' };
    const saved = await scope.saveContext(context, '修改正文');
    const created = await scope.publishNewTopic('新主题正文', '新主题标题');
    assert.equal(saved.result.ok, true);
    assert.equal(saved.context.content, '修改正文');
    assert.equal(context.content, undefined);
    assert.equal(created.ok, true);
    assert.equal(requests[0].action, 'modify');
    assert.equal(requests[0].post_subject, '');
    assert.equal(requests[0].attachments, 'attach');
    assert.equal(requests[2].action, 'new');
    assert.equal(requests[2].attachments, undefined);
    for (const params of [requests[0], requests[2]]) {
      assert.equal(params.step, 2);
      assert.equal(params.nojump, 1);
    }
    assert.equal(formOptions[0].keepEmptyKeys[0], 'post_subject');
    assert.equal(cooldowns.length, 2);
    assert.equal(cooldowns[0].ms, cooldowns[1].ms);
  }
});

test('modifications still retry an explicit cooldown rejection once; new topics do not', async () => {
  let attempts = 0;
  const { scope, requests } = fixture(() => ++attempts === 1 ? { error: '39:请等待' } : { data: { __MESSAGE: [0, '成功'] } });
  assert.equal((await scope.saveContext({ fid: 854, tid: 123, pid: 0, subject: '标题' }, '正文')).result.ok, true);
  assert.equal(requests.length, 2);
});
