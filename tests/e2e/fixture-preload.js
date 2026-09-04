'use strict';

const { contextBridge } = require('electron');

const bannerUrl = 'https://bbs.nga.cn/read.php?tid=47168557';
const quoteBannerUrl = 'https://bbs.nga.cn/read.php?tid=44705851';
const imageUrl = 'https://bbs.nga.cn/read.php?tid=47168557&pid=9001';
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
  setTopicPin: async () => ({ ok: true }),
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
  bannerUrl,
  quoteBannerUrl,
  imageUrl
});
