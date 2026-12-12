import {loadEditorAdapter} from './editor-loader.js';
import {appEvents} from './app-events.js';
import {isTopicPost, loadedPost, postDisplayName, postStatusText} from './post-presentation.js';
import {hashText, validateReplacements, catalogDiagnosticRanges, resourceAnchorKey} from './catalog-guards.js';
import {catalogFingerprints,cacheResourceCounts} from './catalog-helpers.js';
import {measurePerf} from './performance.js';
import {buildBannerModel, SYSTEM_UNCATEGORIZED_KEY} from './banner-model.js';
import {replaceTextContent} from './text-slot-content.js';
import {comparePresentationItems, deriveResourceBindings, projectResourcePresentation} from './banner-model-view.js';
import defaultSavedPosts from './default-saved-posts.json';
import {
  createIcons,
  ArrowUpToLine,
  Brackets,
  Download,
  ExternalLink,
  FilePenLine,
  FolderOpen,
  Image as ImageIcon,
  Link as LinkIcon,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  Trash2,
  Type
} from 'lucide';
;(function () {
  // Chromium cannot complete a TLS handshake with NGA's image CDN, so attachments are loaded
  // through the main process via the nga-img scheme instead of being requested directly.
  const ATTACH_BASE = 'nga-img://img.nga.cn/attachments';
  const NGA_ATTACH_ORIGIN_RE = /^(?:https?|nga-img):\/\/(?:img\d*\.ngacn\.cc|imgs?\d*\.nga\.cn|ngaimg\.178\.com|img\d*\.nga\.178\.com|img\.nga\.donews\.com|img\.nga\.bnbsky\.com|user-file\.nga\.178\.com)\/(?:attachments\/)?/i;
  const SORT_STORAGE_KEY = 'resourceSortMode';
  const SIMPLE_SORT_STORAGE_KEY = 'simpleResourceSortMode';
  const SAVED_POSTS_STORAGE_KEY = 'savedPostsV1';
  const SAVED_POSTS_STORAGE_VERSION = 2;
  const LAST_WORKSPACE_STORAGE_KEY = 'lastWorkspaceV1';
  const SORT_MODES = new Set(['default', 'name-asc', 'name-desc']);
  const APP_ICONS = {
    ArrowUpToLine,
    Brackets,
    Download,
    ExternalLink,
    FilePenLine,
    FolderOpen,
    Image: ImageIcon,
    Link: LinkIcon,
    Plus,
    RefreshCw,
    Send,
    Settings2,
    Trash2,
    Type
  };

  function hydrateIcons(root = document) {
    if (!root) return;
    try {
      createIcons({
        icons: APP_ICONS,
        root,
        attrs: { 'stroke-width': 1.75 }
      });
    } catch (error) {
      // Keep the editor usable if an optional icon cannot be rendered. The failure is useful in
      // diagnostics, while the button's accessible label remains available as a fallback.
      console.error('[ui-icons]', error);
    }
  }

  const sourceHost = document.getElementById('source');
  let editor;
  let editorPromise;
  let editorMutationQueue = Promise.resolve();
  let sourceText = '';
  const sourceEditor = document.querySelector('.source-editor');
  const editorPane = document.querySelector('.editor-pane');
  const preview = document.getElementById('preview');
  const postUrlInput = document.getElementById('postUrl');
  const loadPostButton = document.getElementById('loadPost');
  const savePostButton = document.getElementById('savePost');
  const exportPostButton = document.getElementById('exportPost');
  const openBannerExternalButton = document.getElementById('openBannerExternal');
  const savePostLabel = document.getElementById('savePostLabel');
  const reimportPostButton = document.getElementById('reimportPost');
  const setTopicPinButton = document.getElementById('setTopicPin');
  const topicCategoryButton = document.getElementById('topicCategory');
  const topicColorButton = document.getElementById('topicColor');
  const topicToolsDialog = document.getElementById('topicToolsDialog');
  const topicToolsForm = document.getElementById('topicToolsForm');
  const topicToolsTitle = document.getElementById('topicToolsTitle');
  const topicToolsDescription = document.getElementById('topicToolsDescription');
  const topicCategoryOptions = document.getElementById('topicCategoryOptions');
  const topicColorOptions = document.getElementById('topicColorOptions');
  const topicToolsStatus = document.getElementById('topicToolsStatus');
  const topicToolsSubmit = document.getElementById('topicToolsSubmit');
  const topicToolsCancel = document.getElementById('topicToolsCancel');
  const topicToolsReload = document.getElementById('topicToolsReload');
  const changePostButton = document.getElementById('changePost');
  const publishDialog = document.getElementById('publishDialog');
  const publishForm = document.getElementById('publishForm');
  const publishSubmit = document.getElementById('publishSubmit');
  const publishCancel = document.getElementById('publishCancel');
  const publishStatus = document.getElementById('publishStatus');
  let publishBoardReady = false;
  const bannerSubjectControl = document.getElementById('bannerSubjectControl');
  const bannerSubjectDisplay = document.getElementById('bannerSubjectDisplay');
  const bannerSubjectText = document.getElementById('bannerSubjectText');
  const bannerSubjectInput = document.getElementById('bannerSubjectInput');
  const codeModeTab = document.getElementById('codeModeTab');
  const advancedModeTab = document.getElementById('advancedModeTab');
  const simpleModeTab = document.getElementById('simpleModeTab');
  const codeModePanel = document.getElementById('codeModePanel');
  const simpleModePanel = document.getElementById('simpleModePanel');
  const advancedModePanel = document.getElementById('advancedModePanel');
  const simpleBlockList = document.getElementById('simpleBlockList');
  const simpleInspector = document.getElementById('simpleInspector');
  const resourceList = document.getElementById('resourceList');
  const resourceSort = document.getElementById('resourceSort');
  const simpleResourceSort = document.getElementById('simpleResourceSort');
  const simpleResourceSearch = document.getElementById('simpleResourceSearch');
  const simpleResourceTypeFilter = document.getElementById('simpleResourceTypeFilter');
  const resourceSearch = document.getElementById('resourceSearch');
  const resourceTypeFilter = document.getElementById('resourceTypeFilter');
  const resourceInspector = document.getElementById('resourceInspector');
  const resourceHoverPreview = document.getElementById('resourceHoverPreview');
  const resourceTooltip = document.getElementById('resourceTooltip');
  const resourceContextMenu = document.getElementById('resourceContextMenu');
  const resourceTools = document.getElementById('resourceTools');
  const appShell = document.querySelector('.app-shell');
  const workbenchPane = document.querySelector('.workbench-pane');
  const loginGate = document.getElementById('loginGate');
  const loginGateTitle = document.getElementById('loginGateTitle');
  const loginGateMessage = document.getElementById('loginGateMessage');
  const loginGateButton = document.getElementById('loginGateButton');
  const postSetupGate = document.getElementById('postSetupGate');
  const postSetupTitle = document.getElementById('postSetupTitle');
  const postSetupForm = document.getElementById('postSetupForm');
  const postSetupBannerUrl = document.getElementById('postSetupBannerUrl');
  const postSetupImageUrl = document.getElementById('postSetupImageUrl');
  const postSetupBannerStatus = document.getElementById('postSetupBannerStatus');
  const postSetupImageStatus = document.getElementById('postSetupImageStatus');
  const postSetupSubmit = document.getElementById('postSetupSubmit');
  const postSetupCancel = document.getElementById('postSetupCancel');
  const savedPostsList = document.getElementById('savedPostsList');
  const savedPostAdd = document.getElementById('savedPostAdd');
  const savedPostDialog = document.getElementById('savedPostDialog');
  const savedPostForm = document.getElementById('savedPostForm');
  const savedPostDialogTitle = document.getElementById('savedPostDialogTitle');
  const savedPostTitle = document.getElementById('savedPostTitle');
  const savedPostBannerUrl = document.getElementById('savedPostBannerUrl');
  const savedPostImageUrl = document.getElementById('savedPostImageUrl');
  const savedPostError = document.getElementById('savedPostError');
  const savedPostCancel = document.getElementById('savedPostCancel');
  const topicPinDialog = document.getElementById('topicPinDialog');
  const topicPinForm = document.getElementById('topicPinForm');
  const topicPinSubmit = document.getElementById('topicPinSubmit');
  const topicPinCancel = document.getElementById('topicPinCancel');
  const mainPostStatus = document.getElementById('mainPostStatus');
  const mediaPostStatus = document.getElementById('mediaPostStatus');
  const unpublishedStatus = document.getElementById('unpublishedStatus');
  const errorStatus = document.getElementById('errorStatus');
  const errorDetailsPopover = document.getElementById('errorDetailsPopover');
  const errorDetailsList = document.getElementById('errorDetailsList');
  const errorDetailsClose = document.getElementById('errorDetailsClose');
  const loginStatus = document.getElementById('loginStatus');
  const statusMessage = document.getElementById('statusMessage');
  const mainResizer = document.querySelector('.main-resizer');
  const workbenchSeparator = document.getElementById('workbenchSeparator');
  const operationNotice = document.getElementById('operationNotice');
  const operationNoticeTitle = document.getElementById('operationNoticeTitle');
  const operationNoticeMessage = document.getElementById('operationNoticeMessage');
  const operationNoticeProgress = document.getElementById('operationNoticeProgress');
  const operationNoticeClose = document.getElementById('operationNoticeClose');

  let currentModel = null;
  let currentResourceBindings = [];
  let currentProjectedResourceById = new Map();
  let currentProjection = null;
  let advancedNeedsRender = true;
  let simpleNeedsRender = true;
  let currentPostContext = null;
  let publishedContent = '';
  let publishedSubject = '';
  let subjectEditOriginal = '';
  let subjectEditing = false;
  const subjectUndoStack = [];
  const subjectRedoStack = [];
  let workspaceHistoryBusy = false;
  let publishing = false;
  let pinning = false;
  let topicToolsKind = 'category';
  let topicToolsGeneration = 0;
  let topicToolsSaving = false;
  let topicToolsPostKey = '';
  let topicStyleFid = 0;
  let resourceSortMode = readSortMode();
  let simpleResourceSortMode = readSimpleSortMode();
  const directoryOpenState = new Map();
  const simpleDirectoryOpenState = new Map();
  let catalogTimer = 0;
  let previewTimer = 0;
  let updateVersion = 0;
  let selectedResourceId = '';
  let selectedSimpleBlockId = '';
  let resourceQuery = '';
  let resourceType = 'all';
  let simpleResourceQuery = '';
  let simpleResourceType = 'all';
  let suppressScheduledChange = false;
  let catalogFingerprintsCurrent = null;
  let previewFingerprint = '';
  let previewRenderSequence = 0;
  let committedPreviewArgsIds = new Set();
  let authenticated = false;
  let currentMediaContext = null;
  let runtimeError = '';
  let appliedDefaultMediaPostUrl = '';
  let autoFilledImageUrl = '';
  let savedPosts = readSavedPosts();
  let editingSavedPostId = '';
  let authRestoreGeneration = 0;
  let authRestoreInProgress = false;
  const POST_SETUP_INSPECT_DELAY_MS = 500;
  const postSetupInspectTimers = { banner: 0, image: 0 };
  const postSetupChecks = {
    banner: { generation: 0, url: '', ok: false, failed: false },
    image: { generation: 0, url: '', ok: false, failed: false }
  };
  const STATUS_MESSAGE_TIMEOUT_MS = 6000;
  const WORKBENCH_SPLIT_KEY = 'nga-banner-editor-workbench-split';
  let statusText = '';
  let statusSeverity = 'info';
  let statusMessageTimer = 0;
  let operationNoticeTimer = 0;

  function noticeTitle(detail) {
    if (detail.partial) return '部分完成';
    if (detail.outcome === 'error') return '操作失败';
    if (detail.outcome === 'success') {
      if (detail.phase === 'publish') return '发布完成';
      if (detail.phase === 'load-banner') return '版头帖已打开';
      return '操作完成';
    }
    if (detail.phase === 'publish') return '正在发布修改';
    if (/upload|reconcile/.test(String(detail.phase || ''))) return '正在处理图片';
    if (/floor/.test(String(detail.phase || ''))) return '正在处理楼层';
    return '正在处理';
  }

  function showOperationNotice(detail = {}) {
    if (!operationNotice) return;
    // An idle event without a message only closes an unfinished busy notice. A preceding
    // success/error event owns the visible result and must remain visible according to its policy.
    if (!detail.message) {
      if (!detail.busy && detail.phase === 'idle' && operationNotice.dataset.outcome === 'busy') {
        clearTimeout(operationNoticeTimer);
        operationNotice.hidden = true;
      }
      return;
    }
    clearTimeout(operationNoticeTimer);
    // Removing and re-adding the countdown state around a layout read reliably restarts the CSS
    // animation when one success notice immediately replaces another (for example after import).
    operationNotice.removeAttribute('data-countdown');
    const outcome = detail.outcome || (detail.busy ? 'busy' : 'success');
    operationNotice.hidden = false;
    operationNotice.dataset.outcome = outcome;
    operationNoticeTitle.textContent = noticeTitle({ ...detail, outcome });
    operationNoticeMessage.textContent = detail.message;
    const total = Number(detail.total) || 0, current = Number(detail.current) || 0;
    operationNoticeProgress.style.width = outcome === 'success'
      ? '100%'
      : total > 0 ? Math.max(4, Math.min(100, current / total * 100)) + '%' : (outcome === 'busy' ? '38%' : '100%');
    operationNoticeClose.hidden = outcome === 'busy';
    if (outcome === 'success') {
      void operationNoticeProgress.offsetWidth;
      operationNotice.dataset.countdown = 'true';
      operationNoticeTimer = setTimeout(() => {
        operationNotice.removeAttribute('data-countdown');
        operationNotice.hidden = true;
      }, 4200);
    }
  }

  function getSourceText() {
    return editor ? editor.getText() : sourceText;
  }

  async function ensureEditor() {
    if (editor) return editor;
    if (!editorPromise) {
      editorPromise = loadEditorAdapter().then(({ createEditorAdapter }) => {
        if (editor) return editor;
        editor = createEditorAdapter(sourceHost, { onChange: scheduleLiveUpdates, onSelectionChange: syncResourceFromSelection, onModEnter: render });
        editor.setText(sourceText);
        const initialVersion = editor.getHistoryVersion();
        subjectUndoStack.forEach((entry) => { if (entry.bodyVersion === 0) entry.bodyVersion = initialVersion; });
        subjectRedoStack.forEach((entry) => { if (entry.bodyVersion === 0) entry.bodyVersion = initialVersion; });
        return editor;
      }).catch((error) => {
        editorPromise = null;
        throw error;
      });
    }
    return editorPromise;
  }

  function bodyHistoryVersion() {
    return editor ? editor.getHistoryVersion() : 0;
  }

  function resetWorkspaceHistory() {
    subjectUndoStack.length = 0;
    subjectRedoStack.length = 0;
    updatePublishState();
  }

  function cancelPendingUpdates() {
    updateVersion += 1;
    clearTimeout(catalogTimer); clearTimeout(previewTimer);
    catalogTimer = 0; previewTimer = 0;
  }

  function setSourceValue(value) {
    sourceText = value == null ? '' : String(value);
    if (!editor) return;
    suppressScheduledChange = true;
    editor.setText(sourceText);
    suppressScheduledChange = false;
  }

  function scheduleLiveUpdates(update) {
    if (suppressScheduledChange) { suppressScheduledChange = false; return; }
    subjectRedoStack.length = 0;
    const version = ++updateVersion;
    const text = update?.state?.doc?.toString?.() ?? getSourceText();
    sourceText = text;
    updatePublishState();
    clearTimeout(catalogTimer); clearTimeout(previewTimer);
    setStatus('正在更新资源与预览…');
    catalogTimer = setTimeout(function () { if (version === updateVersion) updateResourceList(text); }, 120);
    previewTimer = setTimeout(function () { if (version === updateVersion) render(false, {version, text}); }, 400);
  }

  function syncResourceFromSelection(selection) {
    if (!currentModel) return;
    const candidates = currentResourceBindings.filter(function (r) { return selection.from === selection.to ? selection.from >= r.range.start && selection.from <= r.range.end : selection.from < r.range.end && selection.to > r.range.start; }).sort(function(a,b){return (a.range.end-a.range.start)-(b.range.end-b.range.start)});
    const id = candidates[0] && candidates[0].stableId;
    if (!id || id === selectedResourceId) return;
    selectResource(id, { reveal: true });
  }

  // Native title tooltips proved unreliable here: the bar refreshes on every render and on every
  // status message, and each rewrite restarts Chromium's dwell timer, so the tip only appeared when
  // the app happened to be idle. These items feed the app's own tooltip instead, which is driven by
  // a JS timer and is therefore unaffected by attribute churn. Writes still only happen on a real
  // change so nothing is touched needlessly.
  function setStatusbarItem(item, text, tooltip) {
    if (item.textContent !== text) item.textContent = text;
    if (item.dataset.tooltipPath !== tooltip) item.dataset.tooltipPath = tooltip;
  }

  function editableBannerPost(context = currentPostContext) {
    return Boolean(loadedPost(context) && context.pid != null);
  }

  function mediaContextWithBannerSubject(context) {
    if (!loadedPost(context) || !editableBannerPost() || Number(context.tid) !== Number(currentPostContext.tid)) return context;
    const subject = String(currentPostContext.subject || '');
    if (isTopicPost(currentPostContext)) {
      return { ...context, threadSubject: subject, ...(Number(context.pid || 0) === 0 ? { subject } : {}) };
    }
    if (Number(context.pid || 0) === Number(currentPostContext.pid || 0)) return { ...context, subject };
    return context;
  }

  function applyLocalBannerSubject(subject) {
    if (!editableBannerPost()) return;
    const value = String(subject == null ? '' : subject);
    currentPostContext = { ...currentPostContext, subject: value, ...(isTopicPost(currentPostContext) ? { threadSubject: value } : {}) };
    currentMediaContext = mediaContextWithBannerSubject(currentMediaContext);
    appEvents.emit('banner-subject-draft', { context: { tid: currentPostContext.tid, pid: currentPostContext.pid, subject: value, threadSubject: currentPostContext.threadSubject } });
    updateStatusbar();
  }

  function setBannerSubjectWidth(value) {
    const canvas = setBannerSubjectWidth.canvas || (setBannerSubjectWidth.canvas = document.createElement('canvas'));
    const context = canvas.getContext('2d');
    context.font = getComputedStyle(bannerSubjectDisplay).font;
    const contentWidth = context.measureText(String(value || '')).width;
    bannerSubjectControl.style.setProperty('--subject-width', Math.max(150, Math.min(430, Math.ceil(contentWidth + 28))) + 'px');
  }

  function showBannerSubjectDisplay(value) {
    subjectEditing = false;
    const post = loadedPost(currentPostContext);
    const untitledReply = Boolean(post && Number(post.pid) > 0 && !String(post.subject || '').trim());
    bannerSubjectText.textContent = untitledReply ? '无标题' : (value || '未打开版头帖');
    bannerSubjectDisplay.classList.toggle('is-untitled-reply', untitledReply);
    setBannerSubjectWidth(bannerSubjectText.textContent);
    bannerSubjectDisplay.hidden = false;
    bannerSubjectInput.hidden = true;
  }

  function beginBannerSubjectEdit() {
    if (!editableBannerPost() || publishing) return;
    subjectEditing = true;
    subjectEditOriginal = String(currentPostContext.subject || '');
    bannerSubjectInput.value = subjectEditOriginal;
    bannerSubjectDisplay.hidden = true;
    bannerSubjectInput.hidden = false;
    requestAnimationFrame(() => {
      bannerSubjectInput.focus();
      bannerSubjectInput.select();
    });
  }

  function updateBannerSubjectEditor() {
    const editable = editableBannerPost();
    const post = loadedPost(currentPostContext);
    const displayValue = post ? postDisplayName(post) : '未打开版头帖';
    bannerSubjectDisplay.disabled = !editable || publishing;
    bannerSubjectDisplay.setAttribute('aria-disabled', String(!editable || publishing));
    bannerSubjectDisplay.classList.toggle('is-disabled', !editable || publishing);
    if (!subjectEditing) showBannerSubjectDisplay(displayValue);
    const tooltip = !post
      ? '请先打开版头帖'
      : editable
        ? '修改版头帖标题'
        : '当前帖子不能修改标题';
    for (const element of [bannerSubjectDisplay, bannerSubjectInput]) {
      element.title = tooltip;
      element.dataset.tooltipPath = post?.originalUrl || tooltip;
    }
  }

  function commitBannerSubjectEdit() {
    if (!editableBannerPost()) return true;
    const subject = bannerSubjectInput.value.trim();
    if (isTopicPost(currentPostContext) && !subject) {
      bannerSubjectInput.setAttribute('aria-invalid', 'true');
      setStatus('主题标题不能为空', true);
      requestAnimationFrame(() => bannerSubjectInput.focus());
      return false;
    }
    bannerSubjectInput.removeAttribute('aria-invalid');
    const previous = String(currentPostContext.subject || '');
    bannerSubjectInput.value = subject;
    if (subject !== previous) {
      subjectUndoStack.push({ before: previous, after: subject, bodyVersion: bodyHistoryVersion() });
      subjectRedoStack.length = 0;
      subjectEditing = false;
      applyLocalBannerSubject(subject);
      setStatus('标题已修改');
    }
    showBannerSubjectDisplay(subject);
    return true;
  }

  function cancelBannerSubjectEdit() {
    bannerSubjectInput.removeAttribute('aria-invalid');
    bannerSubjectInput.value = subjectEditOriginal;
    showBannerSubjectDisplay(subjectEditOriginal);
    setStatus('已取消标题修改');
  }

  function errorDetailItems() {
    const diagnostics = (currentModel?.diagnostics || []).slice().sort((left, right) => {
      const leftStart = Number.isInteger(left.from) ? left.from : Number.MAX_SAFE_INTEGER;
      const rightStart = Number.isInteger(right.from) ? right.from : Number.MAX_SAFE_INTEGER;
      return leftStart - rightStart || Number(left.line || 0) - Number(right.line || 0);
    });
    return [
      ...(runtimeError ? [{ kind: 'runtime', id: 'runtime', message: runtimeError }] : []),
      ...diagnostics.map((item) => ({ kind: 'diagnostic', ...item }))
    ];
  }

  function renderErrorDetails() {
    if (!errorDetailsList) return;
    const items = errorDetailItems();
    errorDetailsList.innerHTML = items.length ? items.map((item) => {
      if (item.kind === 'runtime') {
        return '<div role="listitem"><button class="error-details-item is-runtime" type="button" data-runtime-error><span>运行时错误</span><strong>' + escapeHtml(item.message) + '</strong></button></div>';
      }
      const line = item.line ? '第 ' + escapeHtml(item.line) + ' 行' : 'BBCode 错误';
      return '<div role="listitem"><button class="error-details-item" type="button" data-error-id="' + escapeHtml(item.id) + '"><span>' + line + '</span><strong>' + escapeHtml(item.message) + '</strong></button></div>';
    }).join('') : '<div class="error-details-empty" role="listitem">当前没有错误</div>';
  }

  function closeErrorDetails(restoreFocus = false) {
    if (!errorDetailsPopover || errorDetailsPopover.hidden) return;
    errorDetailsPopover.hidden = true;
    errorStatus.setAttribute('aria-expanded', 'false');
    if (restoreFocus) errorStatus.focus();
  }

  function toggleErrorDetails() {
    if (!errorDetailsPopover) return;
    const opening = errorDetailsPopover.hidden;
    if (!opening) {
      closeErrorDetails();
      return;
    }
    renderErrorDetails();
    errorDetailsPopover.hidden = false;
    errorStatus.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => errorDetailsList.querySelector('button')?.focus());
  }

  function updateStatusbar() {
    const main = postStatusText(loadedPost(currentPostContext), '版头帖', '版头帖子');
    setStatusbarItem(mainPostStatus, main.text, main.tooltip);
    const media = postStatusText(loadedPost(currentMediaContext), '图片资源帖', '图片资源帖');
    setStatusbarItem(mediaPostStatus, media.text, media.tooltip);
    const banner = loadedPost(currentPostContext);
    changePostButton.setAttribute('aria-label', '打开帖子');
    updateBannerSubjectEditor();
    updatePublishState();
    const diagnostics = currentModel?.diagnostics || [];
    const count = diagnostics.length + (runtimeError ? 1 : 0);
    setStatusbarItem(errorStatus, '错误：' + count, runtimeError || (diagnostics.length ? diagnostics.map((item) => item.message).join('\n') : '当前没有错误'));
    errorStatus.classList.toggle('is-error', count > 0);
    if (!errorDetailsPopover.hidden) renderErrorDetails();
    setStatusbarItem(loginStatus, authenticated ? 'NGA：已登录' : 'NGA：未登录', authenticated ? '单击打开 NGA 网页，可在其中退出登录' : '单击登录 NGA');
    setStatusbarItem(statusMessage, statusText, statusText || '这里显示最近一条操作提示');
    if (statusMessage.dataset.severity !== statusSeverity) statusMessage.dataset.severity = statusSeverity;
  }

  // Every transient note in the app lands here, including the ones the image panel used to print
  // under its address box. Failures stay put until something replaces them, while ordinary progress
  // notes clear themselves so the bar does not keep stale text around.
  function showStatusMessage(message, severity) {
    const text = String(message == null ? '' : message).trim();
    clearTimeout(statusMessageTimer);
    statusText = text;
    statusSeverity = text ? severity : 'info';
    updateStatusbar();
    if (text && severity !== 'error') {
      statusMessageTimer = setTimeout(() => { statusText = ''; statusSeverity = 'info'; updateStatusbar(); }, STATUS_MESSAGE_TIMEOUT_MS);
    }
  }

  function setStatus(message, isError) {
    runtimeError = isError ? String(message || '未知错误') : '';
    showStatusMessage(message, isError ? 'error' : 'info');
  }

  function lockWorkspace() {
    appShell.inert = !authenticated || !postSetupGate.hidden || !topicPinDialog.hidden || !savedPostDialog.hidden || !publishDialog.hidden || !topicToolsDialog.hidden;
    postSetupGate.inert = !savedPostDialog.hidden;
  }

  function savedPostId(index) {
    return 'saved-' + Date.now().toString(36) + '-' + index + '-' + Math.random().toString(36).slice(2, 8);
  }

  function normalizeSavedPost(item, index) {
    if (!item || typeof item !== 'object') return null;
    const title = String(item.title || '').trim().slice(0, 40);
    const bannerUrl = String(item.bannerUrl || '').trim();
    const imageUrl = String(item.imageUrl || '').trim();
    if (!title || !bannerUrl) return null;
    return { id: String(item.id || savedPostId(index)), title, bannerUrl, imageUrl };
  }

  function savedPostTitleKey(item) {
    return String(item && item.title || '').toLocaleLowerCase('zh-Hans-CN');
  }

  function mergeSavedPostsWithDefaults(items) {
    const existing = items.map(normalizeSavedPost).filter(Boolean);
    const fixed = defaultSavedPosts.map(normalizeSavedPost).filter(Boolean);
    const byTitle = new Map(existing.map((item) => [savedPostTitleKey(item), item]));
    const fixedKeys = new Set(fixed.map(savedPostTitleKey));
    return fixed.map((item) => byTitle.get(savedPostTitleKey(item)) || item)
      .concat(existing.filter((item) => !fixedKeys.has(savedPostTitleKey(item))));
  }

  function readSavedPosts() {
    const stored = localStorage.getItem(SAVED_POSTS_STORAGE_KEY);
    if (stored === null) {
      const seeded = defaultSavedPosts.map(normalizeSavedPost).filter(Boolean);
      localStorage.setItem(SAVED_POSTS_STORAGE_KEY, JSON.stringify({ version: SAVED_POSTS_STORAGE_VERSION, items: seeded }));
      return seeded;
    }
    try {
      const parsed = JSON.parse(stored);
      const items = (Array.isArray(parsed?.items) ? parsed.items : []).map(normalizeSavedPost).filter(Boolean);
      if (parsed?.version === SAVED_POSTS_STORAGE_VERSION) return items;
      const migrated = mergeSavedPostsWithDefaults(items);
      localStorage.setItem(SAVED_POSTS_STORAGE_KEY, JSON.stringify({ version: SAVED_POSTS_STORAGE_VERSION, items: migrated }));
      return migrated;
    } catch { return []; }
  }

  function writeSavedPosts() {
    localStorage.setItem(SAVED_POSTS_STORAGE_KEY, JSON.stringify({ version: SAVED_POSTS_STORAGE_VERSION, items: savedPosts }));
  }

  function renderSavedPosts() {
    savedPostsList.innerHTML = savedPosts.map((item) => '<div class="saved-post-item" draggable="true" data-saved-post-id="' + escapeHtml(item.id) + '"><button class="saved-post-select" type="button" title="填入 ' + escapeHtml(item.title) + '">' + escapeHtml(item.title) + '</button><button class="saved-post-edit" type="button" title="编辑" aria-label="编辑 ' + escapeHtml(item.title) + '"><i data-lucide="file-pen-line" aria-hidden="true"></i></button><button class="saved-post-delete" type="button" title="删除" aria-label="删除 ' + escapeHtml(item.title) + '"><i data-lucide="trash-2" aria-hidden="true"></i></button></div>').join('');
    hydrateIcons(savedPostsList);
  }

  function selectSavedPost(item) {
    postSetupBannerUrl.value = item.bannerUrl;
    postSetupImageUrl.value = item.imageUrl;
    autoFilledImageUrl = item.imageUrl;
    for (const which of ['banner', 'image']) {
      postSetupChecks[which].generation += 1;
      postSetupChecks[which].url = '';
      postSetupChecks[which].ok = false;
      postSetupChecks[which].failed = false;
      setPostSetupFieldStatus(which, '', '');
    }
    updatePostSetupSubmitState();
    void inspectPostSetupUrl('banner', { applyDefault: !item.imageUrl });
    if (item.imageUrl) void inspectPostSetupUrl('image');
  }

  function showSavedPostDialog(item) {
    editingSavedPostId = item?.id || '';
    savedPostDialogTitle.textContent = item ? '编辑常用帖子' : '保存常用帖子';
    savedPostTitle.value = item?.title || '';
    savedPostBannerUrl.value = item?.bannerUrl || postSetupFieldUrl('banner');
    savedPostImageUrl.value = item?.imageUrl || postSetupFieldUrl('image');
    delete savedPostImageUrl.dataset.userEdited;
    savedPostError.hidden = true;
    savedPostDialog.hidden = false;
    lockWorkspace();
    requestAnimationFrame(() => { savedPostTitle.focus(); savedPostTitle.select(); });
  }

  function closeSavedPostDialog() {
    savedPostDialog.hidden = true;
    editingSavedPostId = '';
    lockWorkspace();
    savedPostAdd.focus();
  }

  async function submitSavedPost(event) {
    event.preventDefault();
    const title = savedPostTitle.value.trim();
    const bannerUrl = savedPostBannerUrl.value.trim();
    const imageUrl = savedPostImageUrl.value.trim();
    const duplicate = savedPosts.find((item) => item.id !== editingSavedPostId && item.title.localeCompare(title, 'zh-Hans-CN', { sensitivity: 'base' }) === 0);
    const fail = (message, input) => { savedPostError.textContent = message; savedPostError.className = 'post-setup-status is-error'; savedPostError.hidden = false; input?.focus(); };
    if (!title) return fail('请填写标题。', savedPostTitle);
    if (!bannerUrl) return fail('请填写版头帖地址。', savedPostBannerUrl);
    if (duplicate) return fail('已经存在同名的常用帖子。', savedPostTitle);
    savedPostError.textContent = '正在检查帖子地址…';
    savedPostError.className = 'post-setup-status is-busy';
    savedPostError.hidden = false;
    try {
      const banner = await window.bbcodePreview.inspectPost(bannerUrl);
      if (imageUrl) await window.bbcodePreview.inspectImagePost(imageUrl);
      else if (!savedPostImageUrl.dataset.userEdited) {
        const defaultUrl = String(buildBannerModel(banner.content || '').defaultMediaPostUrl || '').trim();
        if (defaultUrl) savedPostImageUrl.value = defaultUrl;
      }
    } catch (error) { return fail(error.message || '无法打开这个帖子，请检查地址和权限。'); }
    const next = { id: editingSavedPostId || savedPostId(savedPosts.length), title, bannerUrl, imageUrl: savedPostImageUrl.value.trim() };
    const index = savedPosts.findIndex((item) => item.id === editingSavedPostId);
    if (index >= 0) savedPosts.splice(index, 1, next); else savedPosts.push(next);
    writeSavedPosts();
    renderSavedPosts();
    closeSavedPostDialog();
  }

  function readLastWorkspace() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LAST_WORKSPACE_STORAGE_KEY) || 'null');
      return parsed && parsed.version === 1 ? { bannerUrl: String(parsed.bannerUrl || ''), imageUrl: String(parsed.imageUrl || '') } : { bannerUrl: '', imageUrl: '' };
    } catch { return { bannerUrl: '', imageUrl: '' }; }
  }

  function updateLastWorkspace(changes) {
    const next = { version: 1, ...readLastWorkspace(), ...changes };
    localStorage.setItem(LAST_WORKSPACE_STORAGE_KEY, JSON.stringify(next));
  }

  function closeTopicPinDialog() {
    if (pinning) return;
    topicPinDialog.hidden = true;
    lockWorkspace();
    setTopicPinButton.focus();
  }

  function openTopicPinDialog() {
    if (!isTopicPost(currentPostContext) || publishing || pinning) return;
    if (document.activeElement === bannerSubjectInput && !commitBannerSubjectEdit()) return;
    topicPinForm.reset();
    topicPinDialog.hidden = false;
    lockWorkspace();
    requestAnimationFrame(() => topicPinForm.querySelector('input[name="level"]:checked')?.focus());
  }

  async function submitTopicPin(event) {
    event.preventDefault();
    if (!isTopicPost(currentPostContext) || pinning) return;
    const form = new FormData(topicPinForm);
    const settings = {
      level: form.get('level'),
      featured: form.get('featured'),
      recommended: form.get('recommended')
    };
    pinning = true;
    topicPinSubmit.disabled = true;
    topicPinCancel.disabled = true;
    updatePublishState();
    setStatus('正在更新置顶设置…');
    showOperationNotice({ busy: true, phase: 'topic-pin', message: '正在更新置顶设置…' });
    try {
      const result = await window.bbcodePreview.setTopicPin(settings);
      pinning = false;
      topicPinDialog.hidden = true;
      lockWorkspace();
      setStatus(result.message || '置顶设置已更新');
      showOperationNotice({ outcome: 'success', phase: 'topic-pin', message: result.message || '置顶设置已更新' });
      setTopicPinButton.focus();
    } catch (error) {
      pinning = false;
      setStatus('置顶设置更新失败：' + error.message, true);
      showOperationNotice({ outcome: 'error', phase: 'topic-pin', message: '置顶设置更新失败：' + error.message });
    } finally {
      topicPinSubmit.disabled = false;
      topicPinCancel.disabled = false;
      updatePublishState();
    }
  }

  function postSetupFieldUrl(which) {
    return (which === 'banner' ? postSetupBannerUrl : postSetupImageUrl).value.trim();
  }

  function closeTopicTools() {
    if (topicToolsSaving) return;
    topicToolsGeneration += 1;
    topicToolsDialog.hidden = true;
    lockWorkspace();
    (topicToolsKind === 'category' ? topicCategoryButton : topicColorButton).focus();
  }

  async function openTopicTools(kind) {
    if (!editableBannerPost() || publishing || pinning || topicToolsSaving || (kind === 'color' && !isTopicPost(currentPostContext))) return;
    if (document.activeElement === bannerSubjectInput && !commitBannerSubjectEdit()) return;
    topicToolsKind = kind;
    topicToolsPostKey = postContextKey(currentPostContext);
    const generation = ++topicToolsGeneration;
    topicToolsForm.reset();
    topicToolsTitle.textContent = kind === 'category' ? '主题分类' : '标题样式';
    topicToolsDescription.textContent = kind === 'category'
      ? '选择分类后会添加到标题前，随发布帖子一起保存。'
      : '立即提交主题样式及精华、推荐值设置，不发布正文。与网页端一致，改变颜色或字体会联动后两项，提交前可自行调整。';
    topicCategoryOptions.replaceChildren();
    topicCategoryOptions.hidden = kind !== 'category';
    topicColorOptions.hidden = kind !== 'color';
    topicColorOptions.querySelectorAll('input,select').forEach((control) => { control.disabled = true; });
    topicToolsSubmit.disabled = true;
    topicToolsReload.hidden = true;
    topicToolsStatus.textContent = kind === 'category' ? '正在读取版面主题分类…' : '正在读取当前标题样式…';
    topicToolsDialog.hidden = false;
    lockWorkspace();
    topicToolsCancel.focus();
    try {
      const result = kind === 'category' ? await window.bbcodePreview.getTopicCategories() : await window.bbcodePreview.getTopicColor();
      if (generation !== topicToolsGeneration || topicToolsDialog.hidden) return;
      if (topicToolsPostKey !== postContextKey(currentPostContext) || Number(result.tid) !== Number(currentPostContext.tid)) throw new Error('当前帖子已变化，请重新打开设置');
      if (kind === 'category') {
        for (const category of result.categories) {
          const label = document.createElement('label');
          const input = document.createElement('input');
          input.type = 'radio'; input.name = 'category'; input.value = category.label;
          input.addEventListener('change', () => { topicToolsSubmit.disabled = false; });
          label.append(input, document.createTextNode(category.label));
          if (category.official) {
            const note = document.createElement('span'); note.className = 'category-note'; note.textContent = '版主指定'; label.append(note);
          }
          topicCategoryOptions.append(label);
        }
        topicToolsStatus.textContent = result.categories.length ? result.board.name + '（fid=' + result.board.fid + '）' : '该版面没有可选的主题分类。';
        topicCategoryOptions.querySelector('input')?.focus();
      } else {
        topicStyleFid = Number(result.fid || 0);
        topicToolsForm.elements.color.value = result.settings.color;
        for (const key of ['bold', 'italic', 'strike']) topicToolsForm.elements[key].checked = result.settings[key];
        topicColorOptions.querySelectorAll('input,select').forEach((control) => { control.disabled = false; });
        topicToolsSubmit.disabled = false;
        topicToolsStatus.textContent = '';
        topicToolsForm.elements.color.focus();
      }
    } catch (error) {
      if (generation !== topicToolsGeneration || topicToolsDialog.hidden) return;
      topicToolsStatus.textContent = '加载失败：' + error.message;
      topicToolsReload.hidden = false;
    }
  }

  async function submitTopicTools(event) {
    event.preventDefault();
    if (topicToolsSubmit.disabled || topicToolsSaving) return;
    if (topicToolsPostKey !== postContextKey(currentPostContext)) { topicToolsStatus.textContent = '当前帖子已变化，请重新打开设置'; return; }
    if (topicToolsKind === 'category') {
      const category = new FormData(topicToolsForm).get('category');
      if (!category) return;
      const previous = String(currentPostContext.subject || '');
      const subject = (category + ' ' + previous).trim();
      if (subject.length > 100) { topicToolsStatus.textContent = '添加分类后标题超过 100 个字符，请先缩短标题。'; return; }
      subjectUndoStack.push({ before: previous, after: subject, bodyVersion: bodyHistoryVersion() });
      subjectRedoStack.length = 0;
      applyLocalBannerSubject(subject);
      showBannerSubjectDisplay(subject);
      updatePublishState();
      closeTopicTools();
      setStatus('主题分类已添加到标题，等待发布');
      return;
    }
    topicToolsSaving = true;
    const form = new FormData(topicToolsForm);
    const settings = { tid: currentPostContext.tid, color: topicToolsForm.elements.color.value, featured: form.get('styleFeatured'), recommended: form.get('styleRecommended') };
    for (const key of ['bold', 'italic', 'strike']) settings[key] = topicToolsForm.elements[key].checked;
    topicToolsSubmit.disabled = true;
    topicToolsCancel.disabled = true;
    topicColorOptions.querySelectorAll('input,select').forEach((control) => { control.disabled = true; });
    topicToolsStatus.textContent = '正在提交标题样式修改…';
    try {
      const result = await window.bbcodePreview.setTopicColor(settings);
      topicToolsSaving = false;
      closeTopicTools();
      setStatus(result.message);
      showOperationNotice({ outcome: 'success', phase: 'topic-color', message: result.message });
    } catch (error) {
      topicToolsStatus.textContent = '标题样式提交失败：' + error.message;
    } finally {
      topicToolsSaving = false;
      topicToolsSubmit.disabled = false;
      topicToolsCancel.disabled = false;
      topicColorOptions.querySelectorAll('input,select').forEach((control) => { control.disabled = false; });
      updatePublishState();
    }
  }

  function setPostSetupFieldStatus(which, kind, text) {
    const node = which === 'banner' ? postSetupBannerStatus : postSetupImageStatus;
    const message = String(text || '').trim();
    node.hidden = !message;
    node.replaceChildren();
    if (kind === 'ok' && message) {
      const check = document.createElement('span');
      check.className = 'post-setup-check';
      check.setAttribute('aria-hidden', 'true');
      check.textContent = '✓';
      node.append(check, document.createTextNode(message));
      node.setAttribute('aria-label', '链接有效：' + message);
    } else {
      node.textContent = message;
      node.removeAttribute('aria-label');
    }
    node.classList.toggle('is-busy', kind === 'busy');
    node.classList.toggle('is-ok', kind === 'ok');
    node.classList.toggle('is-error', kind === 'error');
  }

  function updatePostSetupSubmitState() {
    const bannerUrl = postSetupFieldUrl('banner');
    const imageUrl = postSetupFieldUrl('image');
    const bannerFailed = postSetupChecks.banner.failed && postSetupChecks.banner.url === bannerUrl;
    const imageFailed = Boolean(imageUrl) && postSetupChecks.image.failed && postSetupChecks.image.url === imageUrl;
    postSetupSubmit.disabled = !bannerUrl || bannerFailed || imageFailed;
  }

  function resetPostSetupForm() {
    clearTimeout(postSetupInspectTimers.banner);
    clearTimeout(postSetupInspectTimers.image);
    postSetupInspectTimers.banner = 0;
    postSetupInspectTimers.image = 0;
    postSetupBannerUrl.value = '';
    postSetupImageUrl.value = '';
    autoFilledImageUrl = '';
    postSetupChecks.banner = { generation: postSetupChecks.banner.generation + 1, url: '', ok: false, failed: false };
    postSetupChecks.image = { generation: postSetupChecks.image.generation + 1, url: '', ok: false, failed: false };
    setPostSetupFieldStatus('banner', '', '');
    setPostSetupFieldStatus('image', '', '');
    postSetupSubmit.disabled = true;
  }

  function updatePostSetupMode() {
    postSetupTitle.textContent = '打开帖子';
    postSetupSubmit.textContent = '打开帖子';
  }

  function hidePostSetup() {
    postSetupGate.hidden = true;
    resetPostSetupForm();
    lockWorkspace();
  }

  function showPostSetupIfNeeded() {
    if (!authenticated || loadedPost(currentPostContext)) {
      hidePostSetup();
      return;
    }
    const alreadyOpen = !postSetupGate.hidden;
    postSetupGate.hidden = false;
    lockWorkspace();
    if (alreadyOpen) return;
    resetPostSetupForm();
    updatePostSetupMode();
    postSetupCancel.hidden = true;
  }

  // The centred banner title, the status-bar post entries, and the image-resource empty state all
  // open the same dialog. Unlike the first-run gate it stays available while a post is already
  // loaded, and the current addresses are carried in so the user can switch or refine them without
  // retyping everything.
  function openPostSetup() {
    if (!authenticated) return;
    if (document.activeElement === bannerSubjectInput && !commitBannerSubjectEdit()) return;
    if (!postSetupGate.hidden) {
      return;
    }
    postSetupGate.hidden = false;
    lockWorkspace();
    resetPostSetupForm();
    updatePostSetupMode();
    const bannerUrl = currentPostContext?.requestedUrl || currentPostContext?.originalUrl || '';
    const imageUrl = currentMediaContext?.requestedUrl || currentMediaContext?.originalUrl || '';
    if (bannerUrl) {
      postSetupBannerUrl.value = bannerUrl;
      postSetupChecks.banner.url = bannerUrl;
      postSetupChecks.banner.ok = false;
      postSetupChecks.banner.failed = false;
    }
    if (imageUrl) {
      postSetupImageUrl.value = imageUrl;
      postSetupChecks.image.url = imageUrl;
      postSetupChecks.image.ok = false;
      postSetupChecks.image.failed = false;
      autoFilledImageUrl = imageUrl;
    }
    postSetupCancel.hidden = false;
    updatePostSetupSubmitState();
  }

  function applyDefaultImagePostFromBanner(content) {
    const defaultUrl = String(buildBannerModel(content || '').defaultMediaPostUrl || '').trim();
    const current = postSetupFieldUrl('image');
    const userOwned = current && current !== autoFilledImageUrl;
    if (userOwned) return;
    if (!defaultUrl) {
      if (current && current === autoFilledImageUrl) {
        postSetupImageUrl.value = '';
        autoFilledImageUrl = '';
        postSetupChecks.image.generation += 1;
        postSetupChecks.image.url = '';
        postSetupChecks.image.ok = false;
        postSetupChecks.image.failed = false;
        setPostSetupFieldStatus('image', '', '');
        updatePostSetupSubmitState();
      }
      return;
    }
    if (current === defaultUrl && postSetupChecks.image.ok) return;
    postSetupImageUrl.value = defaultUrl;
    autoFilledImageUrl = defaultUrl;
    inspectPostSetupUrl('image', { filledFromBanner: true });
  }

  async function inspectPostSetupUrl(which, options = {}) {
    clearTimeout(postSetupInspectTimers[which]);
    postSetupInspectTimers[which] = 0;
    const url = postSetupFieldUrl(which);
    if (!url) {
      postSetupChecks[which].generation += 1;
      postSetupChecks[which].url = '';
      postSetupChecks[which].ok = false;
      postSetupChecks[which].failed = false;
      if (which === 'banner') setPostSetupFieldStatus('banner', 'error', '请填写版头帖地址。');
      else setPostSetupFieldStatus('image', '', '');
      updatePostSetupSubmitState();
      return;
    }
    if (!options.force && postSetupChecks[which].ok && postSetupChecks[which].url === url) return;
    const gen = ++postSetupChecks[which].generation;
    postSetupChecks[which].ok = false;
    postSetupChecks[which].failed = false;
    postSetupChecks[which].url = url;
    setPostSetupFieldStatus(which, 'busy', options.filledFromBanner ? '已按版头帖填入，正在检查这个帖子…' : '正在检查这个帖子…');
    updatePostSetupSubmitState();
    try {
      const result = await (which === 'image' ? window.bbcodePreview.inspectImagePost(url) : window.bbcodePreview.inspectPost(url));
      if (gen !== postSetupChecks[which].generation) return;
      postSetupChecks[which].ok = true;
      postSetupChecks[which].failed = false;
      const name = result.subject || '未命名主题';
      setPostSetupFieldStatus(which, 'ok', name + (options.filledFromBanner ? '（默认图片帖）' : ''));
      if (which === 'banner' && options.applyDefault) applyDefaultImagePostFromBanner(result.content);
    } catch (error) {
      if (gen !== postSetupChecks[which].generation) return;
      postSetupChecks[which].ok = false;
      postSetupChecks[which].failed = true;
      setPostSetupFieldStatus(which, 'error', error.message || '无法打开这个帖子，请检查地址和权限');
    }
    updatePostSetupSubmitState();
  }

  function schedulePostSetupInspect(which) {
    const url = postSetupFieldUrl(which);
    if (url !== postSetupChecks[which].url) {
      postSetupChecks[which].generation += 1;
      postSetupChecks[which].ok = false;
      postSetupChecks[which].failed = false;
      postSetupChecks[which].url = '';
      if (which === 'banner' && autoFilledImageUrl && postSetupFieldUrl('image') === autoFilledImageUrl) {
        postSetupImageUrl.value = '';
        autoFilledImageUrl = '';
        postSetupChecks.image.generation += 1;
        postSetupChecks.image.ok = false;
        postSetupChecks.image.failed = false;
        postSetupChecks.image.url = '';
        setPostSetupFieldStatus('image', '', '');
      }
    }
    updatePostSetupSubmitState();
    clearTimeout(postSetupInspectTimers[which]);
    const gen = postSetupChecks[which].generation;
    postSetupInspectTimers[which] = setTimeout(() => {
      if (gen !== postSetupChecks[which].generation) return;
      inspectPostSetupUrl(which, which === 'banner' ? { applyDefault: true } : undefined);
    }, POST_SETUP_INSPECT_DELAY_MS);
  }

  function requestMediaPostLoad(postUrl) {
    return new Promise((resolve) => {
      appEvents.emit('default-media-post', { postUrl, resolve });
    });
  }

  function showPostSetupWithAddresses(workspace) {
    postSetupGate.hidden = false;
    resetPostSetupForm();
    updatePostSetupMode();
    postSetupBannerUrl.value = workspace.bannerUrl || '';
    postSetupImageUrl.value = workspace.imageUrl || '';
    postSetupCancel.hidden = false;
    updatePostSetupSubmitState();
    lockWorkspace();
  }

  async function restoreLastWorkspace() {
    const generation = ++authRestoreGeneration;
    const workspace = readLastWorkspace();
    if (!workspace.bannerUrl) { authRestoreInProgress = false; showPostSetupIfNeeded(); return; }
    authRestoreInProgress = true;
    postSetupGate.hidden = true;
    lockWorkspace();
    setStatus('正在恢复上次编辑的帖子…');
    showOperationNotice({ busy: true, phase: 'restore-workspace', message: '正在恢复上次编辑的帖子…' });
    let bannerImportResult;
    try {
      bannerImportResult = await importBannerPost(workspace.bannerUrl);
    } catch (error) {
      if (generation !== authRestoreGeneration || !authenticated) return;
      setStatus('恢复版头帖失败：' + (error.message || '请检查地址后重试'), true);
      authRestoreInProgress = false;
      showPostSetupWithAddresses(workspace);
      return;
    }
    if (generation !== authRestoreGeneration || !authenticated) return;
    if (workspace.imageUrl) {
      const result = await requestMediaPostLoad(workspace.imageUrl);
      if (!result?.ok) setStatus('恢复图片资源帖失败：' + (result?.error || '请稍后重试'), true);
    }
    if (bannerImportResult?.previewError) setStatus(bannerImportResult.previewError, true);
    authRestoreInProgress = false;
  }

  function setAuthenticated(next, reason = '') {
    const signedOut = authenticated && !next;
    const becameAuthenticated = !authenticated && next;
    authenticated = Boolean(next);
    loginGate.hidden = authenticated;
    // Signing out invalidates the loaded posts in the main process, so the bar must stop naming
    // posts the app can no longer touch.
    if (signedOut) {
      authRestoreGeneration += 1;
      authRestoreInProgress = false;
      currentPostContext = null;
      publishedContent = '';
      publishedSubject = '';
      currentMediaContext = null;
      resetWorkspaceHistory();
      appEvents.emit('media-reset');
    }
    if (authenticated && becameAuthenticated) void restoreLastWorkspace();
    else if (authenticated && !authRestoreInProgress) showPostSetupIfNeeded();
    else hidePostSetup();
    lockWorkspace();
    updateStatusbar();
    if (reason) setStatus(reason);
  }

  function showAuthChecking() {
    authenticated = false;
    postSetupGate.hidden = true;
    loginGate.hidden = false;
    loginGate.classList.add('is-checking');
    loginGate.setAttribute('aria-busy', 'true');
    loginGateTitle.textContent = '正在检查 NGA 登录状态';
    loginGateMessage.textContent = '正在向 NGA 验证当前登录状态，请稍候…';
    loginGateButton.hidden = true;
    lockWorkspace();
    updateStatusbar();
  }

  function finishAuthChecking() {
    loginGate.classList.remove('is-checking');
    loginGate.removeAttribute('aria-busy');
    loginGateTitle.textContent = '需要登录 NGA';
    loginGateMessage.innerHTML = '登录后才能使用版头编辑、预览和图片管理功能。<br>单击下面的按钮会打开 NGA 网页，登录完成后关闭网页即可。';
    loginGateButton.hidden = false;
  }

  async function init() {
    if (!window.__NGA_INITIAL_AUTH_RESULT) showAuthChecking();
    const authPromise = window.__NGA_INITIAL_AUTH_PROMISE || refreshAuthStatus();
    initMainResize();
    initWorkbenchResize();
    initResourceHoverPreview();
    initResourceTooltip();
    initImageSlotDrop();
    initFileDropGuard();
    initResourceContextMenu();
    initResourceEditing();
    initResourceSorting();
    initEditorTabs();
    initBbcodeUndoRouting();
    initEditContextMenus();
    hydrateIcons(document);
    const auth = await authPromise;
    window.bbcodePreview.onMediaContent(function (context) {
      const content = typeof context === 'string' ? context : context?.content;
      if (!content) return;
      // Compare with the published baseline, not the live editor text. A title-only image save
      // must not erase an unrelated, still-unpublished banner body draft from the same post.
      const bodyChanged = content !== publishedContent;
      const subjectCommitted = Boolean(context && typeof context === 'object' && context.subjectCommitted);
      const draftSubject = !subjectCommitted && editableBannerPost() ? currentPostContext.subject : undefined;
      currentPostContext = currentPostContext ? { ...currentPostContext, ...(typeof context === 'object' ? context : {}), content } : currentPostContext;
      if (draftSubject !== undefined && currentPostContext) currentPostContext = { ...currentPostContext, subject: draftSubject, ...(isTopicPost(currentPostContext) ? { threadSubject: draftSubject } : {}) };
      if (subjectCommitted && currentPostContext) publishedSubject = String(currentPostContext.subject || '');
      publishedContent = content;
      if (bodyChanged) {
        setSourceValue(content);
        resetWorkspaceHistory();
      } else if (subjectCommitted) {
        subjectUndoStack.length = 0;
        subjectRedoStack.length = 0;
      }
      updateStatusbar();
      renderImmediately();
    });
    window.__NGA_REMOTE_ATTACH_BASE = ATTACH_BASE;
    if (window.commonui) {
      window.commonui.getAttachBase = function () { return ATTACH_BASE; };
    }
    updateResourceList('');
    window.bbcodePreview.onAuthState((state) => setAuthenticated(state?.loggedIn, state?.loggedIn ? '登录成功，可以开始编辑' : '请先登录 NGA'));
    window.bbcodePreview.onLoginSuccess(() => setAuthenticated(true, '登录成功，可以关闭登录窗口'));
    appEvents.on('media-post-state', (detail) => {
      currentMediaContext = mediaContextWithBannerSubject(detail?.context || null);
      if (currentMediaContext) updateLastWorkspace({ imageUrl: currentMediaContext.requestedUrl || currentMediaContext.originalUrl || '' });
      updateStatusbar();
    });
    appEvents.on('media-subject-saved', (detail) => {
      const context = loadedPost(detail?.context);
      if (!context || !currentPostContext || Number(context.tid) !== Number(currentPostContext.tid)) return;
      let subjectWasSaved = false;
      if (Number(context.pid || 0) === 0) {
        currentPostContext = { ...currentPostContext, threadSubject: context.subject, ...(isTopicPost(currentPostContext) ? { subject: context.subject } : {}) };
        subjectWasSaved = isTopicPost(currentPostContext);
      } else if (Number(context.pid) === Number(currentPostContext.pid)) {
        currentPostContext = { ...currentPostContext, subject: context.subject };
        subjectWasSaved = true;
      }
      if (subjectWasSaved) {
        publishedSubject = String(currentPostContext.subject || '');
        subjectUndoStack.length = 0;
        subjectRedoStack.length = 0;
      }
      currentMediaContext = mediaContextWithBannerSubject(currentMediaContext);
      updateStatusbar();
    });
    // The image panel and any other component report through here rather than printing their own
    // status line, so all feedback shows up in one place.
    appEvents.on('status', (detail) => setStatus(detail?.message, detail?.error));
    appEvents.on('operation-notice', (detail) => showOperationNotice(detail || {}));
    appEvents.on('open-post-setup', openPostSetup);
    mainPostStatus.addEventListener('click', openPostSetup);
    mediaPostStatus.addEventListener('click', openPostSetup);
    changePostButton.addEventListener('click', openPostSetup);
    exportPostButton.addEventListener('click', exportCurrentPost);
    openBannerExternalButton.addEventListener('click', () => { if (currentPostContext?.originalUrl) void window.bbcodePreview.openExternal(currentPostContext.originalUrl); });
    bannerSubjectDisplay.addEventListener('click', beginBannerSubjectEdit);
    bannerSubjectInput.addEventListener('input', () => {
      bannerSubjectInput.removeAttribute('aria-invalid');
    });
    bannerSubjectInput.addEventListener('blur', () => commitBannerSubjectEdit());
    bannerSubjectInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); commitBannerSubjectEdit(); }
      else if (event.key === 'Escape') { event.preventDefault(); cancelBannerSubjectEdit(); }
    });
    setTopicPinButton.addEventListener('click', openTopicPinDialog);
    topicCategoryButton.addEventListener('click', () => openTopicTools('category'));
    topicColorButton.addEventListener('click', () => openTopicTools('color'));
    topicToolsForm.addEventListener('submit', submitTopicTools);
    topicColorOptions.addEventListener('change', (event) => {
      if (!['color', 'bold', 'italic', 'strike'].includes(event.target.name)) return;
      const hasStyle = topicToolsForm.elements.color.value || ['bold', 'italic', 'strike'].some((key) => topicToolsForm.elements[key].checked);
      // Mirror adminui.colortopic: style changes outside fid=10 add featured/recommended;
      // removing all styling (or changing it in fid=10) selects removal. Users can override.
      const choice = hasStyle && topicStyleFid !== 10 ? 'add' : 'remove';
      topicToolsForm.elements.styleFeatured.value = choice;
      topicToolsForm.elements.styleRecommended.value = choice;
    });
    topicToolsCancel.addEventListener('click', closeTopicTools);
    topicToolsReload.addEventListener('click', () => openTopicTools(topicToolsKind));
    topicToolsDialog.addEventListener('pointerdown', (event) => { if (event.target === topicToolsDialog) closeTopicTools(); });
    topicPinForm.addEventListener('submit', submitTopicPin);
    topicPinCancel.addEventListener('click', closeTopicPinDialog);
    topicPinDialog.addEventListener('pointerdown', (event) => { if (event.target === topicPinDialog) closeTopicPinDialog(); });
    postSetupCancel.addEventListener('click', hidePostSetup);
    loginStatus.addEventListener('click', openLogin);
    loginGateButton.addEventListener('click', openLogin);
    postSetupForm.addEventListener('submit', submitPostSetup);
    postSetupBannerUrl.addEventListener('input', () => schedulePostSetupInspect('banner'));
    postSetupImageUrl.addEventListener('input', () => schedulePostSetupInspect('image'));
    postSetupBannerUrl.addEventListener('blur', () => inspectPostSetupUrl('banner', { applyDefault: true }));
    postSetupImageUrl.addEventListener('blur', () => inspectPostSetupUrl('image'));
    savedPostAdd.addEventListener('click', () => showSavedPostDialog());
    savedPostCancel.addEventListener('click', closeSavedPostDialog);
    savedPostDialog.addEventListener('pointerdown', (event) => { if (event.target === savedPostDialog) closeSavedPostDialog(); });
    savedPostForm.addEventListener('submit', submitSavedPost);
    savedPostImageUrl.addEventListener('input', () => { savedPostImageUrl.dataset.userEdited = 'true'; });
    savedPostBannerUrl.addEventListener('blur', async () => {
      if (!savedPostBannerUrl.value.trim() || savedPostImageUrl.dataset.userEdited) return;
      try {
        const inspected = await window.bbcodePreview.inspectPost(savedPostBannerUrl.value.trim());
        const defaultUrl = String(buildBannerModel(inspected.content || '').defaultMediaPostUrl || '').trim();
        if (defaultUrl && !savedPostImageUrl.dataset.userEdited) savedPostImageUrl.value = defaultUrl;
      } catch {}
    });
    savedPostsList.addEventListener('click', (event) => {
      const row = event.target.closest('[data-saved-post-id]');
      if (!row) return;
      const item = savedPosts.find((candidate) => candidate.id === row.dataset.savedPostId);
      if (!item) return;
      if (event.target.closest('.saved-post-delete')) {
        if (!confirm('确定删除常用帖子“' + item.title + '”吗？')) return;
        savedPosts = savedPosts.filter((candidate) => candidate.id !== item.id); writeSavedPosts(); renderSavedPosts();
      } else if (event.target.closest('.saved-post-edit')) showSavedPostDialog(item);
      else selectSavedPost(item);
    });
    let draggedSavedPostId = '';
    savedPostsList.addEventListener('dragstart', (event) => { draggedSavedPostId = event.target.closest('[data-saved-post-id]')?.dataset.savedPostId || ''; });
    savedPostsList.addEventListener('dragover', (event) => { if (draggedSavedPostId && event.target.closest('[data-saved-post-id]')) event.preventDefault(); });
    savedPostsList.addEventListener('drop', (event) => {
      const targetId = event.target.closest('[data-saved-post-id]')?.dataset.savedPostId;
      if (!draggedSavedPostId || !targetId || draggedSavedPostId === targetId) return;
      event.preventDefault();
      const from = savedPosts.findIndex((item) => item.id === draggedSavedPostId), to = savedPosts.findIndex((item) => item.id === targetId);
      if (from < 0 || to < 0) return;
      const [moved] = savedPosts.splice(from, 1); savedPosts.splice(to, 0, moved); writeSavedPosts(); renderSavedPosts();
    });
    renderSavedPosts();
    errorStatus.addEventListener('click', toggleErrorDetails);
    errorDetailsClose.addEventListener('click', () => closeErrorDetails(true));
    errorDetailsList.addEventListener('click', (event) => {
      const runtimeItem = event.target.closest('[data-runtime-error]');
      if (runtimeItem) { closeErrorDetails(); return; }
      const errorButton = event.target.closest('[data-error-id]');
      if (!errorButton) return;
      const issue = currentModel?.diagnostics.find((item) => item.id === errorButton.dataset.errorId);
      closeErrorDetails();
      advancedModeTab.click();
      if (issue && Number.isInteger(issue.from) && Number.isInteger(issue.to)) locateCodeRange(issue.from, issue.to);
      else resourceList.querySelector('.resource-error')?.focus();
    });
    document.addEventListener('pointerdown', (event) => {
      if (!errorDetailsPopover.hidden && !errorDetailsPopover.contains(event.target) && !errorStatus.contains(event.target)) closeErrorDetails();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !errorDetailsPopover.hidden) { event.preventDefault(); closeErrorDetails(true); }
      else if (event.key === 'Escape' && !savedPostDialog.hidden) { event.preventDefault(); closeSavedPostDialog(); }
      else if (event.key === 'Escape' && !topicPinDialog.hidden && !pinning) { event.preventDefault(); closeTopicPinDialog(); }
      else if (event.key === 'Escape' && !topicToolsDialog.hidden) { event.preventDefault(); closeTopicTools(); }
    });
    window.bbcodePreview.onMenuAction((action) => {
      if (action === 'setup-posts') openPostSetup();
      else if (action === 'publish') savePostButton.click();
      else if (action === 'export-post') exportPostButton.click();
      else if (action === 'reimport') reimportPostButton.click();
      else if (action === 'reload-media') appEvents.emit('refresh-media-post');
      else if (action === 'set-topic-pin') setTopicPinButton.click();
      else if (action === 'mode-simple') simpleModeTab.click();
      else if (action === 'mode-advanced') advancedModeTab.click();
      else if (action === 'mode-code') codeModeTab.click();
      else if (action === 'editor-undo') void restoreWorkspaceHistory('undo');
      else if (action === 'editor-redo') void restoreWorkspaceHistory('redo');
      else if (action === 'editor-cut' || action === 'editor-copy' || action === 'editor-paste' || action === 'editor-select-all') void runEditorContextAction(action);
      else if (action === 'create-media-floor') appEvents.emit('create-media-floor');
    });
    // startup-gate loads image-manager.js after this bundle. Keep the one bootstrap overlay in
    // place until that script is installed too, then reveal a fully interactive destination.
    window.__NGA_FINISH_BOOTSTRAP = (initialAuth = auth) => {
      if (window.__NGA_APP_READY) return;
      finishAuthChecking();
      setAuthenticated(initialAuth.loggedIn);
      if (initialAuth.loggedIn && !authRestoreInProgress) setStatus('准备就绪');
      window.__NGA_APP_READY = true;
    };
  }

  function initEditorTabs() {
    const tabs = [simpleModeTab, advancedModeTab, codeModeTab];
    function activate(tab) {
      const codeActive = tab === codeModeTab, simpleActive = tab === simpleModeTab;
      tabs.forEach(function (candidate) { const active = candidate === tab; candidate.classList.toggle('is-active', active); candidate.setAttribute('aria-selected', String(active)); });
      codeModePanel.hidden = !codeActive;
      simpleModePanel.hidden = !simpleActive;
      advancedModePanel.hidden = codeActive || simpleActive;
      resourceTools.hidden = codeActive || simpleActive;
      workbenchPane.classList.toggle('is-code-mode', codeActive);
      if (simpleActive && simpleNeedsRender) rebuildSimpleMode();
      if (!simpleActive && !codeActive && advancedNeedsRender) rebuildResourceTree();
      if (codeActive) {
        void ensureEditor().then(function (activeEditor) {
          requestAnimationFrame(function () { activeEditor.layout(); activeEditor.focus(); });
        }).catch(function (error) { setStatus(error.message, true); });
      }
    }
    tabs.forEach(function (tab, index) {
      tab.addEventListener('click', function () { activate(tab); });
      tab.addEventListener('keydown', function (event) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault(); const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; next.focus(); activate(next);
      });
    });
  }

  async function refreshAuthStatus() {
    try {
      const result = await window.bbcodePreview.authStatus();
      return result;
    } catch (error) {
      setStatus('登录状态检查失败：' + error.message, true);
      return { loggedIn: false };
    }
  }

  async function openLogin() {
    setStatus('正在打开 NGA 登录窗口...');
    try {
      const loggedIn = await window.bbcodePreview.openLogin();
      setStatus(loggedIn ? '登录成功' : '登录窗口已关闭，未检测到登录态', !loggedIn);
    } catch (error) {
      setStatus('登录失败：' + error.message, true);
    }
  }

  function hasUnpublishedEdits() {
    if (!currentPostContext) return false;
    return getSourceText() !== publishedContent || String(currentPostContext.subject || '') !== publishedSubject;
  }

  // Publish is only meaningful when there is a loaded post and the editor text actually differs
  // from what was imported. Re-import stays available as the way back to the authoritative source.
  function updatePublishState() {
    const unpublished = hasUnpublishedEdits();
    savePostButton.disabled = publishing || !currentPostContext;
    reimportPostButton.disabled = publishing || !currentPostContext;
    exportPostButton.disabled = !currentPostContext;
    openBannerExternalButton.disabled = !currentPostContext?.originalUrl;
    setTopicPinButton.disabled = publishing || pinning || !isTopicPost(currentPostContext);
    setTopicPinButton.title = currentPostContext && !isTopicPost(currentPostContext) ? '回复帖不能设置置顶' : '设置置顶';
    topicCategoryButton.disabled = publishing || pinning || !editableBannerPost();
    topicColorButton.disabled = publishing || pinning || !isTopicPost(currentPostContext);
    topicColorButton.title = currentPostContext && !isTopicPost(currentPostContext) ? '回复帖不能设置主题标题样式' : '标题样式';
    unpublishedStatus.textContent = '待发布修改：' + (unpublished ? '有' : '无');
    unpublishedStatus.classList.toggle('has-changes', unpublished);
  }

  // Importing an empty address unloads the workspace: pending image-post saves are flushed, the
  // editor's unpublished text is intentionally discarded, and every panel returns to its
  // freshly-launched state.
  async function unloadWorkspace() {
    if (hasUnpublishedEdits() && !confirm('编辑器里有还没发布的改动，关闭后会丢失。确定继续吗？')) return;
    setStatus('正在关闭帖子…');
    try {
      await window.bbcodePreview.unloadPost();
    } catch (error) {
      setStatus('关闭帖子失败：' + error.message, true);
      return;
    }
    cancelPendingUpdates();
    currentPostContext = null;
    publishedContent = '';
    publishedSubject = '';
    currentMediaContext = null;
    selectedResourceId = '';
    // Sticky, so leaving it set would stop a re-import of the same post from reloading the gallery.
    appliedDefaultMediaPostUrl = '';
    postUrlInput.value = '';
    setSourceValue('');
    resetWorkspaceHistory();
    renderImmediately();
    appEvents.emit('media-reset');
    updateLastWorkspace({ bannerUrl: '', imageUrl: '' });
    setStatus('已关闭帖子');
  }

  async function importBannerPost(postUrl) {
    setStatus('正在打开帖子…');
    const result = await window.bbcodePreview.loadPost(postUrl);
    const previewResult = await applyBannerPostContext(result.context, postUrl, { announceOpen: true });
    return { ...result, previewError: previewResult?.error || '' };
  }

  async function applyBannerPostContext(context, postUrl, { announceOpen = false } = {}) {
    const previousPostKey = postContextKey(currentPostContext);
    currentPostContext = context;
    const switchedPost = previousPostKey !== postContextKey(currentPostContext);
    postUrlInput.value = String(postUrl || context.requestedUrl || context.originalUrl || '');
    updateLastWorkspace({ bannerUrl: postUrlInput.value });
    publishedContent = currentPostContext.content || '';
    publishedSubject = String(currentPostContext.subject || '');
    appEvents.emit('banner-subject-saved', { context: { tid: currentPostContext.tid, pid: currentPostContext.pid, subject: currentPostContext.subject, threadSubject: currentPostContext.threadSubject } });
    updateStatusbar();
    setSourceValue(currentPostContext.content || '');
    resetWorkspaceHistory();
    if (announceOpen) {
      const openedMessage = '已打开版头帖：' + postDisplayName(currentPostContext);
      setStatus(openedMessage);
      showOperationNotice({ outcome: 'success', phase: 'load-banner', message: openedMessage });
    }
    return renderImmediately(undefined, { clearPreviousPreviewOnFailure: switchedPost });
  }

  function postContextKey(context) {
    if (!context || context.tid == null) return '';
    return String(context.tid) + ':' + String(context.pid || 0);
  }

  async function exportCurrentPost() {
    if (!currentPostContext) return;
    try {
      const result = await window.bbcodePreview.exportPost({ content: getSourceText(), subject: currentPostContext.subject, tid: currentPostContext.tid, pid: currentPostContext.pid });
      if (result?.exported) setStatus('帖子代码已导出');
    } catch (error) { setStatus('导出失败：' + (error.message || '无法写入文件'), true); }
  }

  async function loadPostFromUrl() {
    const postUrl = postUrlInput.value.trim();
    if (!postUrl) {
      if (!currentPostContext && !currentMediaContext) {
        setStatus('请输入帖子链接', true);
        return;
      }
      await unloadWorkspace();
      return;
    }
    try {
      await importBannerPost(postUrl);
    } catch (error) {
      setStatus('打开帖子失败：' + error.message, true);
    }
  }

  async function submitPostSetup(event) {
    event.preventDefault();
    const bannerUrl = postSetupFieldUrl('banner');
    if (!bannerUrl) {
      setPostSetupFieldStatus('banner', 'error', '请填写版头帖地址。');
      postSetupBannerUrl.focus();
      updatePostSetupSubmitState();
      return;
    }
    postSetupSubmit.disabled = true;
    await inspectPostSetupUrl('banner');
    if (!postSetupChecks.banner.ok || postSetupChecks.banner.url !== postSetupFieldUrl('banner')) {
      postSetupBannerUrl.focus();
      updatePostSetupSubmitState();
      return;
    }
    const nextImageUrl = postSetupFieldUrl('image');
    if (nextImageUrl) await inspectPostSetupUrl('image');
    if (nextImageUrl && (!postSetupChecks.image.ok || postSetupChecks.image.url !== nextImageUrl)) {
      postSetupImageUrl.focus();
      updatePostSetupSubmitState();
      return;
    }
    let bannerImportResult;
    try {
      postUrlInput.value = bannerUrl;
      bannerImportResult = await importBannerPost(bannerUrl);
    } catch (error) {
      setPostSetupFieldStatus('banner', 'error', '无法打开这个版头帖：' + (error.message || '请检查地址后重试'));
      postSetupChecks.banner.ok = false;
      postSetupChecks.banner.failed = true;
      postSetupBannerUrl.focus();
      updatePostSetupSubmitState();
      return;
    }
    hidePostSetup();
    if (nextImageUrl) {
      const imageInput = document.getElementById('imagePostUrl');
      if (imageInput) imageInput.value = nextImageUrl;
      appliedDefaultMediaPostUrl = nextImageUrl;
      await requestMediaPostLoad(nextImageUrl);
    } else if (loadedPost(currentMediaContext)) {
      // Clearing the optional image-post address while one is loaded detaches it.
      try {
        await window.bbcodePreview.unloadMediaPost();
        currentMediaContext = null;
        updateLastWorkspace({ imageUrl: '' });
        appEvents.emit('media-reset');
        setStatus('已关闭图片资源帖');
      } catch (error) {
        setStatus('关闭图片资源帖失败：' + (error.message || '请重试'), true);
      }
    } else updateLastWorkspace({ imageUrl: '' });
    if (bannerImportResult?.previewError) setStatus(bannerImportResult.previewError, true);
  }

  function closePublishDialog() {
    if (publishing) return;
    publishDialog.hidden = true;
    lockWorkspace();
    savePostButton.focus();
  }

  function updatePublishDialog() {
    const creating = publishForm.elements.publishMode.value === 'new';
    for (const input of publishForm.querySelectorAll('input')) input.disabled = publishing;
    publishSubmit.textContent = creating ? '发布为新主题' : '发布修改';
    publishSubmit.disabled = publishing || (creating ? !publishBoardReady : !hasUnpublishedEdits());
  }

  async function openPublishDialog() {
    if (!currentPostContext || publishing) return;
    if (document.activeElement === bannerSubjectInput && !commitBannerSubjectEdit()) return;
    publishForm.reset();
    publishBoardReady = false;
    publishStatus.textContent = hasUnpublishedEdits() ? '' : '当前帖子没有待发布修改，可选择发布为新主题。';
    document.getElementById('publishBoard').textContent = '正在读取版面信息…';
    publishDialog.hidden = false;
    lockWorkspace();
    updatePublishDialog();
    publishForm.querySelector('input:checked').focus();
    const context = currentPostContext;
    try {
      const board = await window.bbcodePreview.getPublishBoard();
      if (publishDialog.hidden || context !== currentPostContext) return;
      publishBoardReady = true;
      document.getElementById('publishBoard').textContent = board.stid
        ? '发布到 ' + board.name + ' / ' + board.collectionName + '（fid=' + board.fid + '，stid=' + board.stid + '）'
        : '发布到 ' + board.name + '（fid=' + board.fid + '）';
    } catch (error) {
      document.getElementById('publishBoard').textContent = '版面读取失败：' + error.message;
    }
    updatePublishDialog();
  }

  async function submitPublish(event) {
    event.preventDefault();
    if (publishing) return;
    if (publishForm.elements.publishMode.value !== 'new') {
      closePublishDialog();
      return saveCurrentPost();
    }
    if (!publishBoardReady) return;
    const subject = String(currentPostContext.subject || '').trim();
    if (!subject || subject.length > 100) {
      publishStatus.textContent = '请先在主界面设置非空标题，标题不能超过 100 个字符。';
      return;
    }
    publishing = true;
    publishCancel.disabled = true;
    updatePublishState();
    updatePublishDialog();
    publishStatus.textContent = '正在发布新主题…';
    showOperationNotice({ busy: true, phase: 'publish', message: '正在发布新主题…' });
    try {
      const result = await window.bbcodePreview.publishNewTopic(getSourceText(), subject);
      publishDialog.hidden = true;
      let message = result.message;
      if (result.switched && result.context) {
        try {
          const preview = await applyBannerPostContext(result.context, result.redirectUrl);
          if (preview?.error) message += '；预览失败：' + preview.error;
        } catch (error) {
          message += '；新主题已打开，但界面更新失败：' + error.message;
        }
      }
      setStatus(message);
      showOperationNotice({ outcome: 'success', phase: 'publish', message });
    } catch (error) {
      publishStatus.textContent = '发布失败：' + error.message;
      showOperationNotice({ outcome: 'error', phase: 'publish', message: publishStatus.textContent });
    } finally {
      publishing = false;
      publishCancel.disabled = false;
      updatePublishState();
      updatePublishDialog();
      lockWorkspace();
      if (publishDialog.hidden) savePostButton.focus();
    }
  }

  async function saveCurrentPost() {
    if (!currentPostContext) {
      setStatus('请先打开帖子', true);
      return;
    }
    if (publishing || !hasUnpublishedEdits()) return;
    if (document.activeElement === bannerSubjectInput && !commitBannerSubjectEdit()) return;
    const submittedContent = getSourceText();
    const submittedSubject = String(currentPostContext.subject || '');
    publishing = true;
    savePostLabel.textContent = '发布中…';
    updatePublishState();
    setStatus('正在发布修改…');
    showOperationNotice({ busy: true, phase: 'publish', message: '正在将当前内容发布到 NGA…' });
    try {
      const result = await window.bbcodePreview.savePost(submittedContent, submittedSubject);
      const savedSubject = String(result.subject == null ? submittedSubject : result.subject);
      publishedContent = submittedContent;
      publishedSubject = savedSubject;
      if (currentPostContext) {
        const subjectChangedDuringPublish = String(currentPostContext.subject || '') !== submittedSubject;
        currentPostContext = {
          ...currentPostContext,
          content: submittedContent,
          ...(!subjectChangedDuringPublish ? { subject: savedSubject, threadSubject: isTopicPost(currentPostContext) ? savedSubject : currentPostContext.threadSubject } : {})
        };
        currentMediaContext = mediaContextWithBannerSubject(currentMediaContext);
      }
      appEvents.emit('banner-subject-saved', { context: currentPostContext ? { tid: currentPostContext.tid, pid: currentPostContext.pid, subject: savedSubject, threadSubject: currentPostContext.threadSubject } : null });
      savePostLabel.textContent = '已发布';
      setStatus(result.message || '发布成功');
      showOperationNotice({ outcome: 'success', phase: 'publish', message: result.message || '修改已发布' });
    } catch (error) {
      setStatus('发布失败：' + error.message, true);
      showOperationNotice({ outcome: 'error', phase: 'publish', message: '发布失败：' + error.message });
    } finally {
      publishing = false;
      updatePublishState();
      setTimeout(() => { if (!publishing) savePostLabel.textContent = '发布'; }, 1200);
    }
  }

  // Re-imports the currently loaded banner post from NGA, replacing any unsaved local edits.
  async function reimportCurrentPost() {
    if (document.activeElement === bannerSubjectInput && !commitBannerSubjectEdit()) return;
    if (!currentPostContext) {
      openPostSetup();
      return;
    }
    const postUrl = currentPostContext.requestedUrl || currentPostContext.originalUrl;
    if (!postUrl) {
      setStatus('无法确定当前版头帖地址，请重新打开帖子', true);
      return;
    }
    if (hasUnpublishedEdits() && !confirm('重新读取会丢弃尚未发布的修改。确定继续吗？')) return;
    try {
      await importBannerPost(postUrl);
    } catch (error) {
      setStatus('重新读取失败：' + error.message, true);
    }
  }

  async function loadSample() {
    try {
      setSourceValue(await window.bbcodePreview.readSample());
      setStatus('已加载示例内容');
      renderImmediately();
    } catch (error) {
      setStatus('加载示例失败：' + error.message, true);
    }
  }

  function renderImmediately(viewState, options = {}) {
    cancelPendingUpdates();
    const renderPromise = render(true, {
      force: true,
      version: updateVersion,
      text: getSourceText(),
      selectionHint: viewState?.selectionHint,
      clearPreviousPreviewOnFailure: Boolean(options.clearPreviousPreviewOnFailure)
    });
    restoreResourceViewState(viewState);
    return renderPromise;
  }

  async function render(rebuildCatalog, scheduled) {
    const txt = scheduled?.text ?? getSourceText();
    sourceText = txt;
    const version = scheduled?.version ?? updateVersion;
    if (version !== updateVersion) return;
    if (rebuildCatalog !== false) updateResourceList(txt, scheduled?.selectionHint);
    const fingerprint = hashText(txt);
    if (!scheduled?.force && fingerprint === previewFingerprint) { setStatus('内容已更新，预览没有变化'); return; }
    const renderSequence = ++previewRenderSequence;
    let candidate = null;
    try {
      candidate = renderWithOriginalParser(txt, renderSequence);
      // randomblock's native resize queue runs 50 ms after its child parser finishes. Keep the
      // candidate attached and measurable until that queue has settled, without exposing a half
      // rendered revision to the user.
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (version !== updateVersion || renderSequence !== previewRenderSequence) return;
      const saved = window.ubbcode.bbscodeConvArgsSave && window.ubbcode.bbscodeConvArgsSave[candidate.argsId];
      if (!saved) throw new Error('NGA 渲染上下文丢失');
      const obsoleteArgsIds = collectPreviewArgs(preview, committedPreviewArgsIds);
      preview.replaceChildren(...Array.from(candidate.target.childNodes));
      saved.c = preview;
      saved.maxWidthO = document.getElementById('previewHost');
      releasePreviewArgs(obsoleteArgsIds);
      committedPreviewArgsIds = new Set(candidate.argsIds);
      candidate.committed = true;
      previewFingerprint=fingerprint;
      const hints=currentModel?.diagnostics.length; setStatus(hints?'预览已更新，资源提示 '+hints+' 项':'已按 NGA 的显示效果重新渲染',Boolean(hints));
      return { ok: true };
    } catch(error) {
      if (version === updateVersion && renderSequence === previewRenderSequence) {
        if (scheduled?.clearPreviousPreviewOnFailure) clearCommittedPreview();
        const message = 'NGA 渲染失败：' + error.message;
        setStatus(message, true);
        return { ok: false, error: message };
      }
      return { ok: false, stale: true };
    } finally {
      if (candidate) {
        const abandonedArgsIds = candidate.committed ? [] : collectPreviewArgs(candidate.target, candidate.argsIds);
        candidate.host.remove();
        releasePreviewArgs(abandonedArgsIds);
      }
      if (window.ubbcode) window.ubbcode.regexplock = 0;
    }
  }

  function collectPreviewArgs(root, explicitIds) {
    const ids = new Set(explicitIds || []);
    const saved = window.ubbcode?.bbscodeConvArgsSave;
    if (!root || !saved) return ids;
    Object.entries(saved).forEach(function ([argsId, args]) {
      const container = args && args.c;
      if (container === root || (container instanceof Node && root.contains(container))) ids.add(argsId);
    });
    return ids;
  }

  function releasePreviewArgs(argsIds) {
    if (!argsIds || !window.ubbcode?.bbscodeConvArgsSave) return;
    const ids = typeof argsIds === 'string' ? [argsIds] : argsIds;
    for (const argsId of ids) if (argsId) delete window.ubbcode.bbscodeConvArgsSave[argsId];
  }

  function clearCommittedPreview() {
    const obsoleteArgsIds = collectPreviewArgs(preview, committedPreviewArgsIds);
    preview.replaceChildren();
    releasePreviewArgs(obsoleteArgsIds);
    committedPreviewArgsIds = new Set();
    previewFingerprint = '';
  }

  function createPreviewCandidate(renderSequence) {
    const previewHost = document.getElementById('previewHost');
    const host = document.createElement('div');
    const target = document.createElement('div');
    const argsId = 'previewRender' + renderSequence;
    host.className = 'postrow preview-candidate-host';
    host.setAttribute('aria-hidden', 'true');
    target.id = argsId;
    target.className = 'ubbcode preview-content preview-candidate';
    const width = Math.max(900, Math.round(preview.getBoundingClientRect().width || previewHost.clientWidth || 900));
    const backgroundColor = getComputedStyle(previewHost).backgroundColor;
    Object.assign(host.style, { position: 'fixed', left: '-100000px', top: '0', width: width + 'px', visibility: 'hidden', pointerEvents: 'none' });
    Object.assign(target.style, { width: width + 'px', backgroundColor });
    host.appendChild(target);
    document.body.appendChild(host);
    return { host, target, argsId };
  }

  function hydrateRandomBlocks(target, argsId, source) {
    const maximum = (String(source).match(/\[randomblock\]/gi) || []).length + 1;
    let hydrated = 0;
    for (;;) {
      const marker = target.querySelector('img.x[src="about:blank"][onerror*="collapse.loadr"]');
      if (!marker) return;
      if (++hydrated > maximum) throw new Error('randomblock 初始化超出预期次数');
      const container = marker.previousSibling;
      marker.onerror = null;
      marker.removeAttribute('onerror');
      if (!container || !window.ubbcode.collapse || typeof window.ubbcode.collapse.loadr !== 'function') throw new Error('randomblock 初始化节点缺失');
      window.ubbcode.collapse.loadr(container, argsId);
      marker.remove();
    }
  }

  function renderWithOriginalParser(txt, renderSequence) {
    if (!window.ubbcode || typeof window.ubbcode.bbsCode !== 'function') throw new Error('NGA 渲染组件未就绪，请稍后重试');
    if (window.__NGA_PATCH_UBBCODE_ATTACH) window.__NGA_PATCH_UBBCODE_ATTACH();
    // bbsCode is synchronous. Seeing its lock at a later task boundary means an earlier exception
    // leaked it; waiting cannot recover that state and only creates an endless retry loop.
    if (window.ubbcode.regexplock) window.ubbcode.regexplock = 0;
    const candidate = createPreviewCandidate(renderSequence);
    const previousArgsIds = new Set(Object.keys(window.ubbcode.bbscodeConvArgsSave || {}));
    // Preview the complete post, not a height-limited forum excerpt. Bit 4 caps fixsize
    // at 21em and rejects valid 32.4em randomblocks. Sticky bits 16/4096 must remain off:
    // they would introduce unrelated image-budget restrictions.
    const args={c:candidate.target,txt:txt.replace(/\r?\n/g,'<br/>'),opt:1|32768,noImg:0,fId:0,isSig:0,isLesser:true,maxWidthO:candidate.target};
    try {
      measurePerf('nga.bbsCode',()=>{ window.ubbcode.bbsCode(args); hydrateRandomBlocks(candidate.target, candidate.argsId, txt); },{length:txt.length});
      candidate.argsIds = new Set(Object.keys(window.ubbcode.bbscodeConvArgsSave || {}).filter((argsId) => !previousArgsIds.has(argsId)));
      candidate.argsIds.add(candidate.argsId);
      return candidate;
    } catch (error) {
      candidate.argsIds = new Set(Object.keys(window.ubbcode.bbscodeConvArgsSave || {}).filter((argsId) => !previousArgsIds.has(argsId)));
      candidate.argsIds.add(candidate.argsId);
      const failedArgsIds = collectPreviewArgs(candidate.target, candidate.argsIds);
      candidate.host.remove();
      releasePreviewArgs(failedArgsIds);
      throw error;
    } finally {
      window.ubbcode.regexplock = 0;
    }
  }

  function initMainResize() {
    if (!appShell || !mainResizer) return;
    let dragging = false;

    mainResizer.addEventListener('mousedown', function (event) {
      dragging = true;
      document.body.classList.add('resizing-main');
      event.preventDefault();
    });

    window.addEventListener('mousemove', function (event) {
      if (!dragging) return;
      const rect = appShell.getBoundingClientRect();
      const statusbarHeight = document.getElementById('statusbar')?.getBoundingClientRect().height || 24;
      const separatorHeight = mainResizer.getBoundingClientRect().height || 5;
      const available = Math.max(440, rect.height - statusbarHeight - separatorHeight);
      const previewHeight = Math.min(Math.max(event.clientY - rect.top, 220), available - 220);
      const workbenchHeight = Math.max(220, available - previewHeight);
      appShell.style.gridTemplateRows = previewHeight + 'px ' + separatorHeight + 'px ' + workbenchHeight + 'px ' + statusbarHeight + 'px';
    });

    window.addEventListener('mouseup', function () {
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove('resizing-main');
    });
  }

  function initWorkbenchResize() {
    if (!workbenchPane || !workbenchSeparator) return;
    let ratio = Number.parseFloat(localStorage.getItem(WORKBENCH_SPLIT_KEY));
    if (!Number.isFinite(ratio) || ratio < 0.2 || ratio > 0.8) ratio = 0.6;
    let dragging = false;
    let frame = 0;
    const stacked = () => window.matchMedia('(max-width: 1000px)').matches;

    function applyRatio(next, persist = false) {
      ratio = Math.min(0.8, Math.max(0.2, Number(next) || 0.6));
      const rect = workbenchPane.getBoundingClientRect();
      const toolbarHeight = workbenchPane.querySelector('.main-toolbar')?.getBoundingClientRect().height || 30;
      const separatorSize = 6;
      if (stacked()) {
        const available = Math.max(440, rect.height - toolbarHeight - separatorSize);
        const editorSize = Math.min(Math.max(available * ratio, 220), available - 220);
        workbenchPane.style.gridTemplateColumns = '1fr';
        workbenchPane.style.gridTemplateRows = toolbarHeight + 'px ' + editorSize + 'px ' + separatorSize + 'px minmax(220px,1fr)';
        workbenchSeparator.setAttribute('aria-orientation', 'horizontal');
      } else {
        const available = Math.max(620, rect.width - separatorSize);
        const editorSize = Math.min(Math.max(available * ratio, 320), available - 300);
        workbenchPane.style.gridTemplateRows = 'auto minmax(0,1fr)';
        workbenchPane.style.gridTemplateColumns = editorSize + 'px ' + separatorSize + 'px minmax(300px,1fr)';
        workbenchSeparator.setAttribute('aria-orientation', 'vertical');
      }
      workbenchSeparator.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
      if (persist) localStorage.setItem(WORKBENCH_SPLIT_KEY, String(ratio));
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => editor?.layout());
    }

    function ratioFromPointer(event) {
      const rect = workbenchPane.getBoundingClientRect();
      const toolbarHeight = workbenchPane.querySelector('.main-toolbar')?.getBoundingClientRect().height || 30;
      return stacked()
        ? (event.clientY - rect.top - toolbarHeight) / Math.max(1, rect.height - toolbarHeight)
        : (event.clientX - rect.left) / Math.max(1, rect.width);
    }

    workbenchSeparator.addEventListener('pointerdown', (event) => {
      dragging = true;
      workbenchSeparator.setPointerCapture(event.pointerId);
      document.body.classList.add('resizing-workbench');
      event.preventDefault();
    });
    workbenchSeparator.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      applyRatio(ratioFromPointer(event));
    });
    function stopDragging(event) {
      if (!dragging) return;
      dragging = false;
      if (event?.pointerId != null && workbenchSeparator.hasPointerCapture(event.pointerId)) workbenchSeparator.releasePointerCapture(event.pointerId);
      document.body.classList.remove('resizing-workbench');
      applyRatio(ratio, true);
    }
    workbenchSeparator.addEventListener('pointerup', stopDragging);
    workbenchSeparator.addEventListener('pointercancel', stopDragging);
    workbenchSeparator.addEventListener('keydown', (event) => {
      const vertical = !stacked();
      const decrease = vertical ? event.key === 'ArrowLeft' : event.key === 'ArrowUp';
      const increase = vertical ? event.key === 'ArrowRight' : event.key === 'ArrowDown';
      if (!decrease && !increase) return;
      event.preventDefault();
      applyRatio(ratio + (increase ? 0.02 : -0.02), true);
    });
    window.addEventListener('resize', () => applyRatio(ratio));
    applyRatio(ratio);
  }


  function initResourceHoverPreview() {
    if (!resourceList || !advancedModePanel || !resourceHoverPreview) return;
    const previewImage = resourceHoverPreview.querySelector('img');
    let activeLink = null;

    function hidePreview() {
      activeLink = null;
      resourceHoverPreview.classList.remove('is-visible');
      previewImage.removeAttribute('src');
    }

    previewImage.addEventListener('load', function () {
      if (!activeLink || !previewImage.naturalWidth || !previewImage.naturalHeight) return;
      resourceHoverPreview.classList.add('is-visible');
      positionResourceHoverPreview(activeLink);
    });

    previewImage.addEventListener('error', hidePreview);

    function isPreviewLink(link) { return link && (advancedModePanel.contains(link) || simpleModePanel.contains(link)); }
    document.addEventListener('mouseover', function (event) {
      const link = event.target.closest('.resource-thumb-link');
      if (!isPreviewLink(link) || link === activeLink) return;
      activeLink = link;
      resourceHoverPreview.classList.remove('is-visible');
      previewImage.src = link.dataset.previewUrl || '';
    });

    document.addEventListener('mousemove', function (event) {
      const link = event.target.closest('.resource-thumb-link');
      if (!isPreviewLink(link) || !resourceHoverPreview.classList.contains('is-visible')) return;
      positionResourceHoverPreview(link);
    });

    document.addEventListener('mouseout', function (event) {
      const link = event.target.closest('.resource-thumb-link');
      if (!link || link.contains(event.relatedTarget)) return;
      hidePreview();
    });

    window.addEventListener('resize', hidePreview);
  }

  function positionResourceHoverPreview(anchor) {
    const gap=12, margin=12;
    const anchorRect=anchor.getBoundingClientRect(), previewRect=resourceHoverPreview.getBoundingClientRect();
    const width=previewRect.width, height=previewRect.height;
    const leftSpace=anchorRect.left-margin-gap, rightSpace=window.innerWidth-anchorRect.right-margin-gap;
    let left;
    if(rightSpace>=width) left=anchorRect.right+gap;
    else if(leftSpace>=width) left=anchorRect.left-width-gap;
    else if(rightSpace>=leftSpace) left=Math.max(anchorRect.right+gap,margin);
    else left=Math.min(anchorRect.left-width-gap,window.innerWidth-width-margin);
    left=Math.max(margin,Math.min(left,window.innerWidth-width-margin));
    // If clamping would overlap the hovered image, move to the side with more room.
    const overlapsAnchor=left<anchorRect.right+gap&&left+width>anchorRect.left-gap;
    if(overlapsAnchor){
      const rightCandidate=anchorRect.right+gap, leftCandidate=anchorRect.left-width-gap;
      if(rightSpace>=leftSpace&&rightCandidate+width<=window.innerWidth-margin) left=rightCandidate;
      else if(leftCandidate>=margin) left=leftCandidate;
    }
    let top=anchorRect.top+(anchorRect.height-height)/2;
    top=Math.max(margin,Math.min(top,window.innerHeight-height-margin));
    resourceHoverPreview.style.left=left+'px';
    resourceHoverPreview.style.top=top+'px';
  }

  function initResourceEditing() {
    advancedModePanel.addEventListener('click', function (event) {
      const action = event.target.closest('[data-resource-action]');
      if (action && advancedModePanel.contains(action)) {
        event.stopPropagation();
        const start = Number(action.dataset.start);
        const end = Number(action.dataset.end);
        if (Number.isFinite(start) && Number.isFinite(end)) {
          applyReplacements([{ start, end, value: action.dataset.value || '', expected: action.dataset.expected }], captureResourceViewState(action));
        }
        return;
      }
      if (event.target.closest('[data-edit-kind]')) event.stopPropagation();
    });

    advancedModePanel.addEventListener('keydown', function (event) {
      if (event.target.closest('[data-edit-kind]') && event.key === 'Enter' && event.target.tagName !== 'TEXTAREA') {
        event.target.blur();
      }
    });

    advancedModePanel.addEventListener('change', function (event) {
      const control = event.target.closest('[data-edit-kind]');
      if (!control || !advancedModePanel.contains(control)) return;
      applyResourceEdit(control);
    });
    simpleModePanel.addEventListener('click', function (event) {
      const action = event.target.closest('[data-resource-action]');
      if (!action || !simpleModePanel.contains(action)) return;
      event.preventDefault();
      const start=Number(action.dataset.start), end=Number(action.dataset.end);
      if (Number.isFinite(start) && Number.isFinite(end)) applyReplacements([{start,end,value:action.dataset.value||'',expected:action.dataset.expected}]);
    });
    simpleModePanel.addEventListener('change', function (event) {
      const control=event.target.closest('[data-edit-kind]');
      if (control && simpleModePanel.contains(control)) applyResourceEdit(control);
    });
  }

  function applyResourceEdit(control) {
    const kind = control.dataset.editKind;
    let nextValue = control.value || '';
    if (kind === 'comment-name-bulk') {
      const tokenIds = (control.dataset.tokenIds || '').split(',').filter(Boolean);
      const replacements = tokenIds.map(function (id) {
        const token = currentModel && currentModel.tokensById[id];
        return token ? { start: token.nameRange.start, end: token.nameRange.end, value: nextValue, expected: token.name } : null;
      }).filter(Boolean);
      applyReplacements(replacements, captureResourceViewState(control));
      return;
    }

    if (kind === 'color-alpha') {
      const alpha = control.dataset.alpha || 'ff';
      nextValue += normalizeAlpha(alpha);
    } else if (kind === 'color-alpha-range') {
      const alpha = Math.round(Math.max(0, Math.min(100, Number(control.value) || 0)) * 255 / 100).toString(16).padStart(2, '0');
      const hexInput = control.closest('.color-edit')?.querySelector('[data-color-alpha-hex]');
      const swatch = control.closest('.color-field')?.querySelector('[data-edit-kind="color-alpha"]');
      const rgb = swatch?.value || '#000000';
      if (hexInput) hexInput.value = rgb + alpha;
      if (swatch) swatch.dataset.alpha = alpha;
      nextValue = rgb + alpha;
    }

    const start = Number(control.dataset.start);
    const end = Number(control.dataset.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return;
    applyReplacements([{ start, end, value: nextValue, expected: control.dataset.expected }], captureResourceViewState(control));
  }

  function currentSelectionHint() {
    const resource=currentResourceBindings.find(item=>item.stableId===selectedResourceId);
    const block=currentModel?.blocks.find(item=>item.logicalId===selectedSimpleBlockId);
    return {resource:resource?{modelKind:resource.modelKind,logicalPath:(resource.logicalPath||[]).slice(),sourceStart:resource.range?.start}:null,simpleBlock:block?{logicalPath:block.logicalPath.slice(),sourceStart:block.sourceOccurrences[0]?.range?.start}:null};
  }

  function captureResourceViewState(control) {
    const controlAnchor=control?control.closest('[data-resource-key]'):null;
    const treeAnchor=controlAnchor&&resourceList.contains(controlAnchor)?controlAnchor:resourceList.querySelector('[data-resource-id="'+cssEscape(selectedResourceId)+'"]');
    const listRect=resourceList.getBoundingClientRect(), anchorRect=treeAnchor?treeAnchor.getBoundingClientRect():null;
    return {scrollTop:resourceList.scrollTop,simpleScrollTop:simpleBlockList.scrollTop,inspectorScrollTop:resourceInspector.scrollTop,simpleInspectorScrollTop:simpleInspector.scrollTop,selectionHint:currentSelectionHint(),focusKey:control?control.dataset.focusKey||'':'',anchorKey:treeAnchor?treeAnchor.dataset.resourceKey||'':'',anchorOffset:anchorRect?anchorRect.top-listRect.top:null,selectionStart:control&&typeof control.selectionStart==='number'?control.selectionStart:null,selectionEnd:control&&typeof control.selectionEnd==='number'?control.selectionEnd:null};
  }

  function restoreResourceViewState(state) {
    if (!state) return;
    function restore() {
      resourceList.scrollTop = state.scrollTop || 0;
      resourceInspector.scrollTop = state.inspectorScrollTop || 0;
      simpleBlockList.scrollTop = state.simpleScrollTop || 0;
      simpleInspector.scrollTop = state.simpleInspectorScrollTop || 0;
      if (state.anchorKey && state.anchorOffset !== null) {
        const anchor = resourceList.querySelector('[data-resource-key="' + cssEscape(state.anchorKey) + '"]');
        if (anchor) {
          const listRect = resourceList.getBoundingClientRect();
          const anchorRect = anchor.getBoundingClientRect();
          resourceList.scrollTop += anchorRect.top - listRect.top - state.anchorOffset;
        }
      }
      if (state.focusKey) restoreFocusControl(state);

    }
    requestAnimationFrame(restore);
  }

  function restoreFocusControl(state) {
    const selector = '[data-focus-key="' + cssEscape(state.focusKey) + '"]';
    const control = advancedModePanel.querySelector(selector);
    if (!control) return;
    control.focus({ preventScroll: true });
    if (state.selectionStart !== null && typeof control.setSelectionRange === 'function') {
      const max = control.value ? control.value.length : 0;
      control.setSelectionRange(Math.min(state.selectionStart, max), Math.min(state.selectionEnd, max));
    }
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(value);
    const slash = String.fromCharCode(92);
    return String(value).split('').map(function (char) {
      return /[a-zA-Z0-9_-]/.test(char) ? char : slash + char.charCodeAt(0).toString(16) + ' ';
    }).join('');
  }

  function getHistoryDirection(event) {
    if (event.isComposing || event.altKey || !(event.metaKey || event.ctrlKey)) return '';
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) return 'undo';
    if (key === 'z' && event.shiftKey) return 'redo';
    if (!event.metaKey && key === 'y' && !event.shiftKey) return 'redo';
    return '';
  }

  function matchingSubjectHistoryEntry(direction) {
    const stack = direction === 'redo' ? subjectRedoStack : subjectUndoStack;
    const entry = stack[stack.length - 1];
    return entry && entry.bodyVersion === bodyHistoryVersion() ? entry : null;
  }

  function canRestoreWorkspaceHistory(direction) {
    if (matchingSubjectHistoryEntry(direction)) return true;
    return Boolean(editor && (direction === 'redo' ? editor.canRedo() : editor.canUndo()));
  }

  async function restoreWorkspaceHistory(direction, viewState) {
    if (workspaceHistoryBusy || !canRestoreWorkspaceHistory(direction)) return;
    workspaceHistoryBusy = true;
    const subjectEntry = matchingSubjectHistoryEntry(direction);
    try {
      if (subjectEntry) {
        const from = direction === 'redo' ? subjectRedoStack : subjectUndoStack;
        const to = direction === 'redo' ? subjectUndoStack : subjectRedoStack;
        from.pop();
        to.push(subjectEntry);
        applyLocalBannerSubject(direction === 'redo' ? subjectEntry.after : subjectEntry.before);
        showBannerSubjectDisplay(direction === 'redo' ? subjectEntry.after : subjectEntry.before);
        setStatus(direction === 'redo' ? '已重做标题修改' : '已撤销标题修改');
        return;
      }
      if (!editor) return;
      suppressScheduledChange = true;
      try { await (direction === 'redo' ? editor.redo() : editor.undo()); }
      finally { suppressScheduledChange = false; }
      renderImmediately(viewState);
    } finally {
      workspaceHistoryBusy = false;
      updatePublishState();
    }
  }

  function initBbcodeUndoRouting() {
    document.addEventListener('keydown', function (event) {
      const direction = getHistoryDirection(event);
      if (!direction || !(event.target instanceof Element)) return;
      if (event.target === bannerSubjectInput) return;
      if (!editorPane.contains(event.target) && !sourceHost.contains(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      void restoreWorkspaceHistory(direction, captureResourceViewState(event.target));
    }, true);
  }

  function initEditContextMenus() {
    document.addEventListener('contextmenu', async function (event) {
      if (!(event.target instanceof Element)) return;
      const inSource = sourceHost.contains(event.target);
      const nativeTarget = event.target.closest('input,textarea,[contenteditable="true"]');
      const nativeInMonacoWidget = inSource && Boolean(event.target.closest('.find-widget,.rename-box,.monaco-inputbox'));
      let kind = '';
      let flags = {};
      if (inSource && !nativeInMonacoWidget) {
        event.preventDefault();
        event.stopPropagation();
        let activeEditor;
        try {
          activeEditor = await ensureEditor();
        } catch (error) {
          setStatus(error.message, true);
          return;
        }
        const hasSelection = Boolean(activeEditor.getSelectedText());
        kind = 'editor';
        flags = {
          canUndo: activeEditor.canUndo(),
          canRedo: activeEditor.canRedo(),
          canCut: hasSelection,
          canCopy: hasSelection,
          canPaste: true,
          canSelectAll: Boolean(activeEditor.getText())
        };
      } else if (nativeTarget && !nativeTarget.matches(':disabled') && !nativeTarget.readOnly) {
        nativeTarget.focus({ preventScroll: true });
        const start = Number.isInteger(nativeTarget.selectionStart) ? nativeTarget.selectionStart : 0;
        const end = Number.isInteger(nativeTarget.selectionEnd) ? nativeTarget.selectionEnd : start;
        const hasSelection = end > start;
        kind = 'native';
        flags = { canUndo: true, canRedo: true, canCut: hasSelection, canCopy: hasSelection, canPaste: true, canSelectAll: Boolean(nativeTarget.value || nativeTarget.textContent) };
      }
      if (!kind) return;
      event.preventDefault();
      event.stopPropagation();
      window.bbcodePreview.showContextMenu({ kind, x: event.clientX, y: event.clientY, flags });
    });
  }

  async function runEditorContextAction(action) {
    let activeEditor;
    try {
      activeEditor = await ensureEditor();
    } catch (error) {
      setStatus(error.message, true);
      return;
    }
    if (action === 'editor-select-all') { activeEditor.selectAll(); return; }
    if (action === 'editor-paste') { activeEditor.replaceSelections(await window.bbcodePreview.readClipboardText()); return; }
    const selected = activeEditor.getSelectedText();
    if (!selected) { activeEditor.focus(); return; }
    window.bbcodePreview.writeClipboardText(selected);
    if (action === 'editor-cut') activeEditor.replaceSelections('');
    else activeEditor.focus();
  }

  function applyReplacements(replacements, viewState) {
    const task = editorMutationQueue.catch(() => {}).then(() => performReplacements(replacements, viewState));
    editorMutationQueue = task;
    return task;
  }

  async function performReplacements(replacements, viewState) {
    let activeEditor;
    try {
      activeEditor = await ensureEditor();
    } catch (error) {
      setStatus(error.message, true);
      return;
    }
    const txt = getSourceText();
    replacements = replacements.map(item => {
      const resource = currentResourceBindings.find(resource => resource.type === 'text' && resource.valueRange.start === item.start && resource.valueRange.end === item.end);
      if (!resource || resource.valueSource == null || item.expected !== resource.value) return item;
      return { ...item, value: replaceTextContent(resource.valueSource, item.value), expected: resource.valueSource };
    });
    const checked = validateReplacements(txt, currentModel && currentModel.generation, replacements);
    if (!checked.ok) {
      if (checked.reason === 'overlap') { setStatus('这几处改动互相冲突，已取消', true); return; }
      if (checked.reason === 'empty') return;
      updateResourceList(txt); setStatus('内容已更新，已重新读取，请再次编辑', true); return;
    }
    const valid = checked.replacements;
    suppressScheduledChange = true;
    activeEditor.dispatchChanges(valid.map(function(item){return {start:item.start,end:item.end,value:item.value}}));
    suppressScheduledChange = false;
    renderImmediately(viewState);
  }

  function readSortMode() {
    const value = localStorage.getItem(SORT_STORAGE_KEY);
    return SORT_MODES.has(value) ? value : 'default';
  }

  function readSimpleSortMode() {
    const value = localStorage.getItem(SIMPLE_SORT_STORAGE_KEY);
    return SORT_MODES.has(value) ? value : 'default';
  }

  function initResourceSorting() {
    resourceSort.value = resourceSortMode;
    resourceSort.addEventListener('change', function () {
      const next = resourceSort.value;
      resourceSortMode = SORT_MODES.has(next) ? next : 'default';
      localStorage.setItem(SORT_STORAGE_KEY, resourceSortMode);
      const viewState = captureResourceViewState(null);
      rebuildResourceTree();
      restoreResourceViewState(viewState);
    });
    resourceSearch.addEventListener('input', function () { resourceQuery = normalizeResourceQuery(resourceSearch.value); rebuildResourceTree(); });
    resourceTypeFilter.addEventListener('change', function () { resourceType = resourceTypeFilter.value || 'all'; rebuildResourceTree(); });
    resourceList.addEventListener('toggle', function (event) {
      const details = event.target.closest && event.target.closest('.catalog-dir[data-directory-key]');
      if (details) directoryOpenState.set(details.dataset.directoryKey, details.open);
    }, true);
    simpleResourceSearch.addEventListener('input', function () {
      simpleResourceQuery = normalizeResourceQuery(simpleResourceSearch.value);
      rebuildSimpleMode();
    });
    simpleResourceTypeFilter.addEventListener('change', function () {
      simpleResourceType = simpleResourceTypeFilter.value || 'all';
      rebuildSimpleMode();
    });
    simpleResourceSort.value = simpleResourceSortMode;
    simpleResourceSort.addEventListener('change', function () {
      const next = simpleResourceSort.value;
      simpleResourceSortMode = SORT_MODES.has(next) ? next : 'default';
      localStorage.setItem(SIMPLE_SORT_STORAGE_KEY, simpleResourceSortMode);
      rebuildSimpleMode();
    });
  }

  function deriveResourceView(model, resources) {
    return { resources, errors: model.diagnostics };
  }

  function sameLogicalPath(left,right){return Array.isArray(left)&&Array.isArray(right)&&left.length===right.length&&left.every((part,index)=>part===right[index]);}
  function nearestBySource(items,start,getStart){if(!Number.isInteger(start)||!items.length)return null;return items.slice().sort((a,b)=>Math.abs(getStart(a)-start)-Math.abs(getStart(b)-start))[0]||null;}
  function restoreSelectionFromHint(hint){
    if(!hint)return;
    if(hint.resource){const candidates=currentResourceBindings.filter(item=>item.modelKind===hint.resource.modelKind),matched=candidates.find(item=>sameLogicalPath(item.logicalPath,hint.resource.logicalPath))||nearestBySource(candidates,hint.resource.sourceStart,item=>item.range?.start??Infinity);if(matched)selectedResourceId=matched.stableId;}
    if(hint.simpleBlock){const visible=currentModel.blocks.filter(block=>!block.hiddenInSimpleMode),matched=visible.find(block=>sameLogicalPath(block.logicalPath,hint.simpleBlock.logicalPath))||nearestBySource(visible,hint.simpleBlock.sourceStart,block=>block.sourceOccurrences[0]?.range?.start??Infinity);if(matched)selectedSimpleBlockId=matched.logicalId;}
  }

  function rebuildResourceTree(projection = currentProjection) {
    if (!currentModel) return;
    if (!projection) projection=measurePerf('model.tree',()=>projectResourcePresentation(currentModel,currentResourceBindings),{resources:currentResourceBindings.length});
    const tree=projection.tree; currentProjectedResourceById=projection.resourceByStableId; cacheResourceCounts(tree);
    currentProjection = projection;
    if (advancedModePanel.hidden) advancedNeedsRender = true;
    else {
    const html=renderModelSummary(currentModel,currentResourceBindings)+renderTreeNode(tree,0); measurePerf('model.innerHTML',()=>{resourceList.innerHTML=html;hydrateIcons(resourceList)},{resources:currentResourceBindings.length});
    const visible=collectFilteredResources(tree,resourceQuery,resourceType);
    if(!visible.some(item=>item.stableId===selectedResourceId)) selectedResourceId=visible[0]?.stableId||'';
    selectResource(selectedResourceId,{reveal:false});
      advancedNeedsRender = false;
    }
    if (!simpleModePanel.hidden) rebuildSimpleMode(tree); else simpleNeedsRender = true;
  }

  function updateResourceList(bbcode, selectionHint) {
    const nextModel=measurePerf('model.build',()=>buildBannerModel(bbcode||''),{length:(bbcode||'').length});
    const nextResources=deriveResourceBindings(nextModel);
    const nextFp=measurePerf('model.fingerprint',()=>catalogFingerprints(deriveResourceView(nextModel,nextResources)),{resources:nextResources.length});
    const previousFp=catalogFingerprintsCurrent; currentModel=nextModel; currentResourceBindings=nextResources; catalogFingerprintsCurrent=nextFp;
    currentProjection=measurePerf('model.tree',()=>projectResourcePresentation(nextModel,nextResources),{resources:nextResources.length});
    currentProjectedResourceById=currentProjection.resourceByStableId;
    simpleNeedsRender = true;
    restoreSelectionFromHint(selectionHint);
    editor?.setDecorations(catalogDiagnosticRanges(nextModel.diagnostics,(bbcode||'').length)); updateStatusbar();
    if(previousFp&&previousFp.content===nextFp.content){if(previousFp.line!==nextFp.line&&!advancedModePanel.hidden)updateModelLines(nextModel,nextResources);if(!advancedModePanel.hidden)selectResource(selectedResourceId,{reveal:false});if(!simpleModePanel.hidden&&simpleNeedsRender)rebuildSimpleMode(currentProjection.tree);return}
    if(!nextResources.length&&!nextModel.diagnostics.length){currentProjectedResourceById=new Map();selectedResourceId='';resourceList.innerHTML='<div class="resource-empty">未发现资源</div>';resourceInspector.innerHTML=renderResourceInspector(null);advancedNeedsRender=true;if(!simpleModePanel.hidden)rebuildSimpleMode(currentProjection.tree);else simpleNeedsRender=true;return}
    measurePerf('model.renderHTML',()=>rebuildResourceTree(currentProjection),{resources:nextResources.length});
  }
  function updateModelLines(model, resources){
    const byId=new Map(resources.map(r=>[r.stableId,r]));
    resourceList.querySelectorAll('[data-locate-id]').forEach(button=>{const item=byId.get(button.dataset.locateId);if(item)button.textContent='L'+(item.line||'')});
    const byError=new Map(model.diagnostics.map(e=>[e.id,e])); resourceList.querySelectorAll('[data-locate-error]').forEach(button=>{const e=byError.get(button.dataset.locateError);if(e)button.textContent='第 '+e.line+' 行：'+e.message});
  }

  function buildResourceTree(model, resources) {
    if (model === currentModel && resources === currentResourceBindings && currentProjection) return currentProjection.tree;
    const projection=projectResourcePresentation(model,resources);
    cacheResourceCounts(projection.tree);
    return projection.tree;
  }

  function simpleBlockVisible(node, inheritedHidden = false) {
    if (inheritedHidden || node.hiddenInSimpleMode) return false;
    return true;
  }
  function collectVisibleSimpleBlocks(root) {
    const result=[];
    function visit(node) { visibleSimpleChildBlocks(node).forEach(function(child) { result.push(child); visit(child); }); }
    visit(root); return result;
  }
  function resourceIconMetadata(type) { return type === 'image' ? {icon:'image',label:'图片'} : type === 'text' ? {icon:'type',label:'文本'} : type === 'url' ? {icon:'link',label:'链接'} : {icon:'settings-2',label:'属性'}; }
  function occupancyTone(items) { if (!items.length || items.every(item=>item.valueState==='disabled')) return {className:'is-empty',label:'全部为空'}; if (items.every(item=>item.valueState!=='disabled')) return {className:'is-occupied',label:'全部已填写'}; return {className:'is-partial',label:'部分已填写'}; }
  function renderResourceIcon(type, options={}) { const metadata=resourceIconMetadata(type), tone=options.tone||'', title=options.title||metadata.label; return '<i data-lucide="'+metadata.icon+'" class="resource-icon'+(tone?' '+tone:'')+'" title="'+escapeHtml(title)+'" role="img" aria-label="'+escapeHtml(title)+'"></i>'; }
  function renderSimpleBlockIcons(block) { const items=directSimpleResources(block), types=new Set(items.map(item=>item.type)); return '<span class="simple-block-icons">'+['image','text','url','attr'].filter(type=>types.has(type)).map(function(type){ const metadata=resourceIconMetadata(type),tone=occupancyTone(items.filter(item=>item.type===type)),label=metadata.label+'：'+tone.label; return renderResourceIcon(type,{tone:tone.className,title:label}); }).join('')+'</span>'; }
  function visibleSimpleChildBlocks(node) {
    const children = node.children.filter(child=>!child.isLeaf&&simpleBlockVisible(child,false)&&simpleNodeHasMatches(child));
    return children.sort((a,b)=>comparePresentationItems(a,b,simpleResourceSortMode));
  }
  function renderSimpleBlockTree(node, depth=0) { return visibleSimpleChildBlocks(node).map(function(child){ const childBlocks=visibleSimpleChildBlocks(child),hasChildren=childBlocks.length>0,open=hasChildren&&(simpleDirectoryOpenState.has(child.key)?simpleDirectoryOpenState.get(child.key):!child.isSystemUncategorized),selected=child.logicalId===selectedSimpleBlockId?' is-active':'',items=directSimpleResources(child),empty=items.length&&items.every(item=>item.valueState==='disabled')?' is-empty':'',disclosure=hasChildren?'<button type="button" class="simple-tree-disclosure" data-simple-disclosure aria-label="'+(open?'折叠 ':'展开 ')+escapeHtml(child.name)+'" aria-expanded="'+open+'"><span aria-hidden="true">'+(open?'▼':'▶')+'</span></button>':'<span class="simple-tree-spacer" aria-hidden="true"></span>'; return '<div class="catalog-dir simple-catalog-dir'+(child.isSystemUncategorized?' catalog-dir-system':'')+selected+empty+'" data-simple-directory-key="'+escapeHtml(child.key)+'" data-simple-block-id="'+escapeHtml(child.logicalId)+'" data-node-kind="Block" data-node-name="'+escapeHtml(child.name)+'" data-token-ids="'+escapeHtml(Array.from(child.tokenIds).join(','))+'" data-logical-path="'+escapeHtml(JSON.stringify(child.logicalPath))+'" style="--depth:'+depth+'"><div class="simple-tree-row">'+disclosure+'<button type="button" class="simple-tree-select" data-simple-select><span class="dir-name-static">'+escapeHtml(child.name)+'</span>'+renderSimpleBlockIcons(child)+'</button></div>'+(hasChildren?'<div class="simple-tree-children"'+(open?'':' hidden')+'>'+renderSimpleBlockTree(child,depth+1)+'</div>':'')+'</div>'; }).join(''); }
  function rebuildSimpleMode(projectedTree = currentProjection && currentProjection.tree) {
    if (!currentModel || !simpleBlockList || !simpleInspector) return;
    const tree=projectedTree || buildResourceTree(currentModel,currentResourceBindings), blocks=collectVisibleSimpleBlocks(tree);
    const selectableBlocks=blocks.filter(simpleBlockHasDirectMatches);
    if (!selectedSimpleBlockId || !selectableBlocks.some(block=>block.logicalId===selectedSimpleBlockId)) selectedSimpleBlockId=selectableBlocks[0]?.logicalId||blocks[0]?.logicalId||'';
    simpleBlockList.innerHTML=blocks.length?'<div class="catalog-node simple-catalog-tree">'+renderSimpleBlockTree(tree,0)+'</div>':'<div class="resource-empty">没有可在快速模式中编辑的区块</div>';
    hydrateIcons(simpleBlockList);
    renderSimpleInspector(blocks.find(block=>block.logicalId===selectedSimpleBlockId));
    simpleNeedsRender = false;
  }
  function directSimpleResources(block) {
    const blockMatched=blockMatchesQuery(block,simpleResourceQuery);
    const resources = block.children.filter(child=>child.isLeaf).flatMap(child=>filteredResources(child.resources,simpleResourceQuery,simpleResourceType,blockMatched,item=>!item.hiddenInSimpleMode));
    return resources.sort((a,b)=>comparePresentationItems(a,b,simpleResourceSortMode));
  }
  function simpleBlockHasDirectMatches(block) {
    if(!simpleResourceQuery&&simpleResourceType==='all')return true;
    if(blockMatchesQuery(block,simpleResourceQuery))return true;
    return block.children.filter(child=>child.isLeaf).some(child=>filteredResources(child.resources,simpleResourceQuery,simpleResourceType,false,item=>!item.hiddenInSimpleMode).length);
  }
  function renderSimpleInspector(block) {
    if (!block) { simpleInspector.innerHTML='<div class="resource-inspector-empty">没有可编辑的区块</div>'; return; }
    const items = directSimpleResources(block);
    const tokenIds = Array.from(block.tokenIds);
    const title = tokenIds.length
      ? '<strong class="rename-trigger" tabindex="0" role="button" data-node-kind="Block" data-logical-path="'+escapeHtml(JSON.stringify(block.logicalPath))+'" data-rename-name="'+escapeHtml(block.name)+'" data-token-ids="'+escapeHtml(tokenIds.join(','))+'">'+escapeHtml(block.name)+'</strong>'
      : '<strong>'+escapeHtml(block.name)+'</strong>';
    simpleInspector.innerHTML = '<header class="simple-block-header">'+title+'</header>' + (items.length ? '<div class="simple-slot-list">' + items.map(renderSimpleSlot).join('') + '</div>' : '<div class="resource-empty">此区块没有可编辑内容</div>');
    hydrateIcons(simpleInspector);
  }
  function renderSimpleSlot(item) {
    const title=escapeHtml(item.leafName);
    const tokenIds=item.leafRenameDescriptor.tokenIds;
    const nameHtml=tokenIds.length?'<span class="rename-trigger" tabindex="0" role="button" data-node-kind="'+escapeHtml(item.modelKind)+'" data-logical-path="'+escapeHtml(JSON.stringify(item.logicalPath||[]))+'" data-rename-name="'+title+'" data-token-ids="'+escapeHtml(tokenIds.join(','))+'">'+title+'</span>':'<span>'+title+'</span>';
    const dropAttrs=item.type==='image'?' data-drop-target="image-slot" data-drop-stable-id="'+escapeHtml(item.stableId)+'"':'';
    return '<article class="simple-slot-card"'+dropAttrs+' data-resource-key="'+escapeHtml(resourceAnchorKey(item))+'"><strong>'+renderResourceIcon(item.type,{tone:item.valueState==='disabled'?'is-empty':'is-occupied'})+nameHtml+'</strong>'+renderResourceEditor(item,{simple:true})+'</article>';
  }

  function renderModelSummary(model, resources) {
    const errorHtml = model.diagnostics.length
      ? '<div class="resource-errors">' + model.diagnostics.map(function (error) {
        const locate = Number.isInteger(error.from) && Number.isInteger(error.to) && error.from < error.to ? ' data-locate-error="' + escapeHtml(error.id) + '"' : '';
        return '<button type="button" class="resource-error"' + locate + '>第 ' + escapeHtml(error.line) + ' 行：' + escapeHtml(error.message) + '</button>';
      }).join('') + '</div>'
      : '';
    return errorHtml;
  }

  function normalizeResourceQuery(value) { return String(value||'').trim().toLocaleLowerCase('zh-Hans-CN'); }
  function searchableResourceValue(item) {
    return item.type==='image' ? item.url : item.type==='text'||item.type==='url' ? item.value : '';
  }
  function resourceMatchesQuery(item, query) {
    if(!query)return true;
    return [item.leafName,searchableResourceValue(item)].some(value=>normalizeResourceQuery(value).includes(query));
  }
  function resourceMatchesType(item, type) { return type==='all'||item.type===type; }
  function filteredResources(resources, query, type, ownerBlockMatched=false, isVisible=()=>true) {
    return resources.filter(item=>isVisible(item)&&resourceMatchesType(item,type)&&(ownerBlockMatched||resourceMatchesQuery(item,query)));
  }
  function blockMatchesQuery(node, query) { return Boolean(query)&&normalizeResourceQuery(node?.name).includes(query); }
  function nodeContainsType(node, type, isResourceVisible=()=>true, isNodeVisible=()=>true) {
    if(!isNodeVisible(node))return false;
    if(node.resources.some(item=>isResourceVisible(item)&&resourceMatchesType(item,type)))return true;
    return node.children.some(child=>nodeContainsType(child,type,isResourceVisible,isNodeVisible));
  }
  function nodeHasMatches(node, query, type, isResourceVisible=()=>true, isNodeVisible=()=>true) {
    if(!isNodeVisible(node))return false;
    if(!query&&type==='all')return true;
    if(!node.isLeaf&&blockMatchesQuery(node,query)&&(type==='all'||nodeContainsType(node,type,isResourceVisible,isNodeVisible)))return true;
    if(filteredResources(node.resources,query,type,false,isResourceVisible).length)return true;
    return node.children.some(child=>nodeHasMatches(child,query,type,isResourceVisible,isNodeVisible));
  }
  function simpleNodeHasMatches(node) {
    return nodeHasMatches(node,simpleResourceQuery,simpleResourceType,item=>!item.hiddenInSimpleMode,item=>!item.hiddenInSimpleMode);
  }
  function collectFilteredResources(node, query, type, result=[]) {
    const ownerBlockMatched=blockMatchesQuery(node,query);
    result.push(...filteredResources(node.resources,query,type,ownerBlockMatched).sort(compareResources));
    node.children.slice().sort(compareDirectories).forEach(function(child){
      if(child.isLeaf)result.push(...filteredResources(child.resources,query,type,ownerBlockMatched).sort(compareResources));
      else if(nodeHasMatches(child,query,type))collectFilteredResources(child,query,type,result);
    });
    return result;
  }

  function renderTreeNode(node, depth) {
    const ownerBlockMatched=blockMatchesQuery(node,resourceQuery);
    const children = node.children.slice().sort(compareDirectories).filter(child=>child.isLeaf?filteredResources(child.resources,resourceQuery,resourceType,ownerBlockMatched).length:nodeHasMatches(child,resourceQuery,resourceType));
    const childHtml = children.map(function (child) {
      const tokenIds = Array.from(child.tokenIds);
      const isOpen = directoryOpenState.has(child.key) ? directoryOpenState.get(child.key) : !child.isSystemUncategorized;
      if(child.isLeaf) return renderLeafNode(child,depth,ownerBlockMatched);
      return '<details class="catalog-dir' + (child.isSystemUncategorized ? ' catalog-dir-system' : '') + '" data-node-kind="Block" data-node-name="' + escapeHtml(child.name) + '" data-token-ids="' + escapeHtml(tokenIds.join(',')) + '" data-directory-key="' + escapeHtml(child.key) + '" data-logical-path="' + escapeHtml(JSON.stringify(child.logicalPath)) + '"' + (isOpen ? ' open' : '') + ' style="--depth:' + depth + '"><summary tabindex="0" role="treeitem"><span class="dir-name-static">' + escapeHtml(child.name) + '</span><span class="dir-count">' + child.resourceCount + '</span></summary>' + renderTreeNode(child, depth + 1) + '</details>';
    }).join('');
    const resources = filteredResources(node.resources,resourceQuery,resourceType,ownerBlockMatched);
    resources.sort(compareResources);
    return '<div class="catalog-node">' + childHtml + resources.map(item=>renderResourceItem(item,{depth})).join('') + '</div>';
  }

  function renderLeafNode(node, depth, ownerBlockMatched=false) {
    const resources=filteredResources(node.resources,resourceQuery,resourceType,ownerBlockMatched); resources.sort(compareResources);
    if(!resources.length)return '';
    return '<div class="catalog-leaf" data-depth="'+depth+'">'+resources.map((item,index)=>renderResourceItem(item,{node,index,count:resources.length,depth})).join('')+'</div>';
  }

  function compareDirectories(a, b) {
    return comparePresentationItems(a,b,resourceSortMode);
  }

  function compareResources(a, b) {
    return comparePresentationItems(a,b,resourceSortMode);
  }

  function resourceTypeLabel(type) { return type === 'image' ? '\u56fe\u7247' : type === 'url' ? 'URL' : type === 'text' ? '\u6587\u672c' : '\u5c5e\u6027'; }

  function renderResourceItem(item, leaf={}) {
    const name=item.leafName, tooltipData=buildResourceTooltipData(item), tokenIds=item.leafRenameDescriptor.tokenIds;
    const icon=renderResourceIcon(item.type,{tone:item.valueState==='disabled'?'is-empty':'is-occupied'});
    const dropAttrs=item.type==='image'?' data-drop-target="image-slot" data-drop-stable-id="'+escapeHtml(item.stableId)+'"':'';
    return '<button type="button" role="treeitem" class="resource-row'+(item.stableId===selectedResourceId?' is-active':'')+'" style="--depth:'+Number(leaf.depth||0)+'"'+dropAttrs+' data-node-kind="'+escapeHtml(item.modelKind)+'" data-node-name="'+escapeHtml(name)+'" data-token-ids="'+escapeHtml(tokenIds.join(','))+'" data-resource-key="'+escapeHtml(resourceAnchorKey(item))+'" data-resource-id="'+escapeHtml(item.stableId)+'" data-logical-path="'+escapeHtml(JSON.stringify(item.logicalPath))+'" data-tooltip-kind="'+escapeHtml(tooltipData.kind)+'" data-tooltip-path="'+escapeHtml(tooltipData.path)+'" data-tooltip-value="'+escapeHtml(tooltipData.value)+'" data-tooltip-empty="'+String(Boolean(tooltipData.empty))+'" data-tooltip-preview="'+escapeHtml(tooltipData.preview||'')+'">'+icon+'<span class="resource-row-main"><strong>'+escapeHtml(name)+'</strong></span><span class="resource-line">L'+escapeHtml(item.line||'')+'</span></button>';
  }

  function renderResourceInspector(item) {
    if (!item) return '<div class="resource-inspector-empty">没有符合筛选条件的资源</div>';
    const logicalPath=item.logicalPath,leafName=item.leafName,fullPath=logicalPath.join(' / '),leafIds=item.leafRenameDescriptor.tokenIds.join(',');
    let parentHtml='<span class="inspector-parent-placeholder">（无直属区块）</span>';
    if(item.parentName){
      if(item.parentIsSystemUncategorized) parentHtml='<span class="inspector-name">'+escapeHtml(item.parentName)+'</span>';
      else { const descriptor=item.parentRenameDescriptor; parentHtml='<span class="rename-trigger inspector-name" tabindex="0" role="button" data-node-kind="Block" data-logical-path="'+escapeHtml(JSON.stringify(descriptor.logicalPath))+'" data-rename-name="'+escapeHtml(item.parentName)+'" data-token-ids="'+escapeHtml(descriptor.tokenIds.join(','))+'">'+escapeHtml(item.parentName)+'</span>'; }
    }
    const leafHtml=leafIds?'<strong class="rename-trigger inspector-name" tabindex="0" role="button" data-node-kind="'+escapeHtml(item.modelKind)+'" data-logical-path="'+escapeHtml(JSON.stringify(logicalPath))+'" data-rename-name="'+escapeHtml(leafName)+'" data-token-ids="'+escapeHtml(leafIds)+'">'+escapeHtml(leafName)+'</strong>':'<strong class="inspector-name">'+escapeHtml(leafName)+'</strong>';
    const dropAttrs=item.type==='image'?' data-drop-target="image-slot" data-drop-stable-id="'+escapeHtml(item.stableId)+'"':'',warnings=item.errors?.length?'<div class="resource-item-errors">'+item.errors.map(escapeHtml).join('<br>')+'</div>':'';
    return '<article class="resource-detail catalog-resource"'+dropAttrs+' data-resource-key="'+escapeHtml(resourceAnchorKey(item))+'" data-resource-id="'+escapeHtml(item.stableId)+'"><header class="resource-detail-header"><div class="inspector-title" tabindex="0" data-tooltip-kind="path" data-tooltip-path="'+escapeHtml(fullPath)+'">'+renderResourceIcon(item.type,{tone:item.valueState==='disabled'?'is-empty':'is-occupied'})+parentHtml+'<span class="inspector-title-separator">-</span>'+leafHtml+'</div><button type="button" class="resource-locate" data-locate-id="'+escapeHtml(item.stableId)+'">L'+escapeHtml(item.line||'')+'</button></header><div class="resource-detail-body">'+renderResourceEditor(item)+warnings+'</div></article>';
  }

  function buildResourceTooltipData(item) {
    const value=item.type==='image'?(item.url||''):item.type==='url'?(item.value||''):item.type==='text'?(item.value||''):(item.value||item.path||'');
    const empty = item.valueState === 'disabled' || !String(value).trim();
    return {kind:item.type,path:item.path||'',value:empty?'(空)':String(value),empty,preview:item.type==='image'?toFullImageUrl(item.url||''):''};
  }

  function readImageDropPayload(event) {
    const transfer=event.dataTransfer; if(!transfer)return null;
    try { const raw=transfer.getData('application/x-nga-image'); if(raw){const payload=JSON.parse(raw);if(payload?.url)return payload;} } catch {}
    const fallback=transfer.getData('text/plain')||transfer.getData('text/uri-list');
    return fallback ? {url:fallback.split('\n')[0].trim()} : null;
  }
  function resolveDropResource(target) {
    const id=target?.dataset.dropStableId; const item=currentResourceBindings.find(resource=>resource.stableId===id); return item?.type==='image'&&item.urlRange?item:null;
  }
  // During dragover the files themselves are unreadable, but the item list still exposes kind and
  // type, which is enough to tell a picture drag from any other kind of drag.
  function draggedImageFileCount(transfer) {
    const items=Array.from(transfer?.items||[]);
    if(items.length) return items.filter(entry=>entry.kind==='file'&&(!entry.type||entry.type.startsWith('image/'))).length;
    return Array.from(transfer?.types||[]).includes('Files')?1:0;
  }
  function localImageFiles(transfer) {
    return Array.from(transfer?.files||[]).filter(file=>file.type.startsWith('image/'));
  }
  // Marks the slot itself as working. Looked up by id each time because the panels re-render while
  // an upload is in flight, which would leave a stale element holding the marker forever.
  function markSlotPending(stableId, label) {
    for(const node of document.querySelectorAll('[data-drop-stable-id].is-slot-pending')) {
      if(node.dataset.dropStableId!==stableId||!label){node.classList.remove('is-slot-pending');delete node.dataset.pendingLabel;}
    }
    if(!label) return;
    for(const node of document.querySelectorAll('[data-drop-stable-id="'+cssEscape(stableId)+'"]')) {
      node.classList.add('is-slot-pending');
      node.dataset.pendingLabel=label;
    }
  }
  async function uploadLocalImagesIntoSlot(stableId, files) {
    const manager=window.ngaImageManager;
    if(!manager){setStatus('\u56fe\u7247\u7ba1\u7406\u5c1a\u672a\u5c31\u7eea\uff0c\u8bf7\u7a0d\u5019\u518d\u8bd5',true);return;}
    let uploadOptions;
    if(manager.hasImagePost()) uploadOptions={};
    else if(!currentPostContext){
      alert('尚未打开版头帖，无法上传图片。');
      return;
    }
    else if(!confirm('尚未设置图片资源帖，图片将作为版头帖附件上传。若要保存到其他位置，请先设置图片资源帖。')) return;
    else uploadOptions={target:'main'};
    setStatus(files.length>1?`\u6b63\u5728\u4e0a\u4f20 ${files.length} \u5f20\u672c\u5730\u56fe\u7247\u2026`:'\u6b63\u5728\u4e0a\u4f20\u672c\u5730\u56fe\u7247\u2026');
    let urls;
    markSlotPending(stableId,'\u6b63\u5728\u4e0a\u4f20\u2026');
    try { urls=await manager.uploadImages(files,uploadOptions); }
    catch(error){ setStatus('\u4e0a\u4f20\u5931\u8d25\uff1a'+error.message,true); return; }
    finally { markSlotPending(stableId,''); }
    if(!urls.length){ setStatus('\u4e0a\u4f20\u5b8c\u6210\uff0c\u4f46\u672a\u83b7\u53d6\u56fe\u7247\u5730\u5740',true); return; }
    // The upload reloads the gallery and can reparse the document, so the slot must be looked up
    // again rather than reusing the binding captured before the await.
    const item=currentResourceBindings.find(resource=>resource.stableId===stableId);
    if(!item||item.type!=='image'||!item.urlRange){ setStatus('\u56fe\u7247\u5df2\u4e0a\u4f20\uff0c\u4f46\u56fe\u7247\u4f4d\u7f6e\u5df2\u66f4\u65b0\uff0c\u672a\u80fd\u81ea\u52a8\u586b\u5165',true); return; }
    const anchor=document.querySelector('[data-drop-stable-id="'+cssEscape(stableId)+'"]');
    applyReplacements([{start:item.urlRange.start,end:item.urlRange.end,value:urls[0],expected:item.url||''}],captureResourceViewState(anchor));
    setStatus(urls.length>1?`\u5df2\u4e0a\u4f20 ${urls.length} \u5f20\u56fe\u7247\uff0c\u5e76\u5c06\u7b2c 1 \u5f20\u586b\u5165\u56fe\u7247\u4f4d\u7f6e`:'\u5df2\u4e0a\u4f20\u56fe\u7247\u5e76\u586b\u5165\u56fe\u7247\u4f4d\u7f6e');
  }
  function initImageSlotDrop() {
    let active=null;
    const dropWorkspace = document.querySelector('.editor-pane');
    function clear(){dropWorkspace.querySelectorAll('.is-drop-target').forEach(node=>node.classList.remove('is-drop-target'));active=null;}
    function isImageDrag(event){
      if(window.__ngaImageDragActive) return true;
      const types=Array.from(event.dataTransfer?.types||[]);
      return types.includes('application/x-nga-image')||draggedImageFileCount(event.dataTransfer)>0;
    }
    function targetFromEvent(event){
      const node=event.target?.closest?.('[data-drop-target="image-slot"]');
      return node && (advancedModePanel.contains(node) || simpleModePanel.contains(node)) ? node : null;
    }
    dropWorkspace.addEventListener('dragenter',event=>{
      if(!isImageDrag(event)) return;
      const target=targetFromEvent(event);
      event.preventDefault();
      if(!target){event.dataTransfer.dropEffect='none';return;}
      event.dataTransfer.dropEffect='copy';
      if(active!==target){clear();target.classList.add('is-drop-target');active=target;}
    });
    dropWorkspace.addEventListener('dragover',event=>{
      if(!isImageDrag(event)) return;
      const target=targetFromEvent(event);
      event.preventDefault();
      if(!target){event.dataTransfer.dropEffect='none';return;}
      event.dataTransfer.dropEffect='copy';
      if(active!==target){clear();target.classList.add('is-drop-target');active=target;}
    });
    dropWorkspace.addEventListener('dragleave',event=>{
      if(active&&(!event.relatedTarget||!active.contains(event.relatedTarget))) clear();
    });
    dropWorkspace.addEventListener('drop',event=>{
      if(!isImageDrag(event)) return;
      const target=targetFromEvent(event);
      event.preventDefault();
      if(!target){clear();return;}
      const item=resolveDropResource(target);
      const files=localImageFiles(event.dataTransfer);
      if(files.length){
        clear();
        // A local file has no URL yet, so it goes to the image post first and the slot is filled
        // with whatever address NGA hands back.
        if(item) uploadLocalImagesIntoSlot(item.stableId,files);
        return;
      }
      const payload=readImageDropPayload(event);
      if(!payload||!item){clear();return;}
      const url=payload.url.trim();
      if(url===String(item.url||'')){setStatus('\u56fe\u7247\u94fe\u63a5\u672a\u53d8\u5316');clear();return;}
      const viewState=captureResourceViewState(target);
      applyReplacements([{start:item.urlRange.start,end:item.urlRange.end,value:url,expected:item.url||''}],viewState);
      clear();
    });
    addEventListener('dragend',clear); addEventListener('drop',()=>setTimeout(clear,0)); addEventListener('blur',clear);
  }
  // A file dropped anywhere no handler claimed makes Chromium navigate the window to it, tearing
  // down the whole workspace. Only file drags are neutralised, so dragging text into inputs still
  // behaves normally.
  function initFileDropGuard() {
    for(const type of ['dragover','drop']) addEventListener(type,event=>{
      if(event.defaultPrevented) return;
      if(Array.from(event.dataTransfer?.types||[]).includes('Files')) event.preventDefault();
    });
  }

  function initResourceTooltip() {
    let timer=0, active=null;
    const selector='[data-tooltip-kind],[data-app-tooltip]';
    function absorbTitles(root) {
      const nodes=[];
      if(root?.nodeType===1&&root.matches('[title]'))nodes.push(root);
      if(root?.querySelectorAll)nodes.push(...root.querySelectorAll('[title]'));
      for(const node of nodes){const title=String(node.getAttribute('title')||'').trim();if(!title)continue;node.dataset.appTooltip=title;node.removeAttribute('title');}
    }
    function hide(){clearTimeout(timer);active=null;resourceTooltip.classList.remove('is-visible','is-plain');resourceTooltip.setAttribute('aria-hidden','true');resourceTooltip.replaceChildren();}
    function show(target){if(target===active)return;clearTimeout(timer);active=target;timer=setTimeout(()=>{if(active!==target)return;const data=target.dataset,plain=!data.tooltipKind,wrap=document.createElement('div');wrap.className='tooltip-content';const path=document.createElement('div');path.className='tooltip-path';path.textContent=data.appTooltip||data.tooltipPath||'';wrap.appendChild(path);if(!plain&&data.tooltipKind!=='path'){if(data.tooltipKind==='image'&&data.tooltipPreview){const image=document.createElement('img');image.src=data.tooltipPreview;image.alt='';wrap.appendChild(image);}const value=document.createElement('div');value.className='tooltip-value'+(data.tooltipEmpty==='true'?' is-empty':'');value.textContent=data.tooltipValue||'(?)';wrap.appendChild(value);}resourceTooltip.replaceChildren(wrap);resourceTooltip.classList.toggle('is-plain',plain);resourceTooltip.classList.add('is-visible');resourceTooltip.setAttribute('aria-hidden','false');position(target);},350);}
    function position(target){const rect=target.getBoundingClientRect(),tip=resourceTooltip.getBoundingClientRect(),gap=8;let left=rect.right+gap,top=rect.top;if(target.closest('.main-toolbar,.image-panel-title')){left=rect.left+(rect.width-tip.width)/2;top=rect.bottom+gap;if(top+tip.height>innerHeight-8)top=rect.top-tip.height-gap;}else if(left+tip.width>innerWidth-8)left=rect.left-tip.width-gap;if(top+tip.height>innerHeight-8)top=innerHeight-tip.height-8;resourceTooltip.style.left=Math.max(8,Math.min(innerWidth-tip.width-8,left))+'px';resourceTooltip.style.top=Math.max(8,top)+'px';}
    absorbTitles(document.body);
    new MutationObserver((records)=>{for(const record of records){if(record.type==='attributes')absorbTitles(record.target);else for(const node of record.addedNodes)absorbTitles(node);}}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['title']});
    document.addEventListener('pointerover',event=>{const target=event.target.closest?.(selector);if(target&&!target.closest('.preview-pane')&&!resourceTooltip.contains(target))show(target);});
    document.addEventListener('pointerout',event=>{if(!active)return;if(event.relatedTarget&&active.contains(event.relatedTarget))return;hide();});
    document.addEventListener('focusin',event=>{const target=event.target.closest?.(selector);if(target&&!target.closest('.preview-pane'))show(target);});
    document.addEventListener('focusout',event=>{if(active&&event.relatedTarget&&active.contains(event.relatedTarget))return;hide();});
    addEventListener('resize',()=>{if(active&&resourceTooltip.classList.contains('is-visible'))position(active);});
  }

  function locateCodeRange(start,end) { if(!Number.isInteger(start)||!Number.isInteger(end)||start>end)return; codeModeTab.click(); void ensureEditor().then(activeEditor=>requestAnimationFrame(()=>{activeEditor.layout();activeEditor.setSelection(start,end,true);activeEditor.focus();})).catch(error=>setStatus(error.message,true)); }

  function renameReplacements(descriptor, value) {
    const ids=Array.from(new Set((descriptor?.tokenIds||[]).filter(Boolean)));
    return ids.map(function(id){const token=currentModel?.tokensById[id];return token&&token.nameRange?{start:token.nameRange.start,end:token.nameRange.end,value,expected:token.name}:null}).filter(Boolean);
  }

  function predictRenameSelectionHint(hint, descriptor, value) {
    if(!hint||!descriptor?.logicalPath?.length)return hint;
    const renamed=descriptor.logicalPath.slice(0,-1).concat(value),old=descriptor.logicalPath;
    function update(target){if(!target?.logicalPath)return;if(descriptor.kind==='Block'&&old.every((part,index)=>target.logicalPath[index]===part))target.logicalPath=renamed.concat(target.logicalPath.slice(old.length));else if(descriptor.kind!=='Block'&&sameLogicalPath(target.logicalPath,old))target.logicalPath=renamed;}
    update(hint.resource);update(hint.simpleBlock);return hint;
  }

  function beginInlineRename(label, descriptor, viewTarget=label) {
    if(!label||!descriptor?.tokenIds?.length)return false;
    const original=descriptor.name||label.textContent||'';
    const input=document.createElement('input');input.className='tree-inline-rename';input.value=original;
    label.replaceWith(input);requestAnimationFrame(()=>{input.focus();input.select()});
    let done=false;
    function finish(commit){if(done)return;done=true;const next=input.value,replacements=commit&&next!==original?renameReplacements(descriptor,next):[];if(replacements.length){const viewState=captureResourceViewState(viewTarget);viewState.selectionHint=predictRenameSelectionHint(viewState.selectionHint,descriptor,next);applyReplacements(replacements,viewState);}else if(input.isConnected)input.replaceWith(label);}
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();finish(true)}else if(e.key==='Escape'){e.preventDefault();finish(false)}});
    input.addEventListener('blur',()=>finish(true));return true;
  }

  function descriptorFromElement(node) { return {kind:node?.dataset.nodeKind||'',name:node?.dataset.nodeName||node?.dataset.renameName||node?.textContent||'',logicalPath:JSON.parse(node?.dataset.logicalPath||'[]'),tokenIds:(node?.dataset.tokenIds||'').split(',').filter(Boolean)}; }

  function initResourceContextMenu() {
    let context=null;
    const renameButton=resourceContextMenu.querySelector('[data-tree-action="rename"]');
    function close(){resourceContextMenu.hidden=true;context=null;}
    function labelFor(node){if(node.matches('.resource-row'))return node.querySelector('.resource-row-main strong');if(node.matches('.simple-catalog-dir'))return node.querySelector(':scope > .simple-tree-row .dir-name-static');return node.querySelector(':scope > summary .dir-name-static');}
    function open(node,x,y){context={node,label:labelFor(node),descriptor:descriptorFromElement(node),resourceId:node.dataset.resourceId||''};renameButton.disabled=!context.descriptor.tokenIds.length;resourceContextMenu.hidden=false;const rect=resourceContextMenu.getBoundingClientRect();resourceContextMenu.style.left=Math.max(6,Math.min(x,innerWidth-rect.width-6))+'px';resourceContextMenu.style.top=Math.max(6,Math.min(y,innerHeight-rect.height-6))+'px';resourceContextMenu.querySelector('button:not(:disabled)')?.focus();}
    function attach(container){container.addEventListener('contextmenu',e=>{const node=e.target.closest('[data-node-kind]');if(!node||!container.contains(node))return;e.preventDefault();open(node,e.clientX,e.clientY)});container.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){const node=e.target.closest('[data-node-kind]');if(node){e.preventDefault();const r=node.getBoundingClientRect();open(node,r.left+20,r.top+20)}}});}
    attach(resourceList);attach(simpleBlockList);
    resourceContextMenu.addEventListener('click',e=>{const action=e.target.closest('[data-tree-action]')?.dataset.treeAction,snapshot=context;if(!snapshot)return;if(action==='rename'){close();beginInlineRename(snapshot.label,snapshot.descriptor,snapshot.node)}else if(action==='locate'){const item=currentResourceBindings.find(r=>r.stableId===snapshot.resourceId);close();if(item)locateCodeRange(item.range.start,item.range.end);}});
    document.addEventListener('pointerdown',e=>{if(!resourceContextMenu.hidden&&!resourceContextMenu.contains(e.target))close()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!resourceContextMenu.hidden)close()});addEventListener('blur',close);
  }

  function fallbackResourcePresentation(item) {
    if(!item)return null;
    const tokenIds=[item.nameTokenId,item.pairedNameTokenId].filter(Boolean);
    return {...item,leafName:item.name||resourceTypeLabel(item.type),parentName:'',logicalPath:Array.isArray(item.logicalPath)?item.logicalPath.slice():[],leafRenameDescriptor:{kind:item.modelKind,logicalPath:Array.isArray(item.logicalPath)?item.logicalPath.slice():[],tokenIds},parentRenameDescriptor:null,parentIsSystemUncategorized:false};
  }

  function selectResource(id, options={}) {
    selectedResourceId=id||'';
    resourceList.querySelectorAll('[data-resource-id]').forEach(row=>row.classList.toggle('is-active',row.dataset.resourceId===selectedResourceId));
    const item=currentProjectedResourceById.get(selectedResourceId)||fallbackResourcePresentation(currentResourceBindings.find(resource=>resource.stableId===selectedResourceId));
    resourceInspector.innerHTML=renderResourceInspector(item);
    hydrateIcons(resourceInspector);
    if(options.reveal){const row=resourceList.querySelector('[data-resource-id="'+cssEscape(selectedResourceId)+'"]');if(row){let dir=row.closest('details');while(dir){dir.open=true;dir=dir.parentElement.closest('details')}row.scrollIntoView({block:'nearest'});}}
  }

  function renderResourceEditor(item, options = {}) {
    if (item.type === 'image') return renderImageEditor(item, options);
    if (item.type === 'url') return renderInputField('\u94fe\u63a5', item.value, item.valueRange, 'url', 'resource-url-field', { clear: true });
    if (item.type === 'text') return renderTextEditor(item);
    if (item.type === 'attr') return renderAttributeEditor(item);
    return '';
  }

  function renderImageEditor(item, options = {}) {
    const fullUrl = toFullImageUrl(item.url || '');
    const clearButton = options.simple && item.url ? '<button type="button" class="simple-image-clear icon-cross" data-resource-action="clear" data-start="' + item.urlRange.start + '" data-end="' + item.urlRange.end + '" data-value="" data-expected="' + escapeHtml(item.url || '') + '" aria-label="清空图片"></button>' : '';
    const thumb = item.url ? '<span class="simple-image-preview"><a class="resource-thumb-link" aria-label="在浏览器中打开图片" data-preview-url="' + escapeHtml(fullUrl) + '" href="' + escapeHtml(fullUrl) + '" target="_blank" rel="noreferrer"><img class="resource-thumb" loading="lazy" decoding="async" src="' + escapeHtml(fullUrl) + '" alt=""></a>' + clearButton + '</span>' : '<span class="resource-thumb-empty" role="img" aria-label="图片链接为空"><span class="resource-thumb-empty-marker" aria-hidden="true">NO IMAGE</span></span>';
    const params = !options.simple && item.params ? '<div class="dybg-param-grid">' + item.params.map(function (param) { return renderInputField(param.label, param.field.value, param.field.range, 'text'); }).join('') + '</div>' : '';
    const valueField = options.simple && item.defaultUrl !== undefined ? '<button type="button" class="simple-default-button" data-resource-action="default" data-start="' + item.urlRange.start + '" data-end="' + item.urlRange.end + '" data-value="' + escapeHtml(item.defaultUrl) + '" data-expected="' + escapeHtml(item.url || '') + '"' + (item.url === item.defaultUrl ? ' disabled' : '') + '>恢复默认</button>' : renderInputField('图片链接', item.url || '', item.urlRange, 'text', 'resource-url-field', { clear: !options.simple, defaultValue: options.simple ? undefined : item.defaultUrl });
    return '<div class="image-editor' + (options.simple ? ' simple-image-editor' : '') + '">' + thumb + '<div class="resource-fields">' + valueField + params + '</div></div>';
  }

  function renderTextEditor(item) {
    const styleFields = item.textStyles && item.textStyles.length
      ? '<div class="text-style-fields">' + item.textStyles.map(function (field) {
          if (field.kind === 'color' || field.kind === 'color-alpha') return renderColorField(field.label, field.value, field.range, field.kind === 'color-alpha');
          return renderInputField(field.label, field.value, field.range, field.kind === 'number' ? 'number' : 'text', '', field.kind === 'number' ? { min: '0.001', step: '0.001' } : {});
        }).join('') + '</div>'
      : '';
    return '<div class="resource-fields">' + renderTextareaField('\u6587\u672c', item.value, item.valueRange, { clear: true }) + styleFields + '</div>';
  }

  function renderAttributeEditor(item) {
    const fields = item.fields && item.fields.length
      ? '<div class="attr-list">' + item.fields.map(renderAttributeField).join('') + '</div>'
      : '<div class="attr-list empty-url">无额外属性</div>';
    return '<div class="resource-fields"><label class="attr-raw-field">标签属性 <textarea data-edit-kind="range" data-start="' + item.valueRange.start + '" data-end="' + item.valueRange.end + '" data-expected="' + escapeHtml(item.value) + '">' + escapeHtml(item.value) + '</textarea></label>' + fields + '</div>';
  }

  function renderAttributeField(field) {
    if (field.kind === 'color' || field.kind === 'color-alpha') return renderColorField(field.label, field.value, field.range, field.kind === 'color-alpha');
    return renderInputField(field.label, field.value, field.range, field.kind === 'url' ? 'url' : 'text', field.kind === 'url' ? 'resource-url-field' : '');
  }

  function renderColorField(label, value, range, allowsAlpha = false) {
    const parsed = parseColorValue(value || '', allowsAlpha);
    const alphaData = allowsAlpha ? ' data-alpha="' + escapeHtml(parsed.alpha || 'ff') + '"' : '';
    const alphaInput = allowsAlpha ? '<input class="color-hex-input" aria-label="' + escapeHtml(label) + '（十六进制）" data-edit-kind="range" data-color-alpha="1" data-color-alpha-hex="1" data-focus-key="range:' + range.start + ':' + range.end + ':hex" data-start="' + range.start + '" data-end="' + range.end + '" data-expected="' + escapeHtml(value || '') + '" value="' + escapeHtml(parsed.full) + '" maxlength="9">' : '<input class="color-hex-input" aria-label="' + escapeHtml(label) + '（十六进制）" data-edit-kind="range" data-focus-key="range:' + range.start + ':' + range.end + ':hex" data-start="' + range.start + '" data-end="' + range.end + '" data-expected="' + escapeHtml(value || '') + '" value="' + escapeHtml(parsed.hex) + '" maxlength="7">';
    if (!allowsAlpha) return '<div class="color-field"><span class="color-field-label">' + escapeHtml(label) + '</span><span class="color-edit"><span class="color-swatch"><input class="color-swatch-input" type="color" aria-label="' + escapeHtml(label) + '" data-edit-kind="color" data-focus-key="range:' + range.start + ':' + range.end + ':color" data-start="' + range.start + '" data-end="' + range.end + '" data-expected="' + escapeHtml(value) + '" value="' + escapeHtml(parsed.hex) + '"></span>' + alphaInput + '</span></div>';
    const alphaPercent = Math.round(Number.parseInt(parsed.alpha || 'ff', 16) * 100 / 255);
    const previewStyle = ' style="--alpha-preview-color:#' + escapeHtml(parsed.hex.slice(1) + (parsed.alpha || 'ff')) + '"';
    return '<div class="color-field"><span class="color-field-label">' + escapeHtml(label) + '</span><span class="color-edit color-alpha-inline"><span class="color-alpha-swatch-frame"' + previewStyle + '><input class="color-swatch-input" type="color" aria-label="' + escapeHtml(label) + '" data-edit-kind="color-alpha" data-focus-key="range:' + range.start + ':' + range.end + ':color" data-start="' + range.start + '" data-end="' + range.end + '" data-expected="' + escapeHtml(value) + '"' + alphaData + ' value="' + escapeHtml(parsed.hex) + '"><span class="color-alpha-preview-fill"></span></span><label class="color-alpha-slider"><span>透明度</span><input type="range" min="0" max="100" value="' + alphaPercent + '" data-edit-kind="color-alpha-range" data-focus-key="range:' + range.start + ':' + range.end + ':alpha" data-start="' + range.start + '" data-end="' + range.end + '" data-expected="' + escapeHtml(value) + '"></label>' + alphaInput + '</span></div>';
  }

  function parseColorValue(value, allowsAlpha = false) {
    const match = String(value || '').match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
    if (!match) return { hex: '#000000', alpha: '', full: '#000000' };
    return { hex: '#' + match[1], alpha: allowsAlpha ? (match[2] || '') : '', full: '#' + match[1] + (allowsAlpha ? (match[2] || '') : '') };
  }

  function normalizeAlpha(value) {
    const match = String(value || '').match(/[0-9a-f]{2}$/i);
    return match ? match[0] : '';
  }

  function renderValueActions(value, range, options) {
    const clear = options && options.clear ? '<button type="button" data-resource-action="clear" data-start="' + range.start + '" data-end="' + range.end + '" data-value="" data-expected="' + escapeHtml(value) + '"' + (value ? '' : ' disabled') + '>\u6e05\u7a7a</button>' : '';
    const hasDefault = options && Object.prototype.hasOwnProperty.call(options, 'defaultValue') && options.defaultValue !== undefined;
    const defaultButton = hasDefault ? '<button type="button" data-resource-action="default" data-start="' + range.start + '" data-end="' + range.end + '" data-value="' + escapeHtml(options.defaultValue) + '" data-expected="' + escapeHtml(value) + '"' + (value === options.defaultValue ? ' disabled' : '') + '>\u9ed8\u8ba4</button>' : '';
    return clear || defaultButton ? '<span class="resource-value-actions">' + clear + defaultButton + '</span>' : '';
  }

  function renderInputField(label, value, range, type, className, options) {
    const constraints = options ? (options.min != null ? ' min="' + escapeHtml(options.min) + '"' : '') + (options.step != null ? ' step="' + escapeHtml(options.step) + '"' : '') : '';
    return '<label class="' + (className === 'resource-url-field' ? 'resource-url-field' : '') + '">' + escapeHtml(label) + '<span class="resource-value-control"><input class="' + escapeHtml(className === 'resource-url-field' ? 'resource-url-input' : (className || '')) + '" type="' + escapeHtml(type || 'text') + '" data-edit-kind="range" data-focus-key="range:' + range.start + ':' + range.end + ':input" data-start="' + range.start + '" data-end="' + range.end + '" data-expected="' + escapeHtml(value || '') + '" value="' + escapeHtml(value || '') + '"' + constraints + '>' + renderValueActions(value || '', range, options) + '</span></label>';
  }

  function renderTextareaField(label, value, range, options) {
    return '<label class="text-resource-field">' + escapeHtml(label) + '<span class="resource-value-control"><textarea data-edit-kind="range" data-focus-key="range:' + range.start + ':' + range.end + ':textarea" data-start="' + range.start + '" data-end="' + range.end + '" data-expected="' + escapeHtml(value || '') + '">' + escapeHtml(value || '') + '</textarea>' + renderValueActions(value || '', range, options) + '</span></label>';
  }

  function toFullImageUrl(value) {
    if (!value) return '';
    if (NGA_ATTACH_ORIGIN_RE.test(value)) return ATTACH_BASE + '/' + value.replace(NGA_ATTACH_ORIGIN_RE, '');
    if (/^https?:\/\//i.test(value)) return value;
    if (value.startsWith('./')) return ATTACH_BASE + '/' + value.slice(2);
    if (/^\/mon_\d+\//i.test(value)) return ATTACH_BASE + value;
    if (value.startsWith('/attachments/')) return ATTACH_BASE + value.slice('/attachments'.length);
    return value;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  loadPostButton?.addEventListener('click', loadPostFromUrl);
  savePostButton.addEventListener('click', openPublishDialog);
  publishForm.addEventListener('change', updatePublishDialog);
  publishForm.addEventListener('submit', submitPublish);
  publishCancel.addEventListener('click', closePublishDialog);
  publishDialog.addEventListener('pointerdown', (event) => { if (event.target === publishDialog) closePublishDialog(); });
  publishDialog.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.preventDefault(); closePublishDialog(); } });
  operationNoticeClose?.addEventListener('click', () => { operationNotice.hidden = true; });
  reimportPostButton.addEventListener('click', reimportCurrentPost);
  resourceSort.value = resourceSortMode;
  resourceList.addEventListener('click', function(event){
    if(!currentModel)return;
    const errorButton=event.target.closest('[data-locate-error]'); if(errorButton){const issue=currentModel.diagnostics.find(e=>e.id===errorButton.dataset.locateError);if(issue&&Number.isInteger(issue.from)&&Number.isInteger(issue.to))locateCodeRange(issue.from,issue.to);return;}
    const row=event.target.closest('.resource-row[data-resource-id]'); if(row){selectResource(row.dataset.resourceId);return;}
  });
  simpleBlockList?.addEventListener('click', function(event){ const disclosure=event.target.closest('[data-simple-disclosure]'); if(disclosure){const row=disclosure.closest('.simple-catalog-dir'),children=row.querySelector(':scope > .simple-tree-children'),open=children.hidden;children.hidden=!open;disclosure.setAttribute('aria-expanded',String(open));disclosure.setAttribute('aria-label',(open?'折叠 ':'展开 ')+(row.querySelector('.dir-name-static')?.textContent||''));disclosure.firstElementChild.textContent=open?'▼':'▶';simpleDirectoryOpenState.set(row.dataset.simpleDirectoryKey,open);return;} const select=event.target.closest('[data-simple-select]');if(!select)return;const row=select.closest('.simple-catalog-dir');selectedSimpleBlockId=row.dataset.simpleBlockId;simpleBlockList.querySelectorAll('.simple-catalog-dir').forEach(node=>node.classList.toggle('is-active',node.dataset.simpleBlockId===selectedSimpleBlockId));const tree=buildResourceTree(currentModel,currentResourceBindings),block=collectVisibleSimpleBlocks(tree).find(item=>item.logicalId===selectedSimpleBlockId);renderSimpleInspector(block); });
  function activateRenameTrigger(event){const trigger=event.target.closest('.rename-trigger');if(!trigger)return false;if(event.type==='keydown'&&event.key!=='Enter'&&event.key!==' ')return false;event.preventDefault();const descriptor=descriptorFromElement(trigger);beginInlineRename(trigger,descriptor,trigger);return true;}
  resourceInspector.addEventListener('click', activateRenameTrigger);resourceInspector.addEventListener('keydown',activateRenameTrigger);simpleInspector.addEventListener('click',activateRenameTrigger);simpleInspector.addEventListener('keydown',activateRenameTrigger);
  resourceInspector.addEventListener('click', function(event){
    const locate=event.target.closest('[data-locate-id]');
    if(!locate)return;
    const item=currentResourceBindings.find(r=>r.stableId===locate.dataset.locateId);
    if(item)locateCodeRange(item.range.start,item.range.end);
  });

  const appReadyPromise = init();
  window.__NGA_APP_READY_PROMISE = appReadyPromise;
  appReadyPromise.catch(function (error) {
    setStatus('初始化失败：' + error.message, true);
  });
})();
