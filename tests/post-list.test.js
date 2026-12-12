'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { postReference, listSettings, validateListSettings, preparePostList, listTitle, appendListEntry, updatePostList } = require('../src/post-list-domain');
let buildModel;
test.before(async () => { buildModel = (await import('../src/banner-model.js')).buildBannerModel; });
const config = '[comment //$#list = bbs.nga.cn/read.php?pid=883861322]\n[comment //$#title_in_list = 具体介绍]\n';
const slot = value => '[style][b][comment //$具体介绍!文本]' + value + '[/b][/style]';

test('list configuration requires # and uses the last declaration', () => {
  assert.deepEqual(listSettings(config), { url: 'bbs.nga.cn/read.php?pid=883861322', titleSlot: '具体介绍' });
  assert.deepEqual(listSettings('[comment //$list = read.php?tid=1][comment //$title_in_list = 名称][comment //$#title = 旧名称]'), {});
  assert.equal(listSettings(config + '[comment //$#title_in_list = 新名称]').titleSlot, '新名称');
  assert.equal(buildModel(config + slot('内容')).slots.length, 1);
});

test('list title takes the last same-name source including duplicate conflicts and different directories', () => {
  assert.equal(listTitle(buildModel(slot('第一项') + '\n' + slot('[comment game_title_cn]最后一项[/comment game_title_cn]')), '具体介绍'), '最后一项');
  assert.equal(listTitle(buildModel('[comment //$++目录甲]' + slot('甲') + '[comment //$--目录甲]\n[comment //$++目录乙]' + slot('乙') + '[comment //$--目录乙]'), '具体介绍'), '乙');
  assert.throws(() => listTitle(buildModel(slot('')), '具体介绍'), /为空/);
  assert.throws(() => listTitle(buildModel(slot('标题')), '不存在'), /找不到/);
  assert.equal(listTitle(buildModel(slot('第一行\n第二行 [分类]')), '具体介绍'), '第一行 第二行 &#91;分类&#93;');
});

test('both # directives are required together and invalid declarations are source diagnostics', async () => {
  for (const content of [
    '[comment //$#list = /read.php?tid=1]', '[comment //$#title_in_list = 具体介绍]',
    '[comment //$#list = ][comment //$#title_in_list = 具体介绍]',
    '[comment //$#list = /read.php?tid=1][comment //$#title_in_list = ]'
  ]) {
    assert.throws(() => validateListSettings(content), /同时声明|不能为空/);
    assert.ok(buildModel(content).diagnostics.some(issue => issue.code === 'post-list-config'));
    await assert.rejects(preparePostList(content, buildModel), /同时声明|不能为空/);
  }
  assert.equal(await preparePostList(slot('标题'),buildModel),null);
});

test('post references normalize NGA hosts but reject non-post and unsafe addresses', () => {
  assert.equal(postReference('bbs.nga.cn/read.php?pid=883861322').pid, 883861322);
  assert.equal(postReference('http://nga.178.com/read.php?page=2&tid=123').href, 'https://bbs.nga.cn/read.php?tid=123');
  for (const url of ['', 'javascript:alert(1)', 'https://example.com/read.php?tid=1', 'https://user@bbs.nga.cn/read.php?tid=1', '/thread.php?fid=854', '/read.php?tid=-1', '/read.php?pid=abc']) assert.throws(() => postReference(url));
});

test('list entries append one line, keep existing text intact, and deduplicate equivalent addresses', () => {
  assert.deepEqual(appendListEntry('原有正文', '/read.php?tid=123', '标题'), { added: true, content: '原有正文\n\n[url=https://bbs.nga.cn/read.php?tid=123]标题[/url]' });
  for (const text of ['[url=http://nga.178.com/read.php?page=2&tid=123]旧标题[/url]', '[url]https://bbs.nga.cn/read.php?tid=123[/url]']) assert.equal(appendListEntry(text, '/read.php?tid=123', '新标题').added, false);
  assert.equal(appendListEntry('[url=/read.php?pid=456]回复[/url]', '/read.php?tid=123&pid=456', '回复').added, false);
  assert.equal(appendListEntry('[url=/read.php?tid=123]主楼[/url]', '/read.php?tid=123&pid=456', '回复').added, true);
  assert.ok(appendListEntry('正文\n', '/read.php?tid=123', '标题').content.startsWith('正文\n\n[url='));
});

test('new_in_list is optional, uses the last declaration and validates before publishing', async () => {
  assert.equal((await preparePostList(config + slot('标题'),buildModel)).position,'tail');
  for(const position of ['head','tail']) {
    const content=config+'[comment //$#new_in_list = '+position+']'+slot('标题');
    assert.equal((await preparePostList(content,buildModel)).position,position);
    assert.equal(buildModel(content).slots.length,1);
  }
  assert.equal(listSettings(config+'[comment //$#new_in_list = head][comment //$#new_in_list = tail]').position,'tail');
  for(const content of [config+'[comment //$#new_in_list = ]',config+'[comment //$#new_in_list = middle]','[comment //$#new_in_list = head]']) {
    assert.throws(()=>validateListSettings(content),/#new_in_list/);
    assert.ok(buildModel(content).diagnostics.some(issue=>issue.code==='post-list-config'));
    await assert.rejects(preparePostList(content,buildModel),/#new_in_list/);
  }
});

test('head and tail preserve existing content, line endings and deduplication without moving old entries',()=>{
  const entry='[url=https://bbs.nga.cn/read.php?tid=123]标题[/url]';
  assert.equal(appendListEntry('原正文','/read.php?tid=123','标题','head').content,entry+'\n\n原正文');
  for(const position of ['head','tail']) {
    assert.equal(appendListEntry('','/read.php?tid=123','标题',position).content,entry);
    const old='前言\n'+entry+'\n后文';
    assert.deepEqual(appendListEntry(old,'/read.php?tid=123','新标题',position),{added:false,content:old});
  }
  assert.equal(appendListEntry('第一行\r\n第二行','/read.php?tid=123','标题','head').content,entry+'\r\n\r\n第一行\r\n第二行');
  assert.equal(appendListEntry('第一行\r\n第二行','/read.php?tid=123','标题','tail').content,'第一行\r\n第二行\r\n\r\n'+entry);
});

test('insertion reuses existing boundary blank lines and adds none to empty or whitespace-only bodies',()=>{
  const entry='[url=https://bbs.nga.cn/read.php?tid=123]标题[/url]';
  for(const newline of ['\n','\r\n']) {
    for(const breaks of [0,1,2,3]) {
      const edge=newline.repeat(breaks);
      const separator=(breaks ? newline : '\n').repeat(Math.max(2,breaks));
      assert.equal(appendListEntry(edge+'正文','/read.php?tid=123','标题','head').content,entry+separator+'正文');
      assert.equal(appendListEntry('正文'+edge,'/read.php?tid=123','标题','tail').content,'正文'+separator+entry);
    }
  }
  for(const position of ['head','tail'])for(const content of ['', ' \t\n\r\n']) {
    assert.equal(appendListEntry(content,'/read.php?tid=123','标题',position).content,entry);
  }
});

function fixture(changes = {}) {
  const calls = [];
  const options = { content: config + slot('具体内容'), publishedUrl: '/read.php?tid=47678931', buildModel,
    loadContext: async href => { calls.push({ load: href }); return { tid: 999, pid: 883861322, subject: '', content: '已有列表', attachmentsValue: '保持附件' }; },
    saveContext: async (context, text) => { calls.push({ context, text }); }, ...changes };
  return { calls, options };
}

test('list updater loads the exact reply and saves only an appended entry, preserving its title and attachments', async () => {
  const { calls, options } = fixture();
  assert.equal((await updatePostList(options)).status, 'added');
  assert.equal(calls[0].load, 'https://bbs.nga.cn/read.php?pid=883861322');
  assert.equal(calls[1].context.subject, '');
  assert.equal(calls[1].context.attachmentsValue, '保持附件');
  assert.equal(calls[1].text, '已有列表\n\n[url=https://bbs.nga.cn/read.php?tid=47678931]具体内容[/url]');
});

test('list updater passes head through to the saved list body',async()=>{
  const {calls,options}=fixture({content:config+'[comment //$#new_in_list = head]\n'+slot('具体内容')});
  assert.equal((await updatePostList(options)).status,'added');
  assert.equal(calls[1].text,'[url=https://bbs.nga.cn/read.php?tid=47678931]具体内容[/url]\n\n已有列表');
});

test('existing links and disabled declarations never save the list again', async () => {
  const disabled = fixture({ content: slot('标题') });
  assert.equal((await updatePostList(disabled.options)).status, 'disabled');
  assert.equal(disabled.calls.length, 0);
  const existing = fixture({ loadContext: async () => ({ tid: 999, pid: 883861322, content: '[url=/read.php?tid=47678931]原标题[/url]' }) });
  assert.equal((await updatePostList(existing.options)).status, 'exists');
  assert.equal(existing.calls.length, 0);
});

test('list failures preserve publication success and never save a partial or unsafe entry', async () => {
  for (const changes of [
    { publishedUrl: undefined }, { content: config }, { content: config + slot('') },
    { content: '[comment //$#list = /read.php?tid=1]' },
    { content: config.replace('bbs.nga.cn', 'example.com') + slot('内容') },
    { loadContext: async () => { throw Error('没有修改权限'); } },
    { loadContext: async () => ({ tid: 47678931, pid: 0, content: '原帖' }) },
    { saveContext: async () => { throw Error('网络中断'); } }
  ]) {
    const { options } = fixture(changes);
    const result = await updatePostList(options);
    assert.equal(result.status, 'failed');
    assert.match(result.message, /帖子已发布，但列表更新失败/);
  }
});

test('explicit modification runs list aggregation only after publication succeeds', async () => {
  const main = fs.readFileSync('src/main.js', 'utf8');
  const code = main.slice(main.indexOf('async function savePost('), main.indexOf('async function updatePublishedPostList('));
  const calls = [];
  const scope = { mainPostContext: { tid: 47678931, pid: 0, subject: '标题' }, imagePostContext: null, BBS_ORIGIN: 'https://bbs.nga.cn',
    validatePostListBeforePublish: content => preparePostList(content, buildModel),
    updateMediaFloorSubject: () => {}, saveContext: async (context, content) => { calls.push('publish'); return { context: { ...context, content }, result: { ok: true, message: '成功' } }; },
    updatePublishedPostList: async (content, href) => { calls.push({ content, href }); return { status: 'failed', message: '帖子已发布，但列表更新失败：网络中断' }; } };
  vm.createContext(scope); vm.runInContext(code, scope);
  const result = await scope.savePost(config + slot('内容'), '标题');
  assert.equal(result.ok, true); assert.equal(calls[0], 'publish');
  assert.equal(calls[1].href, 'https://bbs.nga.cn/read.php?tid=47678931');
  assert.match(result.message, /列表更新失败/);
  await assert.rejects(scope.savePost('[comment //$#list = /read.php?tid=1]','标题'),/同时声明/);
  assert.equal(calls.length,2);
  scope.saveContext = async () => { throw Error('原帖发布失败'); };
  await assert.rejects(scope.savePost('正文', '标题'), /原帖发布失败/);
  assert.equal(calls.length, 2);
});
