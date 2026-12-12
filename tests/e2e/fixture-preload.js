'use strict';

const { contextBridge } = require('electron');

const bannerUrl = 'https://bbs.nga.cn/read.php?tid=47168557';
const quoteBannerUrl = 'https://bbs.nga.cn/read.php?tid=44705851';
const imageUrl = 'https://bbs.nga.cn/read.php?tid=47168557&pid=9001';
const tallBannerUrl = 'https://bbs.nga.cn/read.php?tid=47401315';
const tallBannerContent = [
  '[randomblock][fixsize height 32.4 width 76.8 183][style width 76.8 height 32.4 background #202020][style width 52 height 52 left -52 top -52][/style][style font 3 #444 line-height 1 width 100%]鸣潮3.6版本剧情评分[/style][/style][/randomblock]',
  '[randomblock][fixsize height 32.4 width 76.8 183][style width 76.8 height 32.4 background #202020][style width 52 height 52 left -52 top -52][/style][style font 3 #444 line-height 1 width 100%]鸣潮备用随机块[/style][/style][/randomblock]'
].join('\n');
const bannerContent = [
  '[comment // $++测试版头]',
  '[comment // $背景图片][img]./fixture-background.webp[/img]',
  '[comment // $标题!文本][font size=18]测试版头[/font]',
  '[comment // $入口][url=https://bbs.nga.cn/]NGA[/url]',
  '[comment // $--测试版头]'
].join('\n');
const quoteBannerContent = [
  '[comment // $++引用版头]',
  '[comment // $标题!文本][font size=18][APP]手机版头[/font]',
  '[quote]第一段引用内容[/quote]',
  '[quote]第二段引用内容[/quote]',
  '[quote]第三段引用内容[/quote]',
  '[comment // $--引用版头]'
].join('\n');

let bannerContext = {
  tid: 47168557,
  pid: 0,
  lou: 0,
  subject: '测试版头',
  threadSubject: '测试版头',
  originalUrl: bannerUrl,
  requestedUrl: bannerUrl,
  content: bannerContent
};
let mediaContext = null;
let floors = [];
const listeners = {
  auth: [], login: [], content: [], cooldown: [], operation: [], floors: [], menu: []
};

function emit(kind, value) {
  for (const listener of listeners[kind]) listener(value);
}

function bannerContextForUrl(url) {
  if (String(url || '').includes('tid=47678931')) return { ...bannerContext, tid: 47678931, pid: 0, subject: '文本标记测试', content: '[randomblock][fixsize width 50 height 8][style width 50 height 8][style font 2.8][b][comment //$标题!文本][comment game_title_cn]鸣潮3.6版本剧情评分[/comment game_title_cn][/b][/style][/style][/randomblock]', originalUrl: url, requestedUrl: url };
  if (String(url || '').includes('tid=47401315')) return { ...bannerContext, tid: 47401315, pid: 0, fid: 854, stid: 44346835, subject: '评分帖子', content: tallBannerContent, originalUrl: url, requestedUrl: url };
  if (String(url || '').includes('pid=9001')) return { ...bannerContext, pid: 9001, lou: 1, originalUrl: url, requestedUrl: url, subject: '图片资源' };
  if (String(url || '').includes('tid=44705851')) {
    return {
      tid: 44705851,
      pid: 0,
      lou: 0,
      subject: '[APP]手机版头',
      threadSubject: '[APP]手机版头',
      originalUrl: quoteBannerUrl,
      requestedUrl: quoteBannerUrl,
      content: quoteBannerContent
    };
  }
  return { ...bannerContext };
}

function mediaState() {
  return {
    context: mediaContext,
    images: mediaContext ? [{ url: './fixture-image.webp', name: '示例图片' }] : [],
    attachments: []
  };
}

let lastNewPublication = null;
let lastTopicColor = null;
let categoryFailure = false;
const api = {
  readSample: async () => bannerContent,
  getPaths: async () => ({}),
  openExternal: async () => ({ opened: true }),
  exportPost: async () => ({ exported: false, canceled: true }),
  showContextMenu: () => {},
  openLogin: async () => false,
  authStatus: async () => ({ loggedIn: true }),
  onAuthState: (callback) => listeners.auth.push(callback),
  onLoginSuccess: (callback) => listeners.login.push(callback),
  inspectPost: async (url) => bannerContextForUrl(url),
  inspectImagePost: async () => ({
    ...bannerContext,
    pid: 9001,
    lou: 1,
    subject: '图片资源',
    originalUrl: imageUrl,
    requestedUrl: imageUrl,
    content: '[img]./fixture-image.webp[/img]'
  }),
  loadPost: async (url) => {
    bannerContext = bannerContextForUrl(url);
    return { context: { ...bannerContext } };
  },
  savePost: async (content, subject) => {
    bannerContext = { ...bannerContext, content: String(content), subject: String(subject), threadSubject: String(subject) };
    return { subject: bannerContext.subject, context: { ...bannerContext } };
  },
  getPublishBoard: async () => ({ fid: 854, name: '鸣潮', ...(bannerContext.stid ? { stid: bannerContext.stid, collectionName: '[剧情]瑝览类书' } : {}) }),
  publishNewTopic: async (content, subject) => {
    lastNewPublication = { content, subject };
    const url = 'https://bbs.nga.cn/read.php?tid=999999';
    bannerContext = { ...bannerContext, tid: 999999, pid: 0, lou: 0, originalUrl: url, requestedUrl: url, content, subject, threadSubject: subject };
    return { ok: true, switched: true, context: { ...bannerContext }, redirectUrl: url, message: '已发布新主题到 鸣潮（fid=854），已切换到新主题' };
  },
  setTopicPin: async () => ({ ok: true }),
  getTopicCategories: async () => {
    if (categoryFailure) throw new Error('分类读取失败');
    return { tid: bannerContext.tid, pid: bannerContext.pid, board: { fid: 854, name: '鸣潮' }, categories: [{ label: '[综合]', official: true }, { label: '[攻略]', official: false }] };
  },
  getTopicColor: async () => ({ tid: bannerContext.tid, fid: 854, settings: { color: 'blue', bold: true, italic: false, strike: false } }),
  setTopicColor: async (settings) => { lastTopicColor = settings; return { ok: true, confirmed: false, message: '已提交标题样式修改' }; },
  unloadPost: async () => ({ unloaded: true }),
  loadMediaPost: async () => {
    mediaContext = {
      ...bannerContext,
      pid: 9001,
      lou: 1,
      subject: '图片资源',
      originalUrl: imageUrl,
      requestedUrl: imageUrl,
      content: '[img]./fixture-image.webp[/img]'
    };
    floors = [
      { tid: 47168557, pid: 0, lou: 0, kind: 'topic', label: '主题层', subject: '测试版头', editability: 'unknown' },
      { tid: 47168557, pid: 9001, lou: 1, kind: 'reply', label: '1楼', subject: '图片资源', editability: 'editable' }
    ];
    const state = mediaState();
    emit('floors', { floors, loading: false, complete: true, failedPages: [] });
    return { context: mediaContext, state };
  },
  unloadMediaPost: async () => { mediaContext = null; floors = []; return { unloaded: true }; },
  mediaState: async () => mediaState(),
  listMediaFloors: async () => ({ floors, loading: false, complete: true, failedPages: [] }),
  selectMediaFloor: async (pid) => {
    const floor = floors.find((item) => Number(item.pid) === Number(pid));
    if (floor) mediaContext = { ...mediaContext, pid: floor.pid, lou: floor.lou, subject: floor.subject || '', content: '' };
    return { state: mediaState(), floors, switched: Boolean(floor) };
  },
  createMediaFloor: async () => ({ created: true, switched: false, partial: true, floors, message: '楼层已创建' }),
  saveMediaSubject: async (subject) => ({ state: mediaState(), context: { ...mediaContext, subject: String(subject) } }),
  onMediaFloors: (callback) => listeners.floors.push(callback),
  uploadMedia: async () => ({ state: mediaState() }),
  uploadMediaToBanner: async () => ({ context: bannerContext }),
  deleteMedia: async () => ({ state: mediaState() }),
  nameMedia: async () => ({ state: mediaState(), message: '名称已记录' }),
  onMediaContent: (callback) => listeners.content.push(callback),
  saveCooldownState: async () => ({ active: false, remainingMs: 0 }),
  onSaveCooldown: (callback) => listeners.cooldown.push(callback),
  onMediaOperationState: (callback) => listeners.operation.push(callback),
  readClipboardText: async () => '',
  writeClipboardText: () => {},
  onMenuAction: (callback) => listeners.menu.push(callback)
};

contextBridge.exposeInMainWorld('bbcodePreview', api);
contextBridge.exposeInMainWorld('__ngaE2E', {
  emitMenu: (action) => emit('menu', action),
  lastNewPublication: () => lastNewPublication,
  lastTopicColor: () => lastTopicColor,
  setCategoryFailure: (value) => { categoryFailure = value; },
  bannerUrl,
  quoteBannerUrl,
  tallBannerUrl,
  imageUrl
});
