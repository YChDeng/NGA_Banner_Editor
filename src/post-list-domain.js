'use strict';

const NGA_HOSTS = new Set(['bbs.nga.cn', 'nga.178.com', 'bbs.ngacn.cc']);

function postReference(input) {
  let href = String(input || '').trim();
  if (/^(?:bbs\.nga\.cn|nga\.178\.com|bbs\.ngacn\.cc)\//i.test(href)) href = 'https://' + href;
  const url = new URL(href, 'https://bbs.nga.cn/');
  if (!['http:', 'https:'].includes(url.protocol) || !NGA_HOSTS.has(url.hostname.toLowerCase()) || url.username || url.password || url.port || url.pathname !== '/read.php') throw new Error('列表汇总需要有效的 NGA 帖子地址');
  const tid = Number(url.searchParams.get('tid') || 0), pid = Number(url.searchParams.get('pid') || 0);
  if (![tid, pid].every(value => Number.isSafeInteger(value) && value >= 0) || (!tid && !pid)) throw new Error('列表汇总地址需要包含 tid 或 pid');
  const canonical = new URL('https://bbs.nga.cn/read.php');
  if (tid) canonical.searchParams.set('tid', tid);
  if (pid) canonical.searchParams.set('pid', pid);
  return { tid, pid, key: pid ? 'pid:' + pid : 'tid:' + tid, href: canonical.href };
}

function listSettings(content) {
  const settings = {};
  const keys = { list: 'url', title_in_list: 'titleSlot', new_in_list: 'position' };
  for (const match of String(content).matchAll(/\[comment\s*\/\/\s*\$\s*#(list|title_in_list|new_in_list)\s*=\s*([^\]]*)\]/gi)) {
    settings[keys[match[1].toLowerCase()]] = match[2].trim();
  }
  return settings;
}

function validateListSettings(content) {
  const settings = listSettings(content);
  const hasList = Object.hasOwn(settings, 'url'), hasTitle = Object.hasOwn(settings, 'titleSlot');
  if (hasList !== hasTitle) throw new Error('列表汇总必须同时声明 #list 和 #title_in_list');
  if (Object.hasOwn(settings, 'position')) {
    if (!['head', 'tail'].includes(settings.position)) throw new Error('#new_in_list 只能设置为 head 或 tail');
    if (!hasList || !hasTitle) throw new Error('#new_in_list 需要同时声明 #list 和 #title_in_list');
  }
  if (hasList) {
    if (!settings.url || !settings.titleSlot) throw new Error('#list 和 #title_in_list 的值不能为空');
    postReference(settings.url);
  }
  return settings;
}

async function preparePostList(content, buildModel) {
  const settings = validateListSettings(content);
  if (!settings.url) return null;
  return { ...settings, position: settings.position || 'tail', title: listTitle(await buildModel(content), settings.titleSlot) };
}

function listTitle(model, name) {
  const sources = model.slots.filter(slot => slot.type === 'text' && slot.name === name)
    .flatMap(slot => [slot.source, ...slot.conflicts.map(conflict => conflict.source)])
    .sort((a, b) => a.range.start - b.range.start);
  if (!sources.length) throw new Error('找不到列表标题文本插槽：' + name);
  const source = sources.at(-1);
  if (source.errors?.length) throw new Error('列表标题文本插槽无效：' + name);
  // Keep each list item on one line and prevent text from injecting BBCode tags.
  const title = String(source.value).replace(/\s+/g, ' ').trim();
  if (!title) throw new Error('列表标题文本插槽为空：' + name);
  return title.replace(/\[/g, '&#91;').replace(/\]/g, '&#93;');
}

function appendListEntry(content, href, title, position = 'tail') {
  if (!['head', 'tail'].includes(position)) throw new Error('#new_in_list 只能设置为 head 或 tail');
  const target = postReference(href);
  for (const match of String(content).matchAll(/\[url(?:=([^\]]+))?\]([^\[]*)/gi)) {
    try {
      const existing = postReference(match[1] || match[2]);
      if (existing.key === target.key) return { added: false, content };
    } catch {}
  }
  const newline = content.includes('\r\n') ? '\r\n' : '\n';
  const entry = '[url=' + target.href + ']' + title + '[/url]';
  if (!content.trim()) return { added: true, content: entry };
  // Reuse boundary line breaks so an existing blank line is not doubled.
  const boundary = position === 'head'
    ? content.match(/^(?:[ \t]*(?:\r\n|\r|\n))*/)[0]
    : content.match(/(?:(?:\r\n|\r|\n)[ \t]*)*$/)[0];
  const lineBreaks = (boundary.match(/\r\n|\r|\n/g) || []).length;
  const separator = newline.repeat(Math.max(0, 2 - lineBreaks));
  if (position === 'head') return { added: true, content: entry + separator + content };
  return { added: true, content: content + separator + entry };
}

async function updatePostList({ content, publishedUrl, buildModel, loadContext, saveContext }) {
  try {
    const plan = await preparePostList(content, buildModel);
    if (!plan) return { status: 'disabled', message: '' };
    const source = postReference(publishedUrl);
    const list = postReference(plan.url);
    const context = await loadContext(list.href);
    if (Number(context.tid) === source.tid && Number(context.pid || 0) === source.pid) throw new Error('列表帖不能是本次发布的帖子本身');
    const entry = appendListEntry(context.content, source.href, plan.title, plan.position);
    if (!entry.added) return { status: 'exists', message: '列表帖已包含该帖子，未重复添加' };
    await saveContext(context, entry.content);
    return { status: 'added', message: '已添加到列表帖' };
  } catch (error) {
    // Publishing the source has already succeeded. Never report it as failed or
    // retry the irreversible new-topic submission because a follow-up failed.
    return { status: 'failed', message: '帖子已发布，但列表更新失败：' + error.message };
  }
}

module.exports = { postReference, listSettings, validateListSettings, preparePostList, listTitle, appendListEntry, updatePostList };
