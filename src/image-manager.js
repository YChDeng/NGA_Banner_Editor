(() => {
  const api = window.bbcodePreview;
  const root = document.getElementById('embeddedImageManager');
  if (!root) return;
  const postUrl = document.getElementById('imagePostUrl');
  const loadButton = document.getElementById('imageLoadPost');
  const dropzone = document.getElementById('imageDropzone');
  const fileInput = document.getElementById('imageFileInput');
  const gallery = document.getElementById('imageGallery');
  const emptyOverlay = document.getElementById('imageManagerEmpty');
  const emptySetupButton = document.getElementById('imageManagerSetup');
  const hoverPreview = document.getElementById('imageManagerHoverPreview');
  const contextMenu = document.getElementById('imageContextMenu');
  const floorPicker = document.getElementById('mediaFloorPicker');
  const floorTrigger = document.getElementById('mediaFloorTrigger');
  const floorPopup = document.getElementById('mediaFloorPopup');
  const floorSearch = document.getElementById('mediaFloorSearch');
  const floorList = document.getElementById('mediaFloorList');
  const floorRetry = document.getElementById('mediaFloorRetry');
  const floorAdd = document.getElementById('mediaFloorAdd');
  const subjectDisplay = document.getElementById('imageManagerTitle');
  const subjectText = document.getElementById('imageSubjectText');
  const subjectInput = document.getElementById('imageSubjectInput');
  const changeButton = document.getElementById('imageManagerChange');
  const openExternalButton = document.getElementById('openImageExternal');
  const refreshButton = document.getElementById('imageManagerRefresh');
  let state = { images: [], attachments: [] };
  let floorState = { floors: [], loading: false, complete: true, failedPages: [] };
  let cooldownUntil = 0;
  let cooldownTimer = 0;
  let announcedWait = false;
  let operationBusy = false;
  let loadRequestVersion = 0;
  let hideHoverPreview = () => {};
  let hoverPreviewSuspended = false;
  let subjectEditing = false;
  let subjectEditOriginal = '';
  let subjectSavePromise = null;
  let bannerSubjectDraft = null;

  // This panel no longer prints its own status line; everything it has to say goes to the shared
  // status bar so the user only has one place to watch.
  function setStatus(text, error) { window.dispatchEvent(new CustomEvent('nga:status', { detail: { message: text, error: Boolean(error) } })); }
  function announceOperation(detail) { window.dispatchEvent(new CustomEvent('nga:operation-notice', { detail })); }
  function samePostIdentity(left, right) { return Boolean(left && right && Number(left.tid) === Number(right.tid) && Number(left.pid || 0) === Number(right.pid || 0)); }
  function isTopicContext(context) { return Boolean(context && Number(context.pid || 0) === 0); }
  function effectiveSubject() {
    if (samePostIdentity(bannerSubjectDraft, state.context)) return String(bannerSubjectDraft.subject || '');
    return String(state.context && state.context.subject || '');
  }
  function floorSubject(floor) {
    if (samePostIdentity(bannerSubjectDraft, floor)) return String(bannerSubjectDraft.subject || '');
    return String(floor && floor.subject || '');
  }
  function setGalleryLocked(locked) {
    gallery.classList.toggle('locked', locked);
    gallery.querySelectorAll('input.name, button[data-action]').forEach((control) => { control.disabled = locked; });
  }

  function updateInteractionState() {
    const remainingMs = Math.max(0, cooldownUntil - Date.now());
    const waiting = remainingMs > 0;
    setGalleryLocked(operationBusy || waiting);
    if (floorTrigger) floorTrigger.disabled = !hasImagePost() || operationBusy || waiting;
    if (floorAdd) floorAdd.disabled = !hasImagePost() || operationBusy || waiting;
    if (changeButton) changeButton.disabled = operationBusy || waiting;
    if (openExternalButton) openExternalButton.disabled = !hasImagePost() || operationBusy;
    if (refreshButton) refreshButton.disabled = !hasImagePost() || operationBusy || waiting;
    if (subjectDisplay) {
      subjectDisplay.disabled = !hasImagePost() || operationBusy || waiting || Boolean(subjectSavePromise);
      subjectDisplay.setAttribute('aria-disabled', String(subjectDisplay.disabled));
    }
    if (subjectInput) subjectInput.disabled = operationBusy || waiting || Boolean(subjectSavePromise);
    renderSubjectEditor();
    if (operationBusy) return;
    if (waiting) { announcedWait = true; setStatus(`NGA \u9650\u5236\u4fdd\u5b58\u9891\u7387\uff0c\u7ea6 ${Math.ceil(remainingMs / 1000)} \u79d2\u540e\u53ef\u7ee7\u7eed\u64cd\u4f5c`); }
    // Only announce the end of a wait that actually happened. This runs on every refresh, so an
    // unconditional message here would keep wiping whatever the status bar is showing.
    else if (announcedWait) { announcedWait = false; setStatus('\u64cd\u4f5c\u9650\u5236\u5df2\u89e3\u9664'); }
  }

  async function waitForInteractionReady() {
    while (operationBusy || cooldownUntil > Date.now()) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(250, Math.max(50, cooldownUntil - Date.now()))));
    }
  }

  function applyCooldown(next) {
    cooldownUntil = Math.max(cooldownUntil, Number(next && next.until) || 0);
    clearInterval(cooldownTimer);
    updateInteractionState();
    if (cooldownUntil > Date.now()) {
      cooldownTimer = setInterval(() => {
        updateInteractionState();
        if (cooldownUntil <= Date.now()) clearInterval(cooldownTimer);
      }, 200);
    }
  }

  function applyOperationState(next) {
    operationBusy = Boolean(next && next.busy);
    if (next && next.message) {
      const error = next.outcome === 'error' || next.phase === 'closing-error';
      setStatus(next.message, error);
      announceOperation(next);
    } else if (next && !next.busy && next.phase === 'idle') {
      // Forward the terminal idle event so the renderer can close a stale busy notice. It
      // intentionally does not replace a success/error notice that arrived just before it.
      announceOperation(next);
    }
    const uploadBusy = operationBusy && /upload|reconcile/.test(String(next && next.phase || ''));
    dropzone.classList.toggle('is-busy', uploadBusy);
    if (uploadBusy) dropzone.dataset.operationMessage = next.message || '正在处理图片…';
    else delete dropzone.dataset.operationMessage;
    updateInteractionState();
  }

  function renderSubjectEditor() {
    if (!subjectDisplay || !subjectInput || !subjectText) return;
    const context = state.context;
    if (!context) {
      subjectEditing = false;
      subjectText.textContent = '未设置';
      subjectDisplay.classList.remove('is-untitled-reply');
      subjectDisplay.hidden = false;
      subjectInput.hidden = true;
      subjectDisplay.title = '尚未打开图片资源帖';
      return;
    }
    const subject = effectiveSubject();
    const untitledReply = !isTopicContext(context) && !subject;
    subjectText.textContent = untitledReply ? '无标题' : (subject || context.threadSubject || '未命名主题');
    subjectDisplay.classList.toggle('is-untitled-reply', untitledReply);
    subjectDisplay.title = subjectDisplay.disabled ? '当前正在处理其他操作' : '修改当前图片楼层标题';
    subjectDisplay.dataset.tooltipPath = context.originalUrl || subjectDisplay.title;
    if (!subjectEditing) {
      subjectDisplay.hidden = false;
      subjectInput.hidden = true;
    }
  }

  function beginSubjectEdit() {
    if (!hasImagePost() || operationBusy || cooldownUntil > Date.now() || subjectSavePromise) return;
    subjectEditing = true;
    subjectEditOriginal = effectiveSubject();
    subjectInput.value = subjectEditOriginal;
    subjectInput.removeAttribute('aria-invalid');
    subjectDisplay.hidden = true;
    subjectInput.hidden = false;
    requestAnimationFrame(() => { subjectInput.focus(); subjectInput.select(); });
  }

  function cancelSubjectEdit() {
    if (subjectSavePromise) return;
    subjectEditing = false;
    subjectInput.value = subjectEditOriginal;
    subjectInput.removeAttribute('aria-invalid');
    renderSubjectEditor();
    setStatus('已取消图片帖标题修改');
  }

  async function commitSubjectEdit() {
    if (subjectSavePromise) return subjectSavePromise;
    if (!subjectEditing) return true;
    const nextSubject = subjectInput.value.trim();
    if (isTopicContext(state.context) && !nextSubject) {
      subjectInput.setAttribute('aria-invalid', 'true');
      setStatus('主题标题不能为空', true);
      requestAnimationFrame(() => subjectInput.focus());
      return false;
    }
    subjectInput.removeAttribute('aria-invalid');
    // A banner draft is only a display overlay. If the user deliberately finishes editing that
    // value here, it still has to go through the image-post save path to become authoritative.
    if (nextSubject === effectiveSubject() && !samePostIdentity(bannerSubjectDraft, state.context)) {
      subjectEditing = false;
      renderSubjectEditor();
      return true;
    }
    let failed = false;
    subjectSavePromise = (async () => {
      try {
        const result = await api.saveMediaSubject(nextSubject);
        subjectEditing = false;
        if (samePostIdentity(bannerSubjectDraft, result && result.state && result.state.context)) bannerSubjectDraft = null;
        if (result && result.state) applyMediaState(result.state);
        const context = result && result.state && result.state.context;
        window.dispatchEvent(new CustomEvent('nga:media-subject-saved', { detail: { context } }));
        setStatus(result && result.message || '图片帖标题已保存');
        return true;
      } catch (error) {
        failed = true;
        subjectEditing = true;
        subjectInput.value = nextSubject;
        setStatus('标题保存失败：' + error.message, true);
        return false;
      } finally {
        subjectSavePromise = null;
        updateInteractionState();
        if (failed) requestAnimationFrame(() => { subjectInput.focus(); subjectInput.select(); });
      }
    })();
    updateInteractionState();
    return subjectSavePromise;
  }

  async function ensureSubjectSaved(options = {}) {
    const saved = subjectEditing || subjectSavePromise ? await commitSubjectEdit() : true;
    if (!saved) return false;
    if (options.waitForCooldown) await waitForInteractionReady();
    return true;
  }

  function readFile(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error || new Error('\u65e0\u6cd5\u8bfb\u53d6\u56fe\u7247')); reader.readAsDataURL(file); }); }
  async function prepareImage(file) {
    const originalDataUrl = await readFile(file);
    if (file.type === 'image/gif' || /\.gif$/i.test(file.name)) return { dataUrl: originalDataUrl, mimeType: 'image/gif', fileName: file.name };
    if (!file.type.startsWith('image/')) throw new Error('\u53ea\u652f\u6301\u56fe\u7247\u6587\u4ef6');
    const image = new Image(); image.src = originalDataUrl;
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('\u65e0\u6cd5\u8bfb\u53d6\u56fe\u7247')); });
    const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d'); if (!context) throw new Error('\u5f53\u524d\u73af\u5883\u65e0\u6cd5\u8f6c\u6362\u56fe\u7247\u683c\u5f0f');
    context.drawImage(image, 0, 0);
    const dataUrl = canvas.toDataURL('image/webp', 0.92);
    if (!dataUrl.startsWith('data:image/webp')) throw new Error('\u8fd9\u5f20\u56fe\u7247\u8f6c\u6362\u6210 WebP \u5931\u8d25');
    return { dataUrl, mimeType: 'image/webp', fileName: file.name.replace(/\.[^.]+$/, '') + '.webp' };
  }
  // Chromium cannot complete a TLS handshake with NGA's image CDN, so attachments are loaded
  // through the main process via the nga-img scheme instead of being requested directly.
  const ATTACH_BASE = 'nga-img://img.nga.cn/attachments';
  const NGA_ATTACH_ORIGIN_RE = /^(?:https?|nga-img):\/\/(?:img\d*\.ngacn\.cc|imgs?\d*\.nga\.cn|ngaimg\.178\.com|img\d*\.nga\.178\.com|img\.nga\.donews\.com|img\.nga\.bnbsky\.com|user-file\.nga\.178\.com)\/(?:attachments\/)?/i;
  const ALPHA_CAPABLE_RE = /\.(?:png|webp|gif|apng|avif)$/i;
  function toImageUrl(value) {
    const url = String(value == null ? '' : value).trim();
    if (!url) return '';
    if (NGA_ATTACH_ORIGIN_RE.test(url)) return ATTACH_BASE + '/' + url.replace(NGA_ATTACH_ORIGIN_RE, '');
    if (/^(?:https?:|data:|file:)/i.test(url)) return url;
    if (url.startsWith('./')) return ATTACH_BASE + '/' + url.slice(2);
    if (/^\/?mon_\d+\//i.test(url)) return ATTACH_BASE + '/' + url.replace(/^\/+/, '');
    if (url.startsWith('/attachments/')) return ATTACH_BASE + url.slice('/attachments'.length);
    if (url.startsWith('attachments/')) return ATTACH_BASE + url.slice('attachments'.length);
    return url;
  }
  // NGA generates every thumbnail variant as JPEG (.medium.jpg, .thumb_s.jpg, ...), and JPEG has
  // no alpha channel, so a transparent source comes back with its transparency flattened to a
  // solid fill. Only lead with those variants when the original cannot be transparent anyway;
  // otherwise show the original and keep the variants as a fallback.
  function imageCandidates(item, mode = 'card') {
    const attachment = item && item.attachment || item || {};
    const variants = attachment.variants || {};
    const source = attachment.sourceUrl || attachment.source || '';
    const thumbs = mode === 'hover'
      ? [variants.medium, variants.thumb, variants.thumbSmall, variants.thumbTiny]
      : [variants.thumbSmall, variants.thumb, variants.medium, variants.thumbTiny];
    const originals = [variants.full, attachment.full, attachment.original, attachment.fixed, source, item && item.url];
    const primary = originals.find(Boolean) || '';
    const values = ALPHA_CAPABLE_RE.test(String(primary).replace(/[?#].*$/, ''))
      ? [...originals, ...thumbs]
      : [...thumbs, ...originals];
    return [...new Set(values.map(toImageUrl).filter(Boolean))];
  }
  function imageKey(item) {
    if (item && item.identity) return item.identity;
    const url = String(item && item.url || '').trim().replace(/(?:\.,?(?:org|medium|thumb|thumb_s|thumb_ss)|\.(?:org|medium|thumb|thumb_s|thumb_ss))\.(?:jpe?g)$/i, '');
    const match = url.match(/(?:^|\/)(mon_\d+\/.+)$/i);
    return match ? 'nga:' + match[1].toLowerCase() : 'url:' + url;
  }
  function imageItems() {
    const byIdentity = new Map();
    for (const image of Array.isArray(state.images) ? state.images : []) byIdentity.set(imageKey(image), { ...image });
    const attachmentItems = Array.isArray(state.attachments) ? state.attachments : (state.attachments && Array.isArray(state.attachments.items) ? state.attachments.items : []);
    for (const item of attachmentItems) {
      if (item && item.isDeletionRemnant) continue;
      const key = imageKey(item);
      const existing = byIdentity.get(key);
      if (existing) existing.attachment = item;
      else if (item.url) byIdentity.set(key, { url:item.url, identity:key, name:'', attachment:item });
    }
    return [...byIdentity.values()];
  }

  function hasImagePost() {
    const context = state && state.context;
    return Boolean(context && (context.tid != null || context.pid != null));
  }

  function updateEmptyOverlay() {
    if (!emptyOverlay) return;
    emptyOverlay.hidden = hasImagePost();
  }
  function initHoverPreview() {
    if (!hoverPreview) return;
    const image = hoverPreview.querySelector('img');
    let active = null;
    let activeCandidates = [], activeCandidateIndex = 0;
    function hide() { active = null; activeCandidates = []; activeCandidateIndex = 0; hoverPreview.classList.remove('is-visible'); image.removeAttribute('src'); }
    function loadNext() { if (activeCandidateIndex >= activeCandidates.length) return hide(); image.src = activeCandidates[activeCandidateIndex++]; }
    hideHoverPreview = hide;
    function position(anchor) {
      const rect = anchor.getBoundingClientRect(), popup = hoverPreview.getBoundingClientRect(), gap = 12, margin = 12;
      let left = rect.right + gap, top = rect.top + (rect.height - popup.height) / 2;
      if (left + popup.width > innerWidth - margin) left = rect.left - popup.width - gap;
      hoverPreview.style.left = Math.max(margin, Math.min(left, innerWidth - popup.width - margin)) + 'px';
      hoverPreview.style.top = Math.max(margin, Math.min(top, innerHeight - popup.height - margin)) + 'px';
    }
    image.addEventListener('load', () => { if (!active || hoverPreviewSuspended || !image.naturalWidth) return; hoverPreview.classList.add('is-visible'); position(active); });
    image.addEventListener('error', loadNext);
    gallery.addEventListener('mouseover', (event) => { if (hoverPreviewSuspended) return; const preview = event.target.closest('.preview'); if (!preview || !gallery.contains(preview) || preview === active) return; active = preview; activeCandidates = JSON.parse(preview.dataset.hoverCandidates || preview.dataset.candidates || '[]'); activeCandidateIndex = 0; hoverPreview.classList.remove('is-visible'); loadNext(); });
    gallery.addEventListener('mousemove', (event) => { const preview = event.target.closest('.preview'); if (preview && preview === active && hoverPreview.classList.contains('is-visible')) position(preview); });
    gallery.addEventListener('mouseout', (event) => { const preview = event.target.closest('.preview'); if (preview && preview === active && !preview.contains(event.relatedTarget)) hide(); });
    window.addEventListener('resize', hide);
  }

  gallery.addEventListener('error', (event) => {
    const image = event.target.closest('.preview img'); if (!image) return;
    const preview = image.closest('.preview'); const candidates = JSON.parse(preview.dataset.candidates || '[]');
    const next = Number(preview.dataset.candidateIndex || 0) + 1; preview.dataset.candidateIndex = String(next);
    if (next < candidates.length) image.src = candidates[next]; else { preview.classList.add('load-failed'); image.removeAttribute('src'); }
  }, true);
  gallery.addEventListener('load', (event) => { const image = event.target.closest('.preview img'); if (image) image.closest('.preview').classList.remove('load-failed'); }, true);

  function cardHtml(item, index) {
    const candidates = imageCandidates(item);
    const hoverCandidates = imageCandidates(item, 'hover');
    const first = escapeHtml(candidates[0] || '');
    const identity = imageKey(item);
    return `<article class="card" aria-label="图片" data-index="${index}" data-image-identity="${escapeHtml(identity)}"><div class="preview" draggable="true" data-preview-url="${first}" data-candidates="${escapeHtml(JSON.stringify(candidates))}" data-hover-candidates="${escapeHtml(JSON.stringify(hoverCandidates))}" data-candidate-index="0"><img src="${first}" alt="" loading="lazy" decoding="async"><span class="preview-failure" role="status">图片加载失败</span><button class="delete-image icon-cross" type="button" data-action="delete" title="删除图片" aria-label="删除图片"${item.attachment && item.attachment.id || item.url ? '' : ' disabled'}></button></div><input class="name" type="text" placeholder="标记名称" value="${escapeHtml(item.name || '')}"></article>`;
  }
  function createCard(item, index) {
    const template = document.createElement('template');
    template.innerHTML = cardHtml(item, index);
    return template.content.firstElementChild;
  }
  function updateCard(card, item, index) {
    card.dataset.index = String(index);
    const candidates = imageCandidates(item), hoverCandidates = imageCandidates(item, 'hover');
    const preview = card.querySelector('.preview'), image = preview.querySelector('img');
    const nextCandidates = JSON.stringify(candidates), nextHover = JSON.stringify(hoverCandidates);
    if (preview.dataset.candidates !== nextCandidates) {
      preview.dataset.candidates = nextCandidates;
      preview.dataset.candidateIndex = '0';
      preview.dataset.previewUrl = candidates[0] || '';
      image.src = candidates[0] || '';
    }
    if (preview.dataset.hoverCandidates !== nextHover) preview.dataset.hoverCandidates = nextHover;
    const input = card.querySelector('input.name');
    if (document.activeElement !== input && input.value !== String(item.name || '')) input.value = item.name || '';
    card.querySelector('.delete-image').disabled = !(item.attachment && item.attachment.id || item.url);
  }
  function render() {
    updateEmptyOverlay();
    const items = imageItems();
    if (!items.length) { if (!gallery.querySelector('.empty') || gallery.childElementCount !== 1) gallery.innerHTML = '<div class="empty">\u6682\u65e0\u56fe\u7247</div>'; return; }
    gallery.querySelector('.empty')?.remove();
    const existing = new Map([...gallery.querySelectorAll('.card[data-image-identity]')].map((card) => [card.dataset.imageIdentity, card]));
    items.forEach((item, index) => {
      const identity = imageKey(item);
      let card = existing.get(identity);
      if (card) { existing.delete(identity); updateCard(card, item, index); }
      else card = createCard(item, index);
      gallery.appendChild(card);
    });
    existing.forEach((card) => card.remove());
    applyCooldown({ until: cooldownUntil });
  }
  function escapeHtml(value) { return String(value == null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  // Having no picture post yet is the normal starting state, not a failure, so it must not be
  // reported as an error or the error count would be wrong from the moment the app opens.
  async function refresh() {
    let next;
    try { next = await api.mediaState(); }
    catch (error) { if (!/\u5c1a\u672a\u5bfc\u5165|\u8bf7\u5148\u5bfc\u5165/.test(error.message)) setStatus(error.message, true); return; }
    applyMediaState(next);
  }
  function applyMediaState(next) {
    if (!next) return;
    if (!samePostIdentity(state.context, next.context)) hideHoverPreview();
    state = next;
    if (Array.isArray(next.floors) && next.floors.length) applyFloorState({ ...floorState, floors: next.floors, currentPid: next.context && next.context.pid });
    render();
    renderSubjectEditor();
    window.dispatchEvent(new CustomEvent('nga:media-post-state', { detail: { context: state.context || null } }));
  }
  function currentFloorLabel() {
    const current = floorState.floors.find((floor) => floor.current || Number(floor.pid) === Number(state.context && state.context.pid));
    if (current) return current.kind === 'topic' ? '主题层' : current.lou + '楼';
    if (!state.context) return '楼层';
    return state.context.pid > 0 && state.context.lou >= 0 ? state.context.lou + '楼' : '主题层';
  }
  function renderFloorList() {
    if (!floorList || !floorTrigger) return;
    const query = String(floorSearch && floorSearch.value || '').trim().toLocaleLowerCase('zh-Hans-CN');
    const floors = floorState.floors.filter((floor) => !query || `${floor.label} ${floor.authorName || ''} ${floor.lou} ${floorSubject(floor)}`.toLocaleLowerCase('zh-Hans-CN').includes(query));
    floorTrigger.textContent = currentFloorLabel();
    floorTrigger.title = floorState.loading ? `正在读取楼层 ${floorState.loadedPages || 0}/${floorState.totalPages || '?'}` : '切换图片资源楼层';
    floorList.innerHTML = floors.length ? floors.map((floor) => {
      const subject = floorSubject(floor);
      const subjectRow = subject ? `<span class="media-floor-subject" title="${escapeHtml(subject)}">${escapeHtml(subject)}</span>` : '';
      return `<button type="button" role="option" data-floor-pid="${floor.pid}" aria-selected="${floor.current ? 'true' : 'false'}" class="media-floor-option${floor.current ? ' is-current' : ''}${floor.editability === 'denied' ? ' is-denied' : ''}"><span class="media-floor-place">${escapeHtml(floor.kind === 'topic' ? '主题层' : floor.lou + '楼')}</span><small>${escapeHtml(floor.authorName || '')}</small>${subjectRow}</button>`;
    }).join('') : `<div class="media-floor-empty">${floorState.loading ? '正在读取楼层…' : '没有匹配的楼层'}</div>`;
    floorRetry.hidden = !(floorState.failedPages && floorState.failedPages.length);
    floorRetry.textContent = floorState.failedPages && floorState.failedPages.length ? `重新读取楼层（${floorState.failedPages.length} 页失败）` : '重新读取楼层';
    updateInteractionState();
  }
  function applyFloorState(next) {
    floorState = { ...floorState, ...(next || {}), floors: Array.isArray(next && next.floors) ? next.floors : floorState.floors };
    renderFloorList();
  }
  async function loadFloors() {
    if (!hasImagePost()) return;
    applyFloorState({ loading: true, failedPages: [] });
    try {
      const result = await api.listMediaFloors();
      applyFloorState(result);
      if (result.partial) setStatus('部分楼层读取失败，可以在楼层菜单中重试', true);
    } catch (error) {
      if (!/加载已取消/.test(error.message)) {
        applyFloorState({ loading: false, complete: true, failedPages: [{ message: error.message }] });
        setStatus('读取楼层失败：' + error.message, true);
      }
    }
  }
  async function loadPost(requestedUrl = postUrl.value.trim()) {
    if (hasImagePost() && !await ensureSubjectSaved({ waitForCooldown: true })) return;
    const requestVersion = ++loadRequestVersion;
    postUrl.value = requestedUrl;
    try {
      setStatus('正在打开图片资源帖…');
      const result = await api.loadMediaPost(requestedUrl);
      const nextState = result.state || await api.mediaState();
      if (requestVersion !== loadRequestVersion) return;
      applyMediaState(nextState);
      setStatus('已打开图片资源帖：' + (result.context.subject || '未命名主题'));
      void loadFloors();
      return { ok: true, context: result.context };
    } catch (error) {
      if (requestVersion === loadRequestVersion) setStatus(error.message, true);
      return { ok: false, error: error.message || '无法打开图片资源帖' };
    }
  }
  // Shared upload core. Rejects instead of reporting, so callers outside this panel (such as a
  // drop onto an editor slot) can surface the reason in their own status area.
  async function runUpload(files, options = {}) {
    if (!files.length) throw new Error('\u6ca1\u6709\u53ef\u4e0a\u4f20\u7684\u56fe\u7247');
    if (!await ensureSubjectSaved({ waitForCooldown: true })) throw new Error('请先完成当前标题修改');
    if (operationBusy) throw new Error('\u6b63\u5728\u5904\u7406\u4e0a\u4e00\u6b65\u64cd\u4f5c\uff0c\u8bf7\u7a0d\u5019\u518d\u8bd5');
    if (Date.now() < cooldownUntil) throw new Error('NGA \u9650\u5236\u4fdd\u5b58\u9891\u7387\uff0c\u8bf7\u7a0d\u5019\u518d\u8bd5');
    applyOperationState({ busy:true, phase:'upload', message:'\u6b63\u5728\u4e0a\u4f20\u5e76\u4fdd\u5b58\u2026' });
    try {
      const payloads = [];
      for (const file of files) {
        applyOperationState({ busy:true, phase:'upload', message:`\u6b63\u5728\u5904\u7406\u56fe\u7247 ${payloads.length + 1}/${files.length}\u2026` });
        const prepared = await prepareImage(file);
        payloads.push({ dataUrl:prepared.dataUrl, mimeType:prepared.mimeType, originalName:prepared.fileName });
      }
      const toBanner = options.target === 'main';
      const result = toBanner ? await api.uploadMediaToBanner(payloads) : await api.uploadMedia(payloads);
      if (!toBanner) result.state ? applyMediaState(result.state) : await refresh();
      return result;
    } finally {
      if (operationBusy) applyOperationState({ busy:false, phase:'idle' });
    }
  }
  async function uploadFiles(files) {
    try { await runUpload(files); } catch (error) { setStatus(error.message, true); }
  }
  // Lets the editor panels upload a local file straight into a slot without duplicating the
  // prepare/upload/reconcile pipeline or bypassing the busy and cooldown guards.
  window.ngaImageManager = {
    // pid is 0 for the first post in a thread, so presence must be tested rather than truthiness.
    hasImagePost,
    async uploadImages(files, options) {
      const result = await runUpload(files, options);
      return (result && result.uploaded || []).map((entry) => entry && entry.attachment && entry.attachment.url).filter(Boolean);
    },
  };

  subjectDisplay?.addEventListener('click', beginSubjectEdit);
  subjectInput?.addEventListener('input', () => subjectInput.removeAttribute('aria-invalid'));
  subjectInput?.addEventListener('blur', () => { void commitSubjectEdit(); });
  subjectInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); void commitSubjectEdit(); }
    else if (event.key === 'Escape') { event.preventDefault(); cancelSubjectEdit(); }
  });
  dropzone.addEventListener('click', async (event) => {
    // fileInput.click() bubbles back through the dropzone. Ignore that synthetic click or the
    // native picker can immediately open again after the user cancels it.
    if (event.target === fileInput) return;
    if (await ensureSubjectSaved({ waitForCooldown: true })) fileInput.click();
  });
  fileInput.addEventListener('change', () => {
    const files = [...fileInput.files];
    fileInput.value = '';
    if (files.length) void uploadFiles(files);
  });
  ['dragenter','dragover'].forEach((type) => dropzone.addEventListener(type, (event) => { event.preventDefault(); dropzone.classList.add('dragover'); }));
  ['dragleave','drop'].forEach((type) => dropzone.addEventListener(type, (event) => { event.preventDefault(); dropzone.classList.remove('dragover'); }));
  dropzone.addEventListener('drop', (event) => uploadFiles([...event.dataTransfer.files].filter((file) => file.type.startsWith('image/'))));
  // Bumping the version drops any in-flight load so it cannot repopulate the cleared gallery.
  window.addEventListener('nga:media-reset', () => {
    loadRequestVersion += 1;
    state = { images: [], attachments: [] };
    floorState = { floors: [], loading: false, complete: true, failedPages: [] };
    subjectEditing = false;
    subjectSavePromise = null;
    bannerSubjectDraft = null;
    postUrl.value = '';
    hideHoverPreview();
    render();
    renderSubjectEditor();
    renderFloorList();
    // Whoever triggered the reset, the status bar has to stop naming the post that just went away.
    window.dispatchEvent(new CustomEvent('nga:media-post-state', { detail: { context: null } }));
    setStatus('尚未打开图片资源帖');
  });
  loadButton?.addEventListener('click', () => loadPost());
  changeButton?.addEventListener('click', async () => { if (await ensureSubjectSaved()) window.dispatchEvent(new CustomEvent('nga:open-post-setup')); });
  openExternalButton?.addEventListener('click', () => { if (state.context?.originalUrl) void api.openExternal(state.context.originalUrl); });
  refreshButton?.addEventListener('click', () => {
    if (!operationBusy && Date.now() >= cooldownUntil && hasImagePost()) void loadPost(postUrl.value.trim());
  });
  window.addEventListener('nga:refresh-media-post', () => {
    if (!operationBusy && Date.now() >= cooldownUntil && hasImagePost()) void loadPost(postUrl.value.trim());
  });
  emptySetupButton?.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('nga:open-post-setup'));
  });
  window.addEventListener('nga:default-media-post', async (event) => {
    const url = String(event.detail?.postUrl || '').trim();
    const result = url ? await loadPost(url) : { ok: false, error: '图片资源帖地址为空' };
    if (typeof event.detail?.resolve === 'function') event.detail.resolve(result);
  });
  api.onMediaFloors(applyFloorState);
  function closeFloorPopup() { if (!floorPopup || floorPopup.hidden) return; floorPopup.hidden = true; floorTrigger.setAttribute('aria-expanded', 'false'); }
  floorTrigger?.addEventListener('click', async () => {
    if (!await ensureSubjectSaved({ waitForCooldown: true })) return;
    const open = floorPopup.hidden;
    floorPopup.hidden = !open;
    floorTrigger.setAttribute('aria-expanded', String(open));
    if (open) { floorSearch.focus(); if (!floorState.floors.length && !floorState.loading) void loadFloors(); }
  });
  floorSearch?.addEventListener('input', renderFloorList);
  floorRetry?.addEventListener('click', () => void loadFloors());
  floorList?.addEventListener('click', async (event) => {
    const option = event.target.closest('[data-floor-pid]');
    if (!option || operationBusy) return;
    const previousPid = Number(state.context && state.context.pid) || 0;
    const nextPid = Number(option.dataset.floorPid) || 0;
    if (nextPid === previousPid) { closeFloorPopup(); return; }
    hoverPreviewSuspended = true;
    hideHoverPreview();
    closeFloorPopup();
    const floor = floorState.floors.find((item) => Number(item.pid) === nextPid);
    try {
      const result = await api.selectMediaFloor(nextPid);
      applyMediaState(result.state);
      applyFloorState({ floors: result.floors });
    } catch (error) {
      const label = floor ? (floor.kind === 'topic' ? '主题层' : floor.lou + '楼') : '所选楼层';
      announceOperation({ outcome: 'error', phase: 'switch-floor', message: `无法编辑${label}：${error.message}` });
      setStatus(`无法编辑${label}：${error.message}`, true);
      renderFloorList();
    } finally { hoverPreviewSuspended = false; }
  });
  async function createFloor() {
    if (!await ensureSubjectSaved({ waitForCooldown: true })) return;
    if (operationBusy || !hasImagePost() || !confirm('将发布一个新回复。')) return;
    closeFloorPopup();
    try {
      const result = await api.createMediaFloor();
      applyFloorState({ floors: result.floors || [] });
      if (result.state) applyMediaState(result.state);
      if (!result.switched) setStatus(result.message || '部分成功：楼层已创建，但暂时无法切换');
    } catch (error) { setStatus('新增楼层失败：' + error.message, true); }
  }
  floorAdd?.addEventListener('click', createFloor);
  window.addEventListener('nga:create-media-floor', createFloor);
  document.addEventListener('pointerdown', (event) => { if (floorPicker && !floorPicker.contains(event.target)) closeFloorPopup(); });
  gallery.addEventListener('dragstart', (event) => {
    const card=event.target.closest('.card');
    if(!card || event.target.closest('button,input')) return;
    const item=imageItems()[Number(card.dataset.index)];
    if(!item?.url || !event.dataTransfer) return;
    event.dataTransfer.effectAllowed='copy';
    hideHoverPreview();
    window.__ngaImageDragActive = true;
    const payload=JSON.stringify({url:item.url,previewUrl:imageCandidates(item)[0] || toImageUrl(item.url),identity:imageKey(item)});
    event.dataTransfer.setData('application/x-nga-image',payload);
    event.dataTransfer.setData('text/uri-list',imageCandidates(item)[0] || toImageUrl(item.url));
    event.dataTransfer.setData('text/plain',item.url);
    card.classList.add('dragging');
  });
  function closeImageMenu() { if (contextMenu) contextMenu.hidden = true; }
  function copyImageAddress(url, label) {
    if (!url || !navigator.clipboard?.writeText) return;
    navigator.clipboard.writeText(url).then(() => setStatus(`已复制${label}地址`)).catch(() => {});
  }
  async function deleteImage(item) {
    if (!item || !await ensureSubjectSaved({ waitForCooldown: true })) return;
    if (operationBusy || Date.now() < cooldownUntil || !confirm('确定删除这张图片吗？将同时从图片帖中移除。')) return;
    try {
      applyOperationState({ busy:true, phase:'delete', message:'正在删除并保存…' });
      const result = await api.deleteMedia({ aid:item.attachment && item.attachment.id, url:item.url });
      result && result.state ? applyMediaState(result.state) : await refresh();
    } catch (error) { setStatus(error.message, true); }
    finally { if (operationBusy) applyOperationState({ busy:false, phase:'idle' }); }
  }
  gallery.addEventListener('contextmenu', (event) => {
    const preview = event.target.closest('.preview');
    if (!preview || !contextMenu) return;
    const card = preview.closest('.card');
    const item = imageItems()[Number(card.dataset.index)];
    if (!item?.url) return;
    event.preventDefault();
    hideHoverPreview(); closeImageMenu();
    const variants=item.attachment?.variants||{};
    const choices=[['原图',item.url],['中等尺寸',variants.medium],['缩略图',variants.thumb],['小缩略图',variants.thumbSmall],['极小缩略图',variants.thumbTiny]].filter(choice=>choice[1]);
    contextMenu.innerHTML=choices.map((choice,index)=>`<button type="button" role="menuitem" data-copy-index="${index}">复制地址（${escapeHtml(choice[0])}）</button>`).join('')+'<div class="context-menu-separator" role="separator"></div><button type="button" role="menuitem" class="is-danger" data-delete-image>删除图片</button>';
    contextMenu.style.left=Math.min(event.clientX,innerWidth-220)+'px'; contextMenu.style.top=Math.min(event.clientY,innerHeight-220)+'px'; contextMenu.hidden=false;
    contextMenu.onclick=(menuEvent)=>{const copy=menuEvent.target.closest('[data-copy-index]'),remove=menuEvent.target.closest('[data-delete-image]');closeImageMenu();if(copy)copyImageAddress(choices[Number(copy.dataset.copyIndex)][1],choices[Number(copy.dataset.copyIndex)][0]);else if(remove)deleteImage(item);};
  });
  document.addEventListener('pointerdown', (event) => { if (contextMenu && !contextMenu.hidden && !contextMenu.contains(event.target)) closeImageMenu(); });
  window.addEventListener('blur', closeImageMenu);
  gallery.addEventListener('dragend', (event) => { event.target.closest('.card')?.classList.remove('dragging'); window.__ngaImageDragActive = false; });
  window.addEventListener('blur', () => { window.__ngaImageDragActive = false; });

  gallery.addEventListener('input', (event) => {
    const input = event.target.closest('input.name');
    if (!input || input.disabled || operationBusy || Date.now() < cooldownUntil) return;
    const card = input.closest('.card');
    const item = imageItems()[Number(card.dataset.index)];
    if (!item) return;
    item.name = input.value;
    api.nameMedia({ url:item.url, name:input.value })
      .then((result) => setStatus(result.message || '\u540d\u79f0\u5df2\u8bb0\u5f55\uff0c\u4fdd\u5b58\u5e16\u5b50\u65f6\u4e00\u5e76\u5199\u5165'))
      .catch((error) => setStatus(error.message, true));
  });

  gallery.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action="delete"]');
    if (!button || button.disabled || operationBusy || Date.now() < cooldownUntil) return;
    const card = button.closest('.card');
    const item = imageItems()[Number(card.dataset.index)];
    if (item) deleteImage(item);
  });
  window.addEventListener('nga:banner-subject-draft', (event) => {
    const context = event.detail && event.detail.context;
    bannerSubjectDraft = context && state.context && Number(context.tid) === Number(state.context.tid) ? context : null;
    renderSubjectEditor();
    renderFloorList();
  });
  window.addEventListener('nga:banner-subject-saved', (event) => {
    const context = event.detail && event.detail.context;
    if (!context || !state.context || Number(context.tid) !== Number(state.context.tid)) return;
    if (Number(context.pid || 0) === 0) {
      state = { ...state, context: { ...state.context, threadSubject: context.subject, ...(isTopicContext(state.context) ? { subject: context.subject } : {}) } };
    } else if (samePostIdentity(context, state.context)) {
      state = { ...state, context: { ...state.context, subject: context.subject } };
    }
    floorState = { ...floorState, floors: floorState.floors.map((floor) => samePostIdentity(floor, context) ? { ...floor, subject: context.subject } : floor) };
    if (samePostIdentity(bannerSubjectDraft, context)) bannerSubjectDraft = null;
    renderSubjectEditor();
    renderFloorList();
    window.dispatchEvent(new CustomEvent('nga:media-post-state', { detail: { context: state.context } }));
  });
  initHoverPreview();
  render();
  renderSubjectEditor();
  setStatus('\u8bf7\u5148\u5bfc\u5165\u5e16\u5b50');
  api.onSaveCooldown(applyCooldown);
  api.onMediaOperationState(applyOperationState);
  api.saveCooldownState().then(applyCooldown).catch(() => {});
})();
