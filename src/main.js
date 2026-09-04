const { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, protocol, session, shell } = require('electron');
const fs = require('fs/promises');
const path = require('path');
const { pathToFileURL } = require('url');
const vm = require('vm');
const { attachmentState, buildAttachmentCatalog, buildMediaView, mergeAttachmentImages, nameImage, parseAttachment, parseImageReference, removeImage, scanManagedImages } = require('./attachment-domain');
const { mergeFloors, pageInfo, replyCreationResult, rowsFromPayload, updateFloorSubject } = require('./media-floor-domain');
const { formBody } = require('./post-form-domain');
const { normalizeExternalUrl } = require('./external-link-domain');
const { topicPinParams } = require('./topic-pin-domain');
const { extractBoardBannerHref } = require('./board-banner-domain');

const rootDir = path.resolve(__dirname, '..');
const APP_NAME = 'NGA Banner Editor';
const APP_ID = 'com.ngabannereditor.app';
const BBS_ORIGIN = 'https://bbs.nga.cn';
const MAIN_DOCUMENT_URL = pathToFileURL(path.join(__dirname, 'index.html')).toString();
const NGA_PARTITION = 'persist:nga-bbcode-preview';
let mainWindow = null;
let loginWindow = null;
let mainPostContext = null;
let imagePostContext = null;
let imagePostDirty = false;
let imagePostLoadVersion = 0;
let mediaFloorListVersion = 0;
let mediaFloorCache = [];
let mediaFloorAbortController = null;
const mediaFloorEditability = new Map();
let mainWindowClosing = false;
let allowMainWindowClose = false;
let saveTraceSequence = 0;
let imageMutationQueue = Promise.resolve();
let postSaveCooldownUntil = 0;
const DEFAULT_POST_SAVE_COOLDOWN_MS = 3000;
const IMAGE_OPERATION_TIMEOUT_MS = 60000;
const IMAGE_UPLOAD_TIMEOUT_PER_FILE_MS = 30000;

app.setName(APP_NAME);
if (!app.isPackaged && process.env.NGA_E2E === '1' && process.env.NGA_E2E_USER_DATA) {
  app.setPath('userData', process.env.NGA_E2E_USER_DATA);
}
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

// Chromium's TLS stack cannot complete a handshake with NGA's image CDN — the server closes
// the connection (ERR_CONNECTION_CLOSED) for every https request, while Node's OpenSSL stack
// negotiates it fine. Attachments are therefore fetched in the main process and handed to the
// renderer over this scheme instead of being loaded directly by Chromium.
const ATTACHMENT_SCHEME = 'nga-img';
// NGA retired the img*.nga.178.com picture hosts. The webpage does not probe alternatives: it
// uses whatever __ATTACH_BASE_VIEW the server put on this page. We do the same with
// _ATTACH_BASE_VIEW from each API reply (see noteAttachmentBase).
const DEFAULT_ATTACHMENT_CDN_HOST = 'img.nga.cn';
let attachmentCdnHost = DEFAULT_ATTACHMENT_CDN_HOST;
// Viewing and uploading are different hosts. NGA currently serves pictures from img.nga.cn and
// accepts uploads at img8.nga.cn/attach.php. The edit form always names the upload endpoint
// (attach_url), so this default is only used before the first form arrives.
const DEFAULT_UPLOAD_URL = 'https://img8.nga.cn/attach.php';
let lastUploadUrl = DEFAULT_UPLOAD_URL;
const NGA_ATTACHMENT_HOST_RE = /^(?:img\d*\.ngacn\.cc|imgs?\d*\.nga\.cn|ngaimg\.178\.com|img\d*\.nga\.178\.com|img\.nga\.donews\.com|img\.nga\.bnbsky\.com|user-file\.nga\.178\.com)$/i;
const BROWSER_USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

protocol.registerSchemesAsPrivileged([
  { scheme: ATTACHMENT_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }
]);

function installAttachmentProtocol() {
  // The windows run on the NGA partition, so the handler must be registered on that session's
  // protocol rather than the default one, otherwise requests fail with ERR_UNKNOWN_URL_SCHEME.
  getNgaSession().protocol.handle(ATTACHMENT_SCHEME, async (request) => {
    let target;
    try {
      const requested = new URL(request.url);
      if (!NGA_ATTACHMENT_HOST_RE.test(requested.hostname)) return new Response('forbidden host', { status: 403 });
      target = 'https://' + attachmentCdnHost + requested.pathname + requested.search;
    } catch {
      return new Response('bad attachment url', { status: 400 });
    }
    try {
      const upstream = await fetch(target, { headers: { referer: BBS_ORIGIN + '/', 'user-agent': BROWSER_USER_AGENT, accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8' } });
      if (!upstream.ok) return new Response(null, { status: upstream.status });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          'content-type': upstream.headers.get('content-type') || 'application/octet-stream',
          'cache-control': 'public, max-age=3600'
        }
      });
    } catch (error) {
      console.error('[nga-attachment]', JSON.stringify({ target, error: String(error && error.message || error) }));
      return new Response(null, { status: 502 });
    }
  });
}

function createWindow() {
  const preloadPath = !app.isPackaged && process.env.NGA_E2E === '1'
    ? path.join(rootDir, 'tests', 'e2e', 'fixture-preload.js')
    : path.join(__dirname, 'preload.js');
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#17191c' : '#f5e8cb',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      session: getNgaSession()
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void openExternalUrl(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url === MAIN_DOCUMENT_URL) return;
    event.preventDefault();
    void openExternalUrl(url);
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.on('close', (event) => {
    if (!app.isPackaged && process.env.NGA_E2E === '1') return;
    if (allowMainWindowClose) return;
    event.preventDefault();
    closeMainWindowSafely().catch((error) => { console.error('[nga-main-close]', error); allowMainWindowClose = true; if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close(); });
  });
}

async function openExternalUrl(input) {
  const url = normalizeExternalUrl(input, BBS_ORIGIN + '/');
  if (!url) return { opened: false };
  await shell.openExternal(url);
  return { opened: true };
}

function runNativeEditCommand(command) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const contents = mainWindow.webContents;
  if (contents.isDestroyed() || typeof contents[command] !== 'function') return;
  contents.focus();
  contents[command]();
}

function showContextMenu(event, payload = {}) {
  if (!mainWindow || mainWindow.isDestroyed() || event.sender !== mainWindow.webContents) return;
  const kind = payload.kind === 'editor' ? 'editor' : payload.kind === 'native' ? 'native' : '';
  if (!kind) return;
  const flags = payload.flags && typeof payload.flags === 'object' ? payload.flags : {};
  const editorAction = (action) => () => sendMenuAction('editor-' + action);
  const nativeAction = (action) => () => runNativeEditCommand(action === 'select-all' ? 'selectAll' : action);
  const action = kind === 'editor' ? editorAction : nativeAction;
  const template = [
    { label: '撤销', enabled: flags.canUndo !== false, click: action('undo') },
    { label: '重做', enabled: flags.canRedo !== false, click: action('redo') },
    { type: 'separator' },
    { label: '剪切', enabled: flags.canCut !== false, click: action('cut') },
    { label: '复制', enabled: flags.canCopy !== false, click: action('copy') },
    { label: '粘贴', enabled: flags.canPaste !== false, click: action('paste') },
    { type: 'separator' },
    { label: '全选', enabled: flags.canSelectAll !== false, click: action('select-all') }
  ];
  const popup = { window: mainWindow };
  if (Number.isFinite(payload.x)) popup.x = Math.max(0, Math.trunc(payload.x));
  if (Number.isFinite(payload.y)) popup.y = Math.max(0, Math.trunc(payload.y));
  Menu.buildFromTemplate(template).popup(popup);
}

function sendMenuAction(action) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('app:menu-action', action);
}

function topLevelMenuLabel(label) {
  return process.platform === 'win32' ? '\u2002' + label + '\u2002' : label;
}

function installApplicationMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{
      label: APP_NAME,
      submenu: [
        { role: 'about', label: '关于 ' + APP_NAME },
        { type: 'separator' },
        { role: 'services', label: '服务' },
        { type: 'separator' },
        { role: 'hide', label: '隐藏 ' + APP_NAME },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        { role: 'quit', label: '退出 ' + APP_NAME }
      ]
    }] : []),
    {
      label: topLevelMenuLabel('文件'),
      submenu: [
        { label: '打开帖子…', accelerator: 'CmdOrCtrl+,', click: () => sendMenuAction('setup-posts') },
        { label: '版头帖', submenu: [
          { label: '导出帖子代码…', click: () => sendMenuAction('export-post') },
          { label: '重新读取', accelerator: 'CmdOrCtrl+Shift+R', click: () => sendMenuAction('reimport') },
          { label: '发布修改', accelerator: 'CmdOrCtrl+S', click: () => sendMenuAction('publish') },
          { label: '设置置顶…', click: () => sendMenuAction('set-topic-pin') }
        ] },
        { label: '图片资源帖', submenu: [
          { label: '重新读取', click: () => sendMenuAction('reload-media') },
          { label: '添加回复楼层', accelerator: 'CmdOrCtrl+Shift+N', click: () => sendMenuAction('create-media-floor') }
        ] },
        { type: 'separator' },
        isMac ? { role: 'close', label: '关闭窗口' } : { role: 'quit', label: '退出' }
      ]
    },
    {
      label: topLevelMenuLabel('编辑'),
      submenu: [
        { label: '撤销', accelerator: 'CmdOrCtrl+Z', click: () => sendMenuAction('editor-undo') },
        { label: '重做', accelerator: isMac ? 'CmdOrCtrl+Shift+Z' : 'Ctrl+Y', click: () => sendMenuAction('editor-redo') },
        { type: 'separator' },
        { role: 'cut', label: '剪切' }, { role: 'copy', label: '复制' }, { role: 'paste', label: '粘贴' },
        ...(isMac ? [{ role: 'pasteAndMatchStyle', label: '粘贴并匹配样式' }] : []),
        { role: 'delete', label: '删除' }, { role: 'selectAll', label: '全选' }
      ]
    },
    {
      label: topLevelMenuLabel('视图'),
      submenu: [
        { label: '快速模式', accelerator: 'CmdOrCtrl+1', click: () => sendMenuAction('mode-simple') },
        { label: '高级模式', accelerator: 'CmdOrCtrl+2', click: () => sendMenuAction('mode-advanced') },
        { label: '代码模式', accelerator: 'CmdOrCtrl+3', click: () => sendMenuAction('mode-code') },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' }, { role: 'zoomIn', label: '放大' }, { role: 'zoomOut', label: '缩小' },
        { type: 'separator' }, { role: 'togglefullscreen', label: '切换全屏' }
      ]
    },
    {
      label: topLevelMenuLabel('窗口'),
      submenu: [
        { role: 'minimize', label: '最小化' },
        ...(isMac ? [{ role: 'zoom', label: '缩放' }, { type: 'separator' }, { role: 'front', label: '前置全部窗口' }] : [{ role: 'close', label: '关闭' }])
      ]
    },
    {
      label: topLevelMenuLabel('帮助'),
      submenu: [{
        label: '快捷键',
        click: () => dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: '快捷键',
          message: 'NGA Banner Editor 快捷键',
          detail: '发布修改  Cmd/Ctrl+S\n打开帖子  Cmd/Ctrl+,\n重新读取  Cmd/Ctrl+Shift+R\n快速/高级/代码模式  Cmd/Ctrl+1 / 2 / 3'
        })
      }]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function getNgaSession() {
  return session.fromPartition(NGA_PARTITION);
}

// Chromium logs a bare "handshake failed" line with no URL, which makes image failures
// impossible to attribute. Aggregate every failed or non-OK request and report it by host.
function installNetworkDiagnostics() {
  const problems = new Map();
  const record = (details, outcome) => {
    let host = details.url;
    try { host = new URL(details.url).host; } catch {}
    const key = host + '  ' + outcome + '  ' + details.resourceType;
    const entry = problems.get(key) || { count: 0, sample: details.url };
    entry.count += 1;
    problems.set(key, entry);
    if (entry.count === 1) console.error('[nga-net]', JSON.stringify({ outcome, type: details.resourceType, url: details.url }));
  };
  const requests = getNgaSession().webRequest;
  requests.onErrorOccurred({ urls: ['<all_urls>'] }, (details) => record(details, details.error));
  requests.onCompleted({ urls: ['<all_urls>'] }, (details) => { if (details.statusCode >= 400) record(details, 'HTTP ' + details.statusCode); });
  setInterval(() => {
    if (!problems.size) return;
    const rows = [...problems].sort((a, b) => b[1].count - a[1].count).map(([key, v]) => `  ${String(v.count).padStart(4)}  ${key}\n        e.g. ${v.sample}`);
    console.error('[nga-net-summary] failing requests by host/outcome/type:\n' + rows.join('\n'));
    problems.clear();
  }, 5000).unref?.();
}

// Merely opening bbs.nga.cn hands an anonymous visitor a full cookie set, including
// ngaPassportUid with a "guest…" value, so the presence of NGA-looking cookies proves nothing.
// Only a uid that is not a guest ticket means an account is plausibly signed in. This is the
// cheap check used before each call; verifySignedIn asks the server when it actually matters.
async function hasNgaCookie() {
  const cookies = await getNgaSession().cookies.get({ domain: 'bbs.nga.cn' });
  // The guest ticket and a real one can sit side by side on different domains, so this asks
  // whether any account uid is present rather than trusting whichever copy comes back first.
  return cookies.some((cookie) => cookie.name === 'ngaPassportUid' && cookie.value && !/^guest/i.test(cookie.value));
}

// Read-only endpoint that answers plainly: a guest gets {"error":["你必须先登录论坛"]}, an account
// gets its notifications. Cookies alone cannot distinguish a live session from a stale one, which
// is how the app ended up insisting it was signed in while every request was refused.
const SIGNED_IN_PROBE_URL = BBS_ORIGIN + '/nuke.php?__lib=noti&__act=get_all&__output=8';

async function verifySignedIn() {
  let text;
  try {
    text = await requestText(getNgaSession(), SIGNED_IN_PROBE_URL, { allowHttpError: true });
  } catch {
    // The network, not the account, is at fault; fall back rather than locking the user out.
    return hasNgaCookie();
  }
  if (/(必须先登录|你没有登录|未登录|请先登录)/.test(text)) return false;
  if (/"error"/.test(text)) return hasNgaCookie();
  return true;
}

// Cookies can still look fine after the server has dropped the session, and the app would then
// keep insisting it is signed in while every request comes back rejected. The server's answer is
// the authority, so a rejection like "2048:你没有登录" puts the login gate back up.
function noteServerAuthVerdict(payload) {
  const reported = payload && (payload.error ?? (payload.data && payload.data.__MESSAGE));
  if (!reported) return;
  if (!/没有登录|未登录|请先登录|请登录/.test(formatNgaValue(reported))) return;
  broadcastAuthState(false);
}

function broadcastAuthState(loggedIn) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('auth:state', { loggedIn: Boolean(loggedIn) });
}

// The overlay is injected into the NGA page, which has no preload and so no IPC channel. Asking
// the page to navigate to this address is the one signal the main process can reliably intercept.
const LOGOUT_SENTINEL_URL = BBS_ORIGIN + '/__nga_editor_logout__';

function loginSuccessOverlayScript() {
  const button = 'min-width:122px;padding:9px 16px;border-radius:6px;font:14px system-ui;cursor:pointer';
  return `(()=>{if(document.getElementById('nga-login-success'))return;
const overlay=document.createElement('div');overlay.id='nga-login-success';
overlay.style.cssText='position:fixed;z-index:2147483647;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.62);color:#fff;font:16px system-ui';
const card=document.createElement('div');
card.style.cssText='padding:28px 34px;border-radius:6px;background:#1f2937;text-align:center;box-shadow:0 20px 50px #000';
card.innerHTML='<strong style="font-size:20px">已登录 NGA</strong><p style="margin:12px 0 20px;color:#d1d5db">可以关闭这个窗口，回到编辑器继续使用。</p>';
const row=document.createElement('div');row.style.cssText='display:flex;gap:10px;justify-content:center';
const close=document.createElement('button');close.textContent='关闭窗口';
close.style.cssText='${button};border:1px solid #4b5563;background:#374151;color:#fff';
close.onclick=()=>window.close();
const signOut=document.createElement('button');signOut.textContent='退出登录';
signOut.style.cssText='${button};border:1px solid #b91c1c;background:#dc2626;color:#fff';
signOut.onclick=()=>{signOut.disabled=true;signOut.textContent='正在退出…';location.href='${LOGOUT_SENTINEL_URL}';};
row.appendChild(close);row.appendChild(signOut);card.appendChild(row);overlay.appendChild(card);document.body.appendChild(overlay)})()`;
}

async function logoutNga() {
  await getNgaSession().clearStorageData({ storages: ['cookies'] });
  // The cached contexts carry auth tokens tied to the session that just ended, so keeping them
  // would only produce confusing failures after signing back in.
  mainPostContext = null;
  imagePostContext = null;
  imagePostDirty = false;
  imagePostLoadVersion += 1;
  clearMediaFloors();
  broadcastAuthState(false);
  if (loginWindow && !loginWindow.isDestroyed()) loginWindow.close();
}

function requireNgaAuth() {
  return hasNgaCookie().then((loggedIn) => { if (!loggedIn) throw new Error('请先登录 NGA'); return true; });
}

async function openLoginWindow() {
  if (loginWindow) {
    loginWindow.focus();
    return false;
  }

  return new Promise((resolve) => {
    loginWindow = new BrowserWindow({
      width: 1100,
      height: 800,
      title: '登录 NGA',
      webPreferences: {
        session: getNgaSession(),
        contextIsolation: true,
        nodeIntegration: false
      }
    });
    let notified = false;
    // The banner used to go up the instant a cookie appeared, which landed on top of NGA's own
    // "refresh now?" prompt and left two dialogs fighting over the same page. It is now only
    // raised once the server confirms the session, and re-raised after each load because NGA
    // reloads the page after signing in; the injected script is idempotent.
    const showSignedInBanner = async () => {
      if (!loginWindow || loginWindow.isDestroyed()) return;
      if (!await verifySignedIn()) return;
      if (!loginWindow || loginWindow.isDestroyed()) return;
      if (!notified) {
        notified = true;
        broadcastAuthState(true);
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('auth:login-success');
      }
      loginWindow.webContents.executeJavaScript(loginSuccessOverlayScript()).catch(() => {});
    };
    const onCookieChanged = async () => {
      if (!await hasNgaCookie()) return;
      showSignedInBanner();
    };
    getNgaSession().cookies.on('changed', onCookieChanged);
    loginWindow.webContents.on('did-finish-load', showSignedInBanner);
    loginWindow.webContents.on('will-navigate', (event, url) => {
      if (!String(url).startsWith(LOGOUT_SENTINEL_URL)) return;
      event.preventDefault();
      logoutNga().catch((error) => console.error('[nga-logout]', error));
    });
    loginWindow.loadURL(BBS_ORIGIN + '/');
    loginWindow.on('closed', async () => {
      getNgaSession().cookies.removeListener('changed', onCookieChanged);
      loginWindow = null;
      // Whatever happened in that window, ask the server rather than reading tea leaves from
      // cookies, so the app never comes back believing the wrong thing.
      const loggedIn = await verifySignedIn();
      broadcastAuthState(loggedIn);
      resolve(loggedIn);
    });
  });
}


function toNumber(value) {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeUrl(input) {
  const trimmed = String(input || '').trim();
  if (!trimmed) throw new Error('请输入帖子地址');
  if (/^https?:\/\//i.test(trimmed)) return new URL(trimmed);
  if (trimmed.startsWith('//')) return new URL('https:' + trimmed);
  if (trimmed.startsWith('/')) return new URL(trimmed, BBS_ORIGIN);
  return new URL(BBS_ORIGIN + '/' + trimmed);
}

function parsePostUrl(input) {
  const url = normalizeUrl(input);
  const pathname = url.pathname.toLowerCase();
  const tid = toNumber(url.searchParams.get('tid'));
  const pid = toNumber(url.searchParams.get('pid')) || 0;
  const fid = toNumber(url.searchParams.get('fid'));
  const stid = toNumber(url.searchParams.get('stid'));
  const actionParam = url.searchParams.get('action');
  if (pathname.endsWith('/thread.php') && fid && !tid && !pid) {
    if (url.hostname.toLowerCase() !== new URL(BBS_ORIGIN).hostname) throw new Error('版面地址必须来自 bbs.nga.cn');
    return { originalUrl: url.toString(), kind: 'board-banner', fid };
  }
  let action = 'modify';
  if (['modify', 'reply', 'new', 'quote'].includes(actionParam)) action = actionParam;
  else if (pathname.endsWith('thread.php')) action = 'new';
  else if (pathname.endsWith('read.php')) action = 'modify';
  if (action !== 'modify') throw new Error('当前只支持修改已有帖子链接');
  if (!tid && !pid) throw new Error('目标帖子地址需要包含 tid 或 pid');
  return { originalUrl: url.toString(), requestedUrl: url.toString(), kind: 'post', action, fid, tid, pid, stid };
}

async function resolveEditablePostTarget(parsed) {
  if (!parsed || parsed.kind !== 'board-banner') return parsed;
  const html = await requestText(getNgaSession(), parsed.originalUrl);
  const href = extractBoardBannerHref(html);
  if (!href) throw new Error('该版面当前没有可编辑的版头帖');
  const resolved = parsePostUrl(new URL(href, BBS_ORIGIN + '/').toString());
  if (resolved.kind !== 'post') throw new Error('该版面当前没有可编辑的版头帖');
  return { ...resolved, requestedUrl: parsed.originalUrl, boardFid: parsed.fid };
}

function formatNgaValue(value) {
  if (value === undefined || value === null) return '未知错误';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(formatNgaValue).filter(Boolean).join(' ');
  if (typeof value === 'object') {
    const preferred = value.message ?? value.msg ?? value.error ?? value[0] ?? value[1];
    if (preferred !== undefined) return formatNgaValue(preferred);
    try { return JSON.stringify(value); } catch { return Object.prototype.toString.call(value); }
  }
  return String(value);
}

function extractBalancedObject(text, marker) {
  const markerIndex = text.indexOf(marker);
  if (markerIndex < 0) return null;
  const start = text.indexOf('{', markerIndex + marker.length);
  if (start < 0) return null;
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  return null;
}

function extractAssignmentStatement(text, variableName) {
  const marker = 'var ' + variableName + '=';
  const altMarker = variableName + '=';
  const markerIndex = text.indexOf(marker);
  const startMarker = markerIndex >= 0 ? marker : altMarker;
  const startIndex = markerIndex >= 0 ? markerIndex : text.indexOf(altMarker);
  if (startIndex < 0) return null;
  const objectExpression = extractBalancedObject(text, startMarker);
  if (!objectExpression) return null;
  return 'var ' + variableName + '=' + objectExpression + ';';
}

function evaluateScriptAssignment(script, variableName) {
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox, { timeout: 1000 });
  return sandbox[variableName];
}

// Only characters inside string literals may be escaped; the newlines and tabs that separate JSON
// tokens have to stay as they are or the result stops being parsable.
function escapeControlCharsInJsonStrings(text) {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (!inString) {
      if (char === '"') inString = true;
      out += char;
      continue;
    }
    if (escaped) { out += char; escaped = false; continue; }
    if (char === '\\') { out += char; escaped = true; continue; }
    if (char === '"') { out += char; inString = false; continue; }
    const code = text.charCodeAt(index);
    out += code < 0x20 ? '\\u' + code.toString(16).padStart(4, '0') : char;
  }
  return out;
}

function parseNgaPayload(text) {
  const trimmed = String(text || '').trim().replace(/^﻿/, '');
  if (!trimmed) throw new Error('NGA 返回空响应');
  try { return JSON.parse(trimmed); } catch {}
  // read.php answers with bare JSON that carries raw tabs inside string values. Browsers eval it
  // happily but JSON.parse rejects any control character below 0x20, so escape them and retry
  // before falling back to the script-assignment forms.
  try { return JSON.parse(escapeControlCharsInJsonStrings(trimmed)); } catch {}
  const storeStatement = extractAssignmentStatement(trimmed, 'script_muti_get_var_store');
  if (storeStatement) return evaluateScriptAssignment(storeStatement, 'script_muti_get_var_store');
  const pageStatement = extractAssignmentStatement(trimmed, '__U');
  if (pageStatement) return { data: evaluateScriptAssignment(pageStatement, '__U') };
  const responsePreview = trimmed.slice(0, 180);
  console.error('[nga-response-parse]', JSON.stringify({ responsePreview }));
  if (/^</.test(trimmed)) throw new Error('NGA 返回了无法识别的页面，请稍后重试');
  throw new Error('NGA 返回了无法识别的数据，请稍后重试');
}

function responseCharset(response) {
  const contentType = response.headers.get('content-type') || '';
  const match = contentType.match(/charset=([^;]+)/i);
  return match && match[1] ? match[1].trim().replace(/^['"]|['"]$/g, '') : 'utf-8';
}

function decodeResponse(buffer, charset) {
  try { return new TextDecoder(charset).decode(buffer); } catch { return new TextDecoder('utf-8').decode(buffer); }
}

async function requestText(ngaSession, url, init = {}) {
  const response = await ngaSession.fetch(url, {
    method: init.method || 'GET',
    body: init.body,
    headers: init.headers,
    signal: init.signal
  });
  const buffer = await response.arrayBuffer();
  const text = decodeResponse(buffer, responseCharset(response));
  if (!response.ok && !init.allowHttpError) {
    console.error('[nga-http]', JSON.stringify({ url, status: response.status, responsePreview: text.slice(0, 160) }));
    throw new Error('NGA 请求失败，请稍后重试（HTTP ' + response.status + '）');
  }
  return text;
}

async function requestJson(ngaSession, url, form, signal, formOptions) {
  const requestForm = url.includes('/post.php') ? { __inchst: 'UTF-8', ...form } : form;
  const text = await requestText(ngaSession, url, {
    method: 'POST',
    body: formBody(requestForm, formOptions),
    signal,
    allowHttpError: true,
    headers: {
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      origin: BBS_ORIGIN,
      referer: BBS_ORIGIN + '/'
    }
  });
  const payload = parseNgaPayload(text);
  noteServerAuthVerdict(payload);
  noteAttachmentBase(payload);
  return payload;
}

// The webpage reads __ATTACH_BASE_VIEW once per page load and prefixes every attachment with it.
// API replies carry the same value as _ATTACH_BASE_VIEW; following it is the equivalent of a
// refresh, which is how NGA itself picks up a host move.
function hostFromAttachBaseView(value) {
  if (typeof value !== 'string' || !value) return '';
  return value.replace(/^https?:\/\//i, '').split('/')[0].trim();
}

function noteAttachmentBase(payload) {
  const advertised = payload && payload.data && payload.data.__GLOBAL && payload.data.__GLOBAL._ATTACH_BASE_VIEW;
  const host = hostFromAttachBaseView(advertised);
  // An unrecognised host would be a redirect off NGA, so keep the known-good one instead.
  if (!host || host === attachmentCdnHost || !NGA_ATTACHMENT_HOST_RE.test(host)) return;
  console.info('[nga-attachment]', JSON.stringify({ cdnHost: host, previous: attachmentCdnHost }));
  attachmentCdnHost = host;
}

function noteUploadUrl(data) {
  const raw = String((data && (data.attach_url || data.attach_url_sec)) || '').trim();
  if (!raw) return;
  try {
    const parsed = new URL(raw);
    if (!NGA_ATTACHMENT_HOST_RE.test(parsed.hostname)) return;
    lastUploadUrl = parsed.href;
  } catch {}
}

function decodeNgaEditText(value) {
  return String(value == null ? '' : value)
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#92;/g, '\\')
    .replace(/&#36;/g, '$')
    .replace(/&amp;/g, '&');
}
function asAttachmentArray(attachs) {
  if (!attachs || typeof attachs !== 'object') return [];
  if (Array.isArray(attachs)) return attachs;
  return Object.values(attachs);
}

// A link to a single reply (read.php?pid=...) carries no tid, and post.php cannot open an edit
// form from the pid alone — it answers "版面ID0不存在" because it never works out which board the
// post is in. read.php maps the reply back to its thread, which is all post.php is missing.
async function resolveThreadIdForPid(pid) {
  const text = await requestText(getNgaSession(), BBS_ORIGIN + '/read.php?pid=' + encodeURIComponent(pid) + '&__output=8', { allowHttpError: true });
  const payload = parseNgaPayload(text);
  if (payload && payload.error) throw new Error(formatNgaValue(payload.error));
  const data = (payload && payload.data) || {};
  const rows = data.__R;
  const row = rows && (Array.isArray(rows) ? rows[0] : Object.values(rows)[0]);
  const tid = Number((row && row.tid) || (data.__T && data.__T.tid) || 0);
  if (!tid) throw new Error('找不到这个回复所属的主题，请确认地址正确且当前账号有查看权限');
  return tid;
}

async function getPostContext(parsed, options = {}) {
  if (parsed.pid && !parsed.tid) parsed = { ...parsed, tid: await resolveThreadIdForPid(parsed.pid) };
  const response = await requestJson(getNgaSession(), BBS_ORIGIN + '/post.php', {
    __output: 1,
    action: parsed.action,
    fid: parsed.fid,
    tid: parsed.tid,
    pid: parsed.pid,
    stid: parsed.stid
  });
  if (response.error) throw new Error(formatNgaValue(response.error));
  if (!response.data) throw new Error('NGA 未返回帖子内容，请稍后重试');
  const data = response.data;
  if (data.__MESSAGE) {
    const code = Number(data.__MESSAGE[0]) || 0;
    const reason = String(data.__MESSAGE[1] ?? data.__MESSAGE[0] ?? '无法打开这个帖子的编辑页，请确认地址和权限');
    throw new Error((code ? code + ':' : '') + reason);
  }
  noteUploadUrl(data);
  const originalContent = decodeNgaEditText(data.content);
  const context = {
    originalUrl: parsed.originalUrl,
    requestedUrl: parsed.requestedUrl || parsed.originalUrl,
    action: data.action || parsed.action,
    fid: Number(data.fid || (data.__T && data.__T.fid) || (data.__F && data.__F.fid) || parsed.fid || 0),
    tid: Number(data.tid || parsed.tid || 0),
    pid: Number(data.pid || parsed.pid || 0),
    subject: decodeNgaEditText(data.subject).trim(),
    threadSubject: decodeNgaEditText(String((data.__T && data.__T.subject) || data.subject || '')).trim(),
    lou: Number(data.lou != null ? data.lou : -1),
    content: originalContent,
    auth: String(data.auth || ''),
    attachs: asAttachmentArray(data.attachs),
    attachmentsValue: String(data.attachments || data.attach || ''),
    attachmentsCheckValue: String(data.attachments_check || data.attachmentsCheck || ''),
    uploadUrl: String(data.attach_url || data.attach_url_sec || lastUploadUrl),
    raw: data,
    manageImages: Boolean(options.manageImages)
  };
  const catalog = buildAttachmentCatalog(context.attachs);
  let contentChanged = false;
  if (options.manageImages) {
    const merged = mergeAttachmentImages(context.content, catalog);
    context.content = merged.content;
    contentChanged = context.content !== originalContent;
  }
  context.attachments = attachmentState(context.attachs, context.attachmentsValue, context.attachmentsCheckValue);
  context.sourceContent = originalContent;
  context.contentChanged = contentChanged;
  return context;
}

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function responseError(response) {
  const message = response && response.data && response.data.__MESSAGE;
  if (response && response.error) return formatNgaValue(response.error);
  if (message && message[0]) return String(message[0]) + ':' + String(message[1] || '\u4fdd\u5b58\u6210\u529f');
  return '';
}

function retryDelay(errorText) {
  if (!/^39:/.test(errorText)) return 0;
  const match = String(errorText).match(/(\d+)\s*\u79d2/);
  const seconds = match ? Number.parseInt(match[1], 10) : 1;
  return (Number.isFinite(seconds) && seconds >= 0 ? seconds + 1 : 2) * 1000;
}

function saveLog(trace, event, details = {}) {
  console.info('[nga-save]', JSON.stringify({ trace, event, ...details }));
}

function cooldownState(reason = '') {
  return { until: postSaveCooldownUntil, remainingMs: Math.max(0, postSaveCooldownUntil - Date.now()), reason };
}

function broadcastSaveCooldown(reason) {
  const state = cooldownState(reason);
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('post-save:cooldown', state);
  return state;
}

function startSaveCooldown(durationMs, reason) {
  const safeDuration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : DEFAULT_POST_SAVE_COOLDOWN_MS;
  postSaveCooldownUntil = Math.max(postSaveCooldownUntil, Date.now() + safeDuration);
  return broadcastSaveCooldown(reason);
}

async function waitForSaveCooldown(trace) {
  const remainingMs = Math.max(0, postSaveCooldownUntil - Date.now());
  if (!remainingMs) return;
  saveLog(trace, 'cooldown-wait', { waitMs: remainingMs });
  broadcastSaveCooldown('waiting');
  await sleep(remainingMs);
  broadcastSaveCooldown('ready');
}

async function openEditablePostContext(parsed, options = {}, gate = {}) {
  parsed = await resolveEditablePostTarget(parsed);
  const trace = ++saveTraceSequence;
  let rateLimitRetries = 0;
  while (true) {
    const remainingMs = Math.max(0, postSaveCooldownUntil - Date.now());
    if (remainingMs) {
      if (gate.notify) {
        broadcastImageOperation({
          busy: true,
          phase: gate.phase || 'cooldown',
          message: gate.message || '正在等待 NGA 操作限制解除，随后继续读取…'
        });
      }
      await waitForSaveCooldown(trace);
    }
    try {
      return await getPostContext(parsed, options);
    } catch (error) {
      const waitMs = retryDelay(String(error && error.message || ''));
      if (!waitMs || rateLimitRetries >= 1) throw error;
      rateLimitRetries += 1;
      startSaveCooldown(waitMs, 'edit-context-rate-limit');
      saveLog(trace, 'edit-context-rate-limit', { waitMs, retry: rateLimitRetries, tid: parsed.tid, pid: parsed.pid });
      if (gate.notify) {
        broadcastImageOperation({
          busy: true,
          phase: gate.phase || 'cooldown',
          message: 'NGA 暂时限制操作频率，正在等待后重试…'
        });
      }
    }
  }
}

async function refreshPostContext(context, trace, reason) {
  const oldFid = Number(context.fid) || 0;
  saveLog(trace, 'context-refresh-start', { reason, tid: context.tid, pid: context.pid, oldFid });
  // The descriptor is synthesised from ids, so the address the user actually typed has to be
  // carried over explicitly. Without it every refresh silently drops originalUrl and the status
  // bar ends up naming a post it thinks was never imported.
  const refreshed = await openEditablePostContext(
    { action: 'modify', fid: oldFid || undefined, tid: context.tid, pid: context.pid, originalUrl: context.originalUrl, requestedUrl: context.requestedUrl || context.originalUrl },
    { manageImages: Boolean(context.manageImages) }
  );
  saveLog(trace, 'context-refresh-complete', { reason, tid: refreshed.tid, pid: refreshed.pid, oldFid, newFid: refreshed.fid });
  return refreshed;
}

async function saveContext(context, content, recovery, signal) {
  if (!context) throw new Error('\u8fd9\u4efd\u56fe\u7247\u6570\u636e\u65e0\u6cd5\u8bc6\u522b');
  const state = recovery || { trace: ++saveTraceSequence, attempts: 0, rateLimitRetries: 0, rateLimitRefreshes: 0, invalidFidRefreshes: 0, strategy: 'initial', subjectOverride: context.subject };
  let working = { ...context, subject: state.subjectOverride };
  await waitForSaveCooldown(state.trace);
  if (!working.fid) {
    if (state.invalidFidRefreshes >= 1) throw new Error('\u65e0\u6cd5\u83b7\u53d6\u6709\u6548\u7248\u9762 ID');
    state.invalidFidRefreshes += 1;
    working = { ...(await refreshPostContext(working, state.trace, 'preflight-invalid-fid')), subject: state.subjectOverride };
    state.strategy = 'preflight-context-refresh';
  }
  state.attempts += 1;
  saveLog(state.trace, 'attempt', { attempt: state.attempts, strategy: state.strategy, tid: working.tid, pid: working.pid, fid: working.fid });
  const response = await requestJson(getNgaSession(), BBS_ORIGIN + '/post.php', {
    action: 'modify', fid: working.fid, tid: working.tid, pid: working.pid,
    post_subject: working.subject, post_content: content,
    attachments: working.attachmentsValue, attachments_check: working.attachmentsCheckValue,
    nojump: 1, lite: 'htmljs', step: 2
  }, signal, { keepEmptyKeys: ['post_subject'] });
  const message = response.data && response.data.__MESSAGE;
  if (message && !message[0]) {
    startSaveCooldown(DEFAULT_POST_SAVE_COOLDOWN_MS, 'save-success');
    saveLog(state.trace, 'success', { attempt: state.attempts, strategy: state.strategy, cooldownMs: DEFAULT_POST_SAVE_COOLDOWN_MS, tid: working.tid, pid: working.pid, fid: working.fid });
    return { context: { ...working, content }, result: { ok: true, message: String(message[1] || '\u4fdd\u5b58\u6210\u529f'), redirectUrl: message[6] ? String(message[6]) : undefined } };
  }
  const errorText = responseError(response) || '\u4fdd\u5b58\u5931\u8d25';
  const codeMatch = errorText.match(/^(\d+):/);
  const code = codeMatch ? Number(codeMatch[1]) : 0;
  saveLog(state.trace, 'business-error', { attempt: state.attempts, strategy: state.strategy, code, tid: working.tid, pid: working.pid, fid: working.fid });
  if (code === 39 && state.rateLimitRetries < 1) {
    state.rateLimitRetries += 1;
    const waitMs = retryDelay(errorText);
    startSaveCooldown(waitMs, 'rate-limit');
    saveLog(state.trace, 'rate-limit-freeze', { waitMs, retry: state.rateLimitRetries });
    await waitForSaveCooldown(state.trace);
    if (state.rateLimitRefreshes < 1) {
      state.rateLimitRefreshes += 1;
      working = { ...(await refreshPostContext(working, state.trace, 'rate-limit-after-cooldown')), subject: state.subjectOverride };
    }
    state.strategy = 'refreshed-context-after-rate-limit';
    return saveContext(working, content, state, signal);
  }
  if (code === 56 && state.invalidFidRefreshes < 1) {
    state.invalidFidRefreshes += 1;
    const refreshed = { ...(await refreshPostContext(working, state.trace, 'invalid-fid')), subject: state.subjectOverride };
    state.strategy = 'refreshed-context-after-invalid-fid';
    return saveContext(refreshed, content, state, signal);
  }
  saveLog(state.trace, 'failed', { attempt: state.attempts, code, rateLimitRetries: state.rateLimitRetries, rateLimitRefreshes: state.rateLimitRefreshes, invalidFidRefreshes: state.invalidFidRefreshes });
  throw new Error(errorText);
}

async function savePost(content, subject) {
  if (!mainPostContext) throw new Error('\u8bf7\u5148\u5bfc\u5165\u7248\u5934\u5e16\u5b50');
  const topic = mainPostContext.pid != null && Number(mainPostContext.pid) === 0;
  const nextSubject = String(subject == null ? mainPostContext.subject || '' : subject).trim();
  if (nextSubject.length > 100) throw new Error('\u5e16\u5b50\u6807\u9898\u4e0d\u80fd\u8d85\u8fc7 100 \u4e2a\u5b57\u7b26');
  if (topic && !nextSubject) throw new Error('\u4e3b\u9898\u6807\u9898\u4e0d\u80fd\u4e3a\u7a7a');
  const working = { ...mainPostContext, subject: nextSubject, ...(topic ? { threadSubject: nextSubject } : {}) };
  const saved = await saveContext(working, content);
  mainPostContext = saved.context;
  if (topic) mainPostContext.threadSubject = mainPostContext.subject;
  updateMediaFloorSubject(mainPostContext.tid, mainPostContext.pid, mainPostContext.subject);
  if (imagePostContext && Number(imagePostContext.tid) === Number(mainPostContext.tid)) {
    if (topic) {
      imagePostContext = {
        ...imagePostContext,
        threadSubject: mainPostContext.subject,
        ...(Number(imagePostContext.pid || 0) === 0 ? { subject: mainPostContext.subject } : {})
      };
    } else if (samePost(mainPostContext, imagePostContext)) {
      imagePostContext = { ...imagePostContext, subject: mainPostContext.subject };
    }
  }
  return { ...saved.result, subject: mainPostContext.subject, threadSubject: mainPostContext.threadSubject };
}

async function setTopicPin(settings) {
  if (!mainPostContext) throw new Error('请先打开版头帖');
  if (Number(mainPostContext.pid || 0) !== 0) throw new Error('回复帖不能设置置顶');
  const params = topicPinParams(settings);
  const response = await requestJson(getNgaSession(), BBS_ORIGIN + '/nuke.php', {
    __lib: 'topic_top',
    __act: 'set',
    tid: mainPostContext.tid,
    level: String(params.level),
    opt: params.opt,
    raw: 3
  });
  const errorText = responseError(response);
  if (errorText && !/^(?:0\s*:\s*)?(?:操作|设置)?成功[。！!]?$/.test(errorText)) throw new Error(errorText);
  return { ok: true, message: '置顶设置已更新' };
}

function samePost(left, right) {
  return Boolean(left && right && Number(left.tid) === Number(right.tid) && Number(left.pid) === Number(right.pid));
}

function syncMainIfSamePost(options = {}) {
  if (!samePost(mainPostContext, imagePostContext)) return;
  const subjectFields = options.subjectCommitted
    ? { subject: imagePostContext.subject, ...(Number(imagePostContext.pid || 0) === 0 ? { threadSubject: imagePostContext.subject } : {}) }
    : {};
  mainPostContext = { ...mainPostContext, content: imagePostContext.content, attachs: imagePostContext.attachs, attachments: imagePostContext.attachments, attachmentsValue: imagePostContext.attachmentsValue, attachmentsCheckValue: imagePostContext.attachmentsCheckValue, ...subjectFields };
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('media:content', { content: mainPostContext.content, attachments: mainPostContext.attachments, attachs: mainPostContext.attachs, attachmentsValue: mainPostContext.attachmentsValue, attachmentsCheckValue: mainPostContext.attachmentsCheckValue, ...subjectFields, subjectCommitted: Boolean(options.subjectCommitted) });
}

function mediaState() {
  if (!imagePostContext) throw new Error('\u8bf7\u5148\u5bfc\u5165\u56fe\u7247\u5e16\u5b50');
  const images = scanManagedImages(imagePostContext.content);
  const attachments = imagePostContext.attachments || attachmentState(imagePostContext.attachs, imagePostContext.attachmentsValue, imagePostContext.attachmentsCheckValue);
  const view = buildMediaView(images, attachments.items);
  return { images: view.images, attachments: { ...attachments, items: view.attachments }, content: imagePostContext.content, context: { originalUrl: imagePostContext.originalUrl, requestedUrl: imagePostContext.requestedUrl || imagePostContext.originalUrl, tid: imagePostContext.tid, pid: imagePostContext.pid, subject: imagePostContext.subject, threadSubject: imagePostContext.threadSubject, lou: imagePostContext.lou }, floors: mediaFloorCache };
}

function floorEditabilityKey(tid, pid) {
  return Number(tid) + ':' + Number(pid || 0);
}

function currentFloorRows() {
  if (!imagePostContext) return [];
  return [{
    tid: Number(imagePostContext.tid) || 0,
    pid: Number(imagePostContext.pid) || 0,
    lou: imagePostContext.pid > 0 ? Number(imagePostContext.lou) : 0,
    authorId: 0,
    authorName: '',
    subject: String(imagePostContext.subject || '')
  }];
}

function updateMediaFloorSubject(tid, pid, subject) {
  const next = updateFloorSubject(mediaFloorCache, tid, pid, subject);
  if (next === mediaFloorCache) return;
  mediaFloorCache = next;
  broadcastMediaFloors({ floors: mediaFloorCache, currentPid: imagePostContext && imagePostContext.pid });
}

function updateMediaFloorCache(groups) {
  const allGroups = [...groups];
  const knownPids = new Set(allGroups.flatMap((group) => Array.isArray(group) ? group : []).map((floor) => Number(floor.pid) || 0));
  const current = currentFloorRows().filter((floor) => !knownPids.has(Number(floor.pid) || 0));
  if (current.length) allGroups.push(current);
  mediaFloorCache = mergeFloors(allGroups, {
    currentPid: imagePostContext && imagePostContext.pid,
    editability: mediaFloorEditability
  });
  return mediaFloorCache;
}

function broadcastMediaFloors(state) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('media:floors', state);
  return state;
}

function clearMediaFloors() {
  mediaFloorListVersion += 1;
  mediaFloorAbortController?.abort();
  mediaFloorAbortController = null;
  mediaFloorCache = [];
  mediaFloorEditability.clear();
  broadcastMediaFloors({ floors: [], loading: false, complete: true, currentPid: 0 });
}

async function requestMediaFloorPage(tid, page, signal) {
  const payload = await requestJson(getNgaSession(), BBS_ORIGIN + '/read.php', { tid, page, __output: 8 }, signal);
  if (payload.error) throw new Error(formatNgaValue(payload.error));
  if (!payload.data || payload.data.__MESSAGE) throw new Error(formatNgaValue(payload.data && payload.data.__MESSAGE || '无法读取图片帖楼层'));
  return payload;
}

async function loadMediaFloorList(options = {}) {
  if (!imagePostContext || !imagePostContext.tid) throw new Error('请先打开图片资源帖');
  const tid = Number(imagePostContext.tid);
  const version = ++mediaFloorListVersion;
  mediaFloorAbortController?.abort();
  const controller = new AbortController();
  mediaFloorAbortController = controller;
  if (options.clearDenied !== false) {
    for (const [key, value] of mediaFloorEditability) {
      if (key.startsWith(tid + ':') && value === 'denied') mediaFloorEditability.delete(key);
    }
  }
  const groups = mediaFloorCache.length ? [mediaFloorCache.map((floor) => ({ ...floor }))] : [];
  const failures = [];
  let first;
  try {
    first = await requestMediaFloorPage(tid, 1, controller.signal);
  } catch (error) {
    if (controller.signal.aborted || version !== mediaFloorListVersion) throw new Error('楼层列表加载已取消');
    throw error;
  }
  if (version !== mediaFloorListVersion || !imagePostContext || Number(imagePostContext.tid) !== tid) throw new Error('楼层列表加载已取消');
  groups.push(rowsFromPayload(first));
  const info = pageInfo(first);
  broadcastMediaFloors({ floors: updateMediaFloorCache(groups), loading: info.totalPages > 1, complete: info.totalPages === 1, loadedPages: 1, totalPages: info.totalPages, currentPid: imagePostContext.pid });
  const pendingPages = Array.from({ length: Math.max(0, info.totalPages - 1) }, (_, index) => index + 2);
  let loadedPages = 1;
  const workerCount = Math.min(3, pendingPages.length);
  async function worker() {
    while (pendingPages.length) {
      const page = pendingPages.shift();
      try {
        const payload = await requestMediaFloorPage(tid, page, controller.signal);
        if (version !== mediaFloorListVersion || !imagePostContext || Number(imagePostContext.tid) !== tid) return;
        groups.push(rowsFromPayload(payload));
      } catch (error) {
        if (controller.signal.aborted || version !== mediaFloorListVersion) return;
        failures.push({ page, message: error.message });
      }
      loadedPages += 1;
      if (version === mediaFloorListVersion) broadcastMediaFloors({ floors: updateMediaFloorCache(groups), loading: loadedPages < info.totalPages, complete: loadedPages >= info.totalPages, loadedPages, totalPages: info.totalPages, failedPages: failures, currentPid: imagePostContext.pid });
    }
  }
  await Promise.all(Array.from({ length: workerCount }, worker));
  if (version !== mediaFloorListVersion || !imagePostContext || Number(imagePostContext.tid) !== tid) throw new Error('楼层列表加载已取消');
  const floors = updateMediaFloorCache(groups);
  const result = { floors, loading: false, complete: true, loadedPages, totalPages: info.totalPages, failedPages: failures, partial: failures.length > 0, currentPid: imagePostContext.pid };
  broadcastMediaFloors(result);
  if (mediaFloorAbortController === controller) mediaFloorAbortController = null;
  return result;
}

function floorByPid(pid) {
  const targetPid = Number(pid) || 0;
  return mediaFloorCache.find((floor) => Number(floor.pid) === targetPid) || null;
}

function mediaFloorName(floor) {
  return floor && floor.kind === 'topic' ? '主题层' : Number(floor && floor.lou) >= 0 ? Number(floor.lou) + '楼' : '所选楼层';
}

function markFloorEditability(tid, pid, value) {
  mediaFloorEditability.set(floorEditabilityKey(tid, pid), value);
  updateMediaFloorCache([mediaFloorCache]);
  broadcastMediaFloors({ floors: mediaFloorCache, loading: false, complete: true, currentPid: imagePostContext && imagePostContext.pid });
}

async function selectMediaFloor(pid) {
  if (!imagePostContext) throw new Error('请先打开图片资源帖');
  const tid = Number(imagePostContext.tid);
  if (!mediaFloorCache.length) await loadMediaFloorList({ clearDenied: false });
  const floor = floorByPid(pid);
  if (!floor || Number(floor.tid) !== tid) throw new Error('这个楼层不属于当前图片帖');
  if (Number(imagePostContext.pid) === Number(floor.pid)) return { state: mediaState(), floors: mediaFloorCache };
  const requestVersion = ++imagePostLoadVersion;
  return enqueueImageMutation('select-media-floor', async () => {
    const floorName = mediaFloorName(floor);
    broadcastImageOperation({ busy: true, phase: 'switch-floor', message: '正在打开' + floorName + '…' });
    try {
      await withTimeout(() => flushPendingImagePost('switch-floor'));
      if (requestVersion !== imagePostLoadVersion) throw new Error('楼层切换已被更新的请求取代');
      const context = await openEditablePostContext(
        { action: 'modify', tid, pid: floor.pid, originalUrl: floor.originalUrl },
        { manageImages: true },
        { phase: 'switch-floor', notify: true }
      );
      if (requestVersion !== imagePostLoadVersion) throw new Error('楼层切换已被更新的请求取代');
      imagePostContext = context;
      imagePostDirty = Boolean(context.contentChanged);
      markFloorEditability(tid, floor.pid, 'editable');
      const state = mediaState();
      broadcastImageOperation({ busy: false, phase: 'switch-floor', outcome: 'success', message: '已切换到' + floorName });
      return { state, floors: mediaFloorCache };
    } catch (error) {
      if (/权限|不能编辑|无法编辑|不存在|已删除|已关闭|已锁定/.test(error.message) && !/^39:/.test(error.message)) {
        markFloorEditability(tid, floor.pid, 'denied');
      }
      broadcastImageOperation({ busy: false, phase: 'switch-floor', outcome: 'error', message: '无法编辑' + floorName + '：' + error.message });
      throw error;
    }
  });
}

async function createMediaFloor() {
  if (!imagePostContext) throw new Error('请先打开图片资源帖');
  const tid = Number(imagePostContext.tid);
  const requestVersion = ++imagePostLoadVersion;
  return enqueueImageMutation('create-media-floor', async () => {
    let terminalSent = false;
    let created = false;
    let previousFloors = [];
    let previousState = null;
    const finish = (state) => { if (state.outcome) terminalSent = true; broadcastImageOperation(state); };
    finish({ busy: true, phase: 'create-floor', message: '正在创建图片资源楼层…' });
    try {
      await withTimeout(() => flushPendingImagePost('create-floor'));
      await waitForSaveCooldown(++saveTraceSequence);
      // A reply is permanent on NGA. Once the server accepts it, every later failure is a
      // partial success and must leave the current floor/gallery untouched.
      previousFloors = mediaFloorCache.slice();
      previousState = mediaState();
      const beforePids = new Set(mediaFloorCache.map((floor) => Number(floor.pid)).filter(Boolean));
      const response = await requestJson(getNgaSession(), BBS_ORIGIN + '/post.php', {
        action: 'reply', fid: imagePostContext.fid, tid, post_content: '图片资源',
        nojump: 1, lite: 'htmljs', step: 2
      });
      const creation = replyCreationResult(response, tid);
      const errorText = responseError(response);
      if (!creation.created) {
        finish({ busy: false, phase: 'create-floor', outcome: 'error', message: '新增楼层失败：' + errorText });
        throw new Error(errorText || 'NGA 未确认回复是否创建成功');
      }
      created = true;
      startSaveCooldown(DEFAULT_POST_SAVE_COOLDOWN_MS, 'create-floor-success');
      let pid = creation.pid;
      let floorResult;
      try {
        floorResult = await loadMediaFloorList({ clearDenied: false });
      } catch (error) {
        mediaFloorCache = previousFloors;
        broadcastMediaFloors({ floors: mediaFloorCache, loading: false, complete: true, currentPid: imagePostContext.pid });
        const message = '部分成功：楼层已创建，但暂时无法切换，楼层列表刷新失败：' + error.message;
        finish({ busy: false, phase: 'create-floor', outcome: 'success', partial: true, message });
        return { created: true, switched: false, partial: true, message, floors: previousFloors, state: previousState };
      }
      if (!pid) {
        const created = floorResult.floors.filter((floor) => floor.pid > 0 && !beforePids.has(Number(floor.pid))).sort((left, right) => right.lou - left.lou)[0];
        pid = created && created.pid || 0;
      }
      if (!pid || requestVersion !== imagePostLoadVersion) {
        const message = pid ? '部分成功：楼层已创建，但暂时无法切换，切换请求已更新' : '部分成功：楼层已创建，但暂时无法切换，请刷新楼层列表后重试';
        finish({ busy: false, phase: 'create-floor', outcome: 'success', partial: true, message });
        mediaFloorCache = previousFloors;
        broadcastMediaFloors({ floors: mediaFloorCache, loading: false, complete: true, currentPid: imagePostContext.pid });
        return { created: true, switched: false, partial: true, message, floors: previousFloors, state: previousState };
      }
      const floor = floorByPid(pid) || { pid, tid, lou: -1, label: '新楼层', originalUrl: BBS_ORIGIN + '/read.php?tid=' + tid + '&pid=' + pid };
      try {
        const context = await openEditablePostContext(
          { action: 'modify', tid, pid, originalUrl: floor.originalUrl },
          { manageImages: true },
          { phase: 'create-floor', notify: true }
        );
        if (requestVersion !== imagePostLoadVersion) throw new Error('楼层切换已被更新的请求取代');
        imagePostContext = context;
        imagePostDirty = Boolean(context.contentChanged);
        markFloorEditability(tid, pid, 'editable');
        const state = mediaState();
        finish({ busy: false, phase: 'create-floor', outcome: 'success', message: '已创建并切换到' + (floor.lou >= 0 ? floor.lou + '楼' : '新楼层') });
        return { created: true, switched: true, floor: floorByPid(pid), floors: mediaFloorCache, state };
      } catch (error) {
        const message = '部分成功：楼层已创建，但暂时无法切换：' + error.message;
        finish({ busy: false, phase: 'create-floor', outcome: 'success', partial: true, message });
        mediaFloorCache = previousFloors;
        broadcastMediaFloors({ floors: mediaFloorCache, loading: false, complete: true, currentPid: imagePostContext.pid });
        return { created: true, switched: false, partial: true, message, floors: previousFloors, state: previousState };
      }
    } catch (error) {
      if (created && !terminalSent) {
        mediaFloorCache = previousFloors;
        broadcastMediaFloors({ floors: mediaFloorCache, loading: false, complete: true, currentPid: imagePostContext.pid });
        const message = '部分成功：楼层已创建，但暂时无法切换：' + error.message;
        finish({ busy: false, phase: 'create-floor', outcome: 'success', partial: true, message });
        return { created: true, switched: false, partial: true, message, floors: previousFloors, state: previousState };
      }
      if (!terminalSent) {
        finish({ busy: false, phase: 'create-floor', outcome: 'error', message: '新增楼层失败：' + error.message });
      }
      throw error;
    }
  });
}

function attachmentIdOf(item) {
  return String(item && (item.aid || item.id || item.name) || '');
}

function findAttachmentByIdentity(attachments, identity) {
  return (Array.isArray(attachments) ? attachments : []).find((item) => item.identity === identity && attachmentIdOf(item));
}

async function refreshMainPostAttachments() {
  if (!mainPostContext) throw new Error('\u8bf7\u5148\u5bfc\u5165\u7248\u5934\u5e16\u5b50');
  const previousContent = mainPostContext.content;
  const refreshed = await openEditablePostContext(
    { action: 'modify', fid: mainPostContext.fid, tid: mainPostContext.tid, pid: mainPostContext.pid, originalUrl: mainPostContext.originalUrl, requestedUrl: mainPostContext.requestedUrl || mainPostContext.originalUrl },
    { manageImages: false }
  );
  mainPostContext = { ...refreshed, content: previousContent };
  return mainPostContext.attachments;
}

async function confirmUploadedAttachments(identities, trace, options = {}) {
  const pending = new Set(identities);
  const resolved = new Map();
  const deadline = Date.now() + (options.timeoutMs || IMAGE_OPERATION_TIMEOUT_MS);
  const contextKey = options.contextKey === 'main' ? 'main' : 'image';
  let attempt = 0;
  while (pending.size && Date.now() < deadline) {
    attempt += 1;
    broadcastImageOperation({ busy: true, phase: 'reconcile', message: '正在确认已上传图片…', current: resolved.size, total: identities.length });
    await waitForSaveCooldown(trace);
    const items = contextKey === 'main'
      ? (await refreshMainPostAttachments()).items
      : (await reconcileImageContext('after-upload')).attachments.items;
    for (const identity of [...pending]) {
      const matched = findAttachmentByIdentity(items, identity);
      if (!matched) continue;
      resolved.set(identity, matched);
      pending.delete(identity);
    }
    saveLog(trace, 'upload-reconcile-attempt', { attempt, resolved: resolved.size, pending: pending.size });
    if (!pending.size) break;
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;
    await sleep(Math.min(3000, remainingMs));
  }
  if (pending.size) throw new Error('上传后仍有 ' + pending.size + ' 张图片未确认，请刷新后检查');
  return identities.map((identity) => resolved.get(identity));
}

// Each upload response carries only that file's token. NGA's own client keeps the pair as
// tab-separated lists and appends one entry per upload (o_attach.value += attach + '\t'), so
// overwriting instead of appending would submit just the last token and strand every earlier
// attachment in temp storage, where it resolves to an empty image.
function appendAttachmentToken(current, next) {
  const base = String(current == null ? '' : current);
  const token = String(next == null ? '' : next).trim();
  if (!token) return base;
  const parts = base.split('\t').filter(Boolean);
  if (!parts.includes(token)) parts.push(token);
  return parts.join('\t') + '\t';
}

// NGA's attach.php accepts exactly one file per request (its own client rewrites every file
// input back to attachment_file1 before submitting), so files are sent one at a time. What used
// to make batches slow was saving the post and reconciling once per image; uploadAttachments
// now collects every file first and pays that cost a single time.
async function uploadAttachmentFile(payload, context, options = {}) {
  if (!context) throw new Error('\u8bf7\u5148\u5bfc\u5165\u56fe\u7247\u5e16\u5b50');
  const dataUrl = String(payload && payload.dataUrl || '');
  const comma = dataUrl.indexOf(',');
  if (comma < 0) throw new Error('\u8fd9\u4efd\u56fe\u7247\u6570\u636e\u65e0\u6cd5\u8bc6\u522b');
  const buffer = Buffer.from(dataUrl.slice(comma + 1), 'base64');
  const form = new FormData();
  const originalName = String(payload.originalName || payload.name || 'upload');
  form.append('func', 'upload'); form.append('v2', '1'); form.append('origin_domain', 'bbs.nga.cn'); form.append('__output', '1'); form.append('auth', context.auth); form.append('fid', String(context.fid));
  form.append('attachment_file1', new Blob([buffer], { type: payload.mimeType || 'application/octet-stream' }), originalName);
  form.append('attachment_file1_url_utf8_name', encodeURIComponent(originalName));
  const isGif = String(payload.mimeType || '').toLowerCase() === 'image/gif';
  form.append('attachment_file1_watermark', '');
  if (!isGif) form.append('attachment_file1_auto_size', '8');
  console.info('[nga-upload]', JSON.stringify({ mimeType: payload.mimeType || '', originalName, autoSize: isGif ? null : 8, watermark: '' }));
  const text = await requestText(getNgaSession(), context.uploadUrl, { method: 'POST', body: form, headers: { origin: BBS_ORIGIN, referer: BBS_ORIGIN + '/' } });
  const response = parseNgaPayload(text);
  if (response.error || response.error_code) throw new Error(formatNgaValue(response.error || response.error_code));
  const data = response.data || {};
  if (!data.url) throw new Error('\u4e0a\u4f20\u6210\u529f\u4f46 NGA \u672a\u8fd4\u56de\u56fe\u7247\u5730\u5740');
  const attachment = { aid: String(data.aid || ''), attachurl: data.url, url: data.url, thumb: data.thumb, isImg: data.isImg === true || data.isImg === 1, type: data.isImg ? 'img' : '', url_utf8_org_name: originalName, filename: originalName, name: String(data.name || ''), idSource: data.aid ? 'aid' : (data.name ? 'name' : '') };
  const next = {
    ...context,
    attachs: [...context.attachs, attachment],
    attachmentsValue: appendAttachmentToken(context.attachmentsValue, data.attachments),
    attachmentsCheckValue: appendAttachmentToken(context.attachmentsCheckValue, data.attachments_check)
  };
  if (options.appendToBody !== false) next.content = mergeAttachmentImages(next.content, [attachment]).content;
  next.attachments = attachmentState(next.attachs, next.attachmentsValue, next.attachmentsCheckValue);
  return { identity: parseImageReference(data.url).identity, url: parseImageReference(data.url).fullSizeUrl, thumb: String(data.thumb || ''), context: next };
}

async function uploadAttachments(payloads, options = {}) {
  const contextKey = options.contextKey === 'main' ? 'main' : 'image';
  const appendToBody = options.appendToBody !== false;
  let context = contextKey === 'main' ? mainPostContext : imagePostContext;
  if (!context) throw new Error(contextKey === 'main' ? '\u8bf7\u5148\u5bfc\u5165\u7248\u5934\u5e16\u5b50' : '\u8bf7\u5148\u5bfc\u5165\u56fe\u7247\u5e16\u5b50');
  const list = (Array.isArray(payloads) ? payloads : [payloads]).filter(Boolean);
  if (!list.length) throw new Error('\u6ca1\u6709\u53ef\u4e0a\u4f20\u7684\u56fe\u7247');
  const uploaded = [];
  for (const payload of list) {
    broadcastImageOperation({ busy: true, phase: 'upload', message: `\u6b63\u5728\u4e0a\u4f20\u7b2c ${uploaded.length + 1}/${list.length} \u5f20\u56fe\u7247\u2026`, current: uploaded.length, total: list.length });
    const result = await uploadAttachmentFile(payload, context, { appendToBody });
    context = result.context;
    uploaded.push(result);
  }
  if (contextKey === 'main') mainPostContext = context;
  else {
    imagePostContext = context;
    imagePostDirty = true;
  }
  broadcastImageOperation({ busy: true, phase: 'save-upload', message: `\u5df2\u4e0a\u4f20 ${uploaded.length} \u5f20\uff0c\u6b63\u5728\u4fdd\u5b58\u5e16\u5b50\u2026`, current: uploaded.length, total: list.length });
  const saved = await saveContext(context, context.content);
  if (contextKey === 'main') mainPostContext = saved.context;
  else {
    imagePostContext = saved.context;
    imagePostDirty = false;
  }
  const identities = uploaded.map((item) => item.identity);
  saveLog(++saveTraceSequence, 'upload-saved-await-reconcile', { count: identities.length });
  const serverAttachments = await confirmUploadedAttachments(identities, saveTraceSequence, { contextKey });
  saveLog(saveTraceSequence, 'upload-reconciled', { count: serverAttachments.length });
  if (contextKey !== 'main') syncMainIfSamePost();
  const active = contextKey === 'main' ? mainPostContext : imagePostContext;
  return { uploaded: uploaded.map((item, index) => ({ ...item, attachment: serverAttachments[index] })), attachments: active.attachments, message: saved.result.message, state: contextKey === 'image' ? mediaState() : undefined };
}

async function deleteAttachment(payload) {
  if (!imagePostContext) throw new Error('\u8bf7\u5148\u5bfc\u5165\u56fe\u7247\u5e16\u5b50');
  if (!payload || !payload.aid) throw new Error('\u7f3a\u5c11\u9644\u4ef6 ID');
  const response = await requestJson(getNgaSession(), BBS_ORIGIN + '/nuke.php', { __lib: 'del_attach', __act: 'del_attach', pid: imagePostContext.pid, tid: imagePostContext.tid, aid: payload.aid, raw: 3 });
  if (response.error) throw new Error(formatNgaValue(response.error));
  imagePostContext = { ...imagePostContext, attachs: imagePostContext.attachs.filter((item) => attachmentIdOf(item) !== String(payload.aid)) };
  imagePostContext.attachments = attachmentState(imagePostContext.attachs, imagePostContext.attachmentsValue, imagePostContext.attachmentsCheckValue);
  return mediaState();
}

function broadcastImageOperation(state) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('media:operation-state', state);
}

function withTimeout(operation, timeoutMs = IMAGE_OPERATION_TIMEOUT_MS) {
  let timer;
  const controller = new AbortController();
  return Promise.race([
    Promise.resolve().then(() => operation(controller.signal)),
    new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('NGA \u64cd\u4f5c\u8d85\u8fc7 1 \u5206\u949f\u672a\u54cd\u5e94')); }, timeoutMs); })
  ]).finally(() => clearTimeout(timer));
}

async function runImmediateImageMutation(label, operation, timeoutMs = IMAGE_OPERATION_TIMEOUT_MS) {
  return enqueueImageMutation(label, async () => {
    broadcastImageOperation({ busy: true, phase: label, message: '\u6b63\u5728\u4fdd\u5b58\uff0c\u8bf7\u52ff\u5173\u95ed\u7a97\u53e3' });
    try {
      await flushPendingImagePost('before-' + label);
      const result = await withTimeout(operation, timeoutMs);
      startSaveCooldown(DEFAULT_POST_SAVE_COOLDOWN_MS, 'operation-complete');
      await waitForSaveCooldown(++saveTraceSequence);
      const message = label === 'upload' ? '图片已上传并保存' : label === 'delete-image' ? '图片已删除' : '操作已完成';
      broadcastImageOperation({ busy: false, phase: label, outcome: 'success', message });
      return result;
    } catch (error) {
      broadcastImageOperation({ busy: false, phase: label, outcome: 'error', message: error.message });
      throw error;
    }
  });
}

async function flushPendingImagePost(reason) {
  if (!imagePostDirty) return { saved: false };
  const saved = await saveContext(imagePostContext, imagePostContext.content);
  imagePostContext = saved.context;
  imagePostDirty = false;
  syncMainIfSamePost();
  console.info('[nga-lazy-save]', JSON.stringify({ event: 'flushed', reason, tid: imagePostContext.tid, pid: imagePostContext.pid }));
  return { saved: true, message: saved.result.message };
}

async function closeMainWindowSafely() {
  if (mainWindowClosing || !mainWindow || mainWindow.isDestroyed()) return;
  mainWindowClosing = true;
  broadcastImageOperation({ busy: true, phase: 'closing', message: imagePostDirty ? '正在保存待写入的改动，请稍候…' : '正在等待当前操作完成，请稍候…' });
  let failed = false;
  try {
    await enqueueImageMutation('close-flush', () => withTimeout(() => flushPendingImagePost('window-close')));
  } catch (error) {
    failed = true;
    console.error('[nga-image-close]', error);
    broadcastImageOperation({ busy: true, phase: 'closing-error', message: '关闭前保存失败：' + error.message });
  }
  if (failed && postSaveCooldownUntil <= Date.now()) startSaveCooldown(DEFAULT_POST_SAVE_COOLDOWN_MS, 'window-close-failed');
  await waitForSaveCooldown(++saveTraceSequence);
  allowMainWindowClose = true;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
}

function enqueueImageMutation(label, operation) {
  const queuedAt = Date.now();
  const run = imageMutationQueue.catch(() => undefined).then(async () => {
    console.info('[nga-save-queue]', JSON.stringify({ event: 'start', label, waitedMs: Date.now() - queuedAt }));
    try { return await operation(); }
    finally { console.info('[nga-save-queue]', JSON.stringify({ event: 'complete', label })); }
  });
  imageMutationQueue = run.catch(() => undefined);
  return run;
}

async function saveMediaName(payload) {
  if (!imagePostContext) throw new Error('\u8bf7\u5148\u5bfc\u5165\u56fe\u7247\u5e16\u5b50');
  const changed = nameImage(imagePostContext.content, payload.url, payload.name);
  if (!changed.changed) return { ...changed, content: imagePostContext.content, pending: imagePostDirty, message: '\u540d\u79f0\u6ca1\u6709\u53d8\u5316' };
  imagePostContext = { ...imagePostContext, content: changed.content };
  imagePostDirty = true;
  console.info('[nga-lazy-save]', JSON.stringify({ event: 'staged-name', tid: imagePostContext.tid, pid: imagePostContext.pid }));
  return { ...changed, content: imagePostContext.content, pending: true, message: '\u540d\u79f0\u5df2\u6682\u5b58\uff0c\u5c06\u5728\u4e0a\u4f20\u56fe\u7247\u3001\u91cd\u65b0\u8bfb\u53d6\u6216\u5173\u95ed\u7a97\u53e3\u65f6\u4fdd\u5b58' };
}

async function saveMediaSubject(subject, signal) {
  if (!imagePostContext) throw new Error('请先打开图片资源帖');
  const nextSubject = String(subject == null ? '' : subject).trim();
  if (nextSubject.length > 100) throw new Error('帖子标题不能超过 100 个字符');
  const topic = Number(imagePostContext.pid || 0) === 0;
  if (topic && !nextSubject) throw new Error('主题标题不能为空');
  if (nextSubject === String(imagePostContext.subject || '')) {
    return { state: mediaState(), changed: false, message: '标题没有变化' };
  }
  const working = {
    ...imagePostContext,
    subject: nextSubject,
    ...(topic ? { threadSubject: nextSubject } : {})
  };
  // Save from a working copy so a failed request cannot replace the authoritative context. The
  // current content already contains any staged image names, so title and body changes share one
  // request instead of paying the NGA cooldown twice.
  const saved = await saveContext(working, working.content, undefined, signal);
  imagePostContext = saved.context;
  if (topic) imagePostContext.threadSubject = imagePostContext.subject;
  imagePostDirty = false;
  updateMediaFloorSubject(imagePostContext.tid, imagePostContext.pid, imagePostContext.subject);
  if (mainPostContext && Number(mainPostContext.tid) === Number(imagePostContext.tid)) {
    if (topic) {
      mainPostContext = {
        ...mainPostContext,
        threadSubject: imagePostContext.subject,
        ...(Number(mainPostContext.pid || 0) === 0 ? { subject: imagePostContext.subject } : {})
      };
    } else if (samePost(mainPostContext, imagePostContext)) {
      mainPostContext = { ...mainPostContext, subject: imagePostContext.subject };
    }
  }
  syncMainIfSamePost({ subjectCommitted: true });
  console.info('[nga-media-subject]', JSON.stringify({ tid: imagePostContext.tid, pid: imagePostContext.pid, empty: !imagePostContext.subject }));
  return { state: mediaState(), changed: true, message: saved.result.message || '标题已保存' };
}

async function saveMediaSubjectTransaction(subject) {
  return enqueueImageMutation('save-media-subject', async () => {
    broadcastImageOperation({ busy: true, phase: 'save-media-subject', message: '正在保存图片帖标题…' });
    try {
      const result = await withTimeout((signal) => saveMediaSubject(subject, signal));
      broadcastImageOperation({ busy: false, phase: 'save-media-subject', outcome: 'success', message: result.message || '标题已保存' });
      return result;
    } catch (error) {
      broadcastImageOperation({ busy: false, phase: 'save-media-subject', outcome: 'error', message: '标题保存失败：' + error.message });
      throw error;
    }
  });
}

async function deleteMediaTransaction(payload) {
  if (!imagePostContext) throw new Error('请先打开图片资源帖');
  const target = parseImageReference(payload && payload.url).identity;
  const currentAttachment = findAttachmentByIdentity(imagePostContext.attachments && imagePostContext.attachments.items, target);
  const aid = currentAttachment && currentAttachment.id;
  if (aid) await deleteAttachment({ ...payload, aid });
  const removed = removeImage(imagePostContext.content, payload && payload.url);
  if (!removed.changed) return { state: mediaState() };
  imagePostContext = { ...imagePostContext, content: removed.content };
  imagePostDirty = true;
  const saved = await saveContext(imagePostContext, imagePostContext.content);
  imagePostContext = saved.context;
  imagePostDirty = false;
  syncMainIfSamePost();
  return { state: mediaState(), message: saved.result.message };
}

async function reconcileImageContext(reason, options = {}) {
  if (!imagePostContext) throw new Error('\u8bf7\u5148\u5bfc\u5165\u56fe\u7247\u5e16\u5b50');
  const previousContent = imagePostContext.content;
  const previousDirty = imagePostDirty;
  const refreshed = await openEditablePostContext(
    { action: 'modify', fid: imagePostContext.fid, tid: imagePostContext.tid, pid: imagePostContext.pid, originalUrl: imagePostContext.originalUrl, requestedUrl: imagePostContext.requestedUrl || imagePostContext.originalUrl },
    { manageImages: false }
  );
  const merged = mergeAttachmentImages(previousDirty ? previousContent : refreshed.content, refreshed.attachments.items);
  imagePostContext = { ...refreshed, manageImages: true, content: merged.content };
  imagePostDirty = previousDirty || merged.content !== previousContent;
  syncMainIfSamePost();
  console.info('[nga-reconcile]', JSON.stringify({ reason, dirty: imagePostDirty }));
  if (options.flushDirty) await flushPendingImagePost(reason);
  return mediaState();
}

ipcMain.handle('sample:read', async () => {
  return fs.readFile(path.join(rootDir, 'tmp', 'bbcode.txt'), 'utf8');
});

ipcMain.handle('app:paths', async () => {
  return {
    rootDir,
    attachmentBase: path.join(rootDir, 'img.nga.178.com', 'attachments').replace(/\\/g, '/'),
    samplePath: path.join(rootDir, 'tmp', 'bbcode.txt').replace(/\\/g, '/')
  };
});
ipcMain.handle('app:open-external', async (_event, href) => openExternalUrl(href));
ipcMain.on('app:context-menu', showContextMenu);
ipcMain.handle('post:export', async (_event, payload = {}) => {
  const content = String(payload.content == null ? '' : payload.content);
  const subject = String(payload.subject || '').trim();
  const fallback = 'nga-post-' + (Number(payload.tid) || 0) + '-' + (Number(payload.pid) || 0);
  const base = (subject || fallback).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').slice(0, 100) || fallback;
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '导出帖子代码到本地',
    defaultPath: base + '.bbcode',
    filters: [{ name: 'BBCode', extensions: ['bbcode'] }, { name: '文本文件', extensions: ['txt'] }]
  });
  if (result.canceled || !result.filePath) return { exported: false, canceled: true };
  await fs.writeFile(result.filePath, content, 'utf8');
  return { exported: true, filePath: result.filePath };
});

ipcMain.handle('auth:open-login', async () => openLoginWindow());
// Deciding whether to show the login gate is worth a round trip; a stale cookie must not let the
// user into an editor whose every action will be refused.
ipcMain.handle('auth:status', async () => ({ loggedIn: await verifySignedIn() }));
ipcMain.handle('post-save:cooldown-state', async () => cooldownState());
ipcMain.handle('image:open', async () => openImageWindow());
ipcMain.handle('post:inspect', async (_event, postUrl, kind) => {
  await requireNgaAuth();
  const parsed = parsePostUrl(postUrl);
  if (kind === 'image' && parsed.kind === 'board-banner') throw new Error('图片资源帖需要填写具体帖子地址');
  const context = await openEditablePostContext(parsed);
  return {
    originalUrl: context.originalUrl,
    requestedUrl: context.requestedUrl,
    tid: context.tid,
    pid: context.pid,
    subject: context.subject,
    threadSubject: context.threadSubject,
    lou: context.lou,
    content: context.content
  };
});
ipcMain.handle('post:load', async (_event, postUrl) => {
  await requireNgaAuth();
  return enqueueImageMutation('load-banner', async () => {
    try {
      broadcastImageOperation({
        busy: true,
        phase: 'load-banner',
        message: imagePostDirty ? '正在保存待写入的改动，请稍候…' : '正在打开版头帖…'
      });
      // Switching the banner post must not drop staged image-post edits. Flush first; a failed
      // save aborts the import so the gallery still has the pending work.
      await withTimeout(() => flushPendingImagePost('switch-banner'));
      mainPostContext = await openEditablePostContext(parsePostUrl(postUrl), {}, { phase: 'load-banner', notify: true });
      broadcastImageOperation({ busy: false, phase: 'load-banner', outcome: 'success', message: '已打开版头帖' });
      return { context: mainPostContext };
    } catch (error) {
      broadcastImageOperation({ busy: false, phase: 'load-banner', outcome: 'error', message: '版头帖打开失败：' + error.message });
      throw error;
    } finally {
      broadcastImageOperation({ busy: false, phase: 'idle' });
    }
  });
});
ipcMain.handle('post:save', async (_event, content, subject) => { await requireNgaAuth(); return savePost(content, subject); });
ipcMain.handle('post:set-pin', async (_event, settings) => { await requireNgaAuth(); return setTopicPin(settings); });
ipcMain.handle('post:unload', async () => {
  await requireNgaAuth();
  // Staged image-post edits are the only thing that must reach NGA before the contexts go away.
  // The queue keeps that flush from racing an in-flight mutation, and a failure aborts the unload
  // so pending work is never dropped silently. Editor content is deliberately left unsaved.
  await enqueueImageMutation('unload-flush', () => withTimeout(() => flushPendingImagePost('unload')));
  imagePostLoadVersion += 1;
  mainPostContext = null;
  imagePostContext = null;
  imagePostDirty = false;
  clearMediaFloors();
  return { unloaded: true };
});
ipcMain.handle('media:load-post', async (_event, postUrl) => {
  await requireNgaAuth();
  const parsedPostUrl = parsePostUrl(postUrl);
  if (parsedPostUrl.kind === 'board-banner') throw new Error('图片资源帖需要填写具体帖子地址');
  const requestVersion = ++imagePostLoadVersion;
  return enqueueImageMutation('load-post', async () => {
    try {
      broadcastImageOperation({
        busy: true,
        phase: 'load-post',
        message: imagePostDirty ? '正在保存待写入的改动，请稍候…' : '正在打开图片资源帖…'
      });
      // Names and other staged edits live only in imagePostContext until flushed. Replacing that
      // context without saving would drop them, so reload waits for the same lazy-save path as
      // unload and window close. A failed flush aborts the import.
      await withTimeout(() => flushPendingImagePost('reload'));
      if (requestVersion !== imagePostLoadVersion) throw new Error('图片资源帖加载已被更新的请求取代');
      const context = await openEditablePostContext(
        parsedPostUrl,
        { manageImages: true },
        { phase: 'load-post', notify: true }
      );
      if (requestVersion !== imagePostLoadVersion) throw new Error('图片资源帖加载已被更新的请求取代');
      imagePostContext = context;
      imagePostDirty = Boolean(imagePostContext.contentChanged);
      clearMediaFloors();
      console.info('[nga-reconcile]', JSON.stringify({ reason: 'initial-load', contentChanged: imagePostContext.contentChanged, dirty: imagePostDirty }));
      broadcastImageOperation({ busy: false, phase: 'load-post', outcome: 'success', message: '已打开图片资源帖' });
      return { context: imagePostContext, state: mediaState() };
    } catch (error) {
      broadcastImageOperation({ busy: false, phase: 'load-post', outcome: 'error', message: '图片资源帖打开失败：' + error.message });
      throw error;
    } finally {
      broadcastImageOperation({ busy: false, phase: 'idle' });
    }
  });
});
ipcMain.handle('media:state', async () => { await requireNgaAuth(); return mediaState(); });
ipcMain.handle('media:list-floors', async () => { await requireNgaAuth(); return loadMediaFloorList(); });
ipcMain.handle('media:select-floor', async (_event, pid) => { await requireNgaAuth(); return selectMediaFloor(pid); });
ipcMain.handle('media:create-floor', async () => { await requireNgaAuth(); return createMediaFloor(); });
ipcMain.handle('media:subject', async (_event, subject) => { await requireNgaAuth(); return saveMediaSubjectTransaction(subject); });
ipcMain.handle('media:unload', async () => {
  await requireNgaAuth();
  // Closing only the image post must still flush any staged names/edits before dropping the
  // context, matching the other image-post transitions.
  await enqueueImageMutation('unload-media', () => withTimeout(() => flushPendingImagePost('unload-media')));
  imagePostLoadVersion += 1;
  imagePostContext = null;
  imagePostDirty = false;
  clearMediaFloors();
  return { unloaded: true };
});
ipcMain.handle('media:upload', async (_event, payload) => {
  await requireNgaAuth();
  const toBanner = Boolean(payload && !Array.isArray(payload) && payload.target === 'main');
  const list = toBanner ? payload.files : payload;
  const count = Math.max(1, (Array.isArray(list) ? list : [list]).filter(Boolean).length);
  return runImmediateImageMutation(
    'upload',
    () => uploadAttachments(list, { contextKey: toBanner ? 'main' : 'image', appendToBody: !toBanner }),
    IMAGE_OPERATION_TIMEOUT_MS + count * IMAGE_UPLOAD_TIMEOUT_PER_FILE_MS
  );
});
ipcMain.handle('media:delete', async (_event, payload) => { await requireNgaAuth(); return runImmediateImageMutation('delete-image', () => deleteMediaTransaction(payload)); });
ipcMain.handle('media:name', async (_event, payload) => { await requireNgaAuth(); return enqueueImageMutation('stage-name', () => saveMediaName(payload)); });
ipcMain.handle('media:refresh', async () => { await requireNgaAuth(); return reconcileImageContext('manual-refresh'); });

app.whenReady().then(() => {
  app.setAboutPanelOptions({
    applicationName: APP_NAME,
    applicationVersion: app.getVersion(),
    version: app.getVersion()
  });
  installAttachmentProtocol();
  installNetworkDiagnostics();
  installApplicationMenu();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
