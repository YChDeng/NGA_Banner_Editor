const fs=require('fs'),assert=require('assert');const test=require('node:test');const html=fs.readFileSync('src/index.html','utf8'),css=fs.readFileSync('src/app.css','utf8'),adapter=fs.readFileSync('src/editor-adapter.js','utf8'),renderer=fs.readFileSync('src/renderer.js','utf8');assert.match(html,/id="resourceSearch"/);assert.match(html,/id="resourceInspector"/);assert.match(css,/grid-template-rows:auto auto minmax\(0,1fr\) auto/);assert.doesNotMatch(css,/\.cm-editor/);assert.match(adapter,/editor\.api\.js/);for(const component of ['findController','contextmenu','bracketMatching'])assert.match(adapter,new RegExp(component));assert.doesNotMatch(adapter,/editor\.main\.js/);assert.match(adapter,/ResizeObserver/);assert.match(adapter,/contextmenu:false/);assert.match(renderer,/function resourceMatchesQuery/);assert.match(renderer,/function selectResource/);

assert.match(html,/id="resourceTooltip"/);
assert.match(fs.readFileSync('src/banner-model-view.js','utf8'),/ancestorNames/);
assert.doesNotMatch(renderer,/resource-breadcrumb/);
assert.match(renderer,/data-tooltip-kind/);
assert.match(renderer,/function initResourceTooltip/);
assert.doesNotMatch(renderer,/item.type === 'image' ? '??'/);

const renderer2=fs.readFileSync('src/renderer.js','utf8'),html2=fs.readFileSync('src/index.html','utf8'),css2=fs.readFileSync('src/app.css','utf8');assert.match(renderer2,/function renderLeafNode/);assert.match(renderer2,/data-node-kind=\"'\+escapeHtml\(item\.modelKind\)/);assert.match(renderer2,/data-lucide=/);assert.match(renderer2,/createIcons/);assert.doesNotMatch(renderer2,/codicon-device-camera|codicon-file-media/);assert.match(renderer2,/initResourceContextMenu/);assert.doesNotMatch(renderer2,/const rename = tokenIds/);assert.match(html2,/id=\"resourceContextMenu\"/);assert.match(css2,/top:calc\(var\(--depth,0\) \* var\(--tree-summary-height\)\)/);

const css3=fs.readFileSync('src/app.css','utf8'),renderer3=fs.readFileSync('src/renderer.js','utf8');assert.match(css3,/resource-fields input\[type="url"\]/);assert.match(css3,/resource-inspector .resource-url-input { width:100%; min-width:0; }/);assert.match(css3,/resource-detail-header strong {[^}]*font-size:11px/);assert.match(renderer3,/logicalPath=item\.logicalPath/);assert.match(renderer3,/name=item\.leafName/);assert.match(renderer3,/currentProjectedResourceById\.get\(selectedResourceId\)/);assert.doesNotMatch(renderer3,/logicalPath\.at\(-2\)|slotName=item\.slotName|currentModel\?\.blocks\.find\(block=>block\.logicalId/);assert.match(renderer3,/inspector-parent-placeholder/);assert.match(renderer3,/data-tooltip-kind="path"/);

const adapter4=fs.readFileSync('src/editor-adapter.js','utf8');assert.match(adapter4,/setTokensProvider/);assert.match(adapter4,/getInitialState/);assert.match(adapter4,/tokenizeLine/);assert.doesNotMatch(adapter4,/decorateSyntax/);assert.match(adapter4,/setModelMarkers/);

const imageManager=fs.readFileSync('src/image-manager.js','utf8'),appCss=fs.readFileSync('src/app.css','utf8');assert.ok(imageManager.includes('draggable="true"'));assert.ok(imageManager.includes('application/x-nga-image'));assert.ok(renderer3.includes('data-drop-target="image-slot"'));assert.ok(renderer3.includes('applyReplacements([{start:item.urlRange.start'));assert.ok(appCss.includes('resource-row[data-drop-target="image-slot"]'));

const mediaRenderer=fs.readFileSync('src/renderer.js','utf8'),mediaManager=fs.readFileSync('src/image-manager.js','utf8');assert.doesNotMatch(mediaRenderer,/function syncDefaultMediaPost/);assert.match(mediaRenderer,/nga:default-media-post/);assert.match(mediaManager,/nga:default-media-post/);assert.match(mediaManager,/loadRequestVersion/);assert.match(mediaManager,/loadPost\(url\)/);

const compactHtml=fs.readFileSync('src/index.html','utf8'),compactCss=fs.readFileSync('src/app.css','utf8'),compactRenderer=fs.readFileSync('src/renderer.js','utf8'),compactManager=fs.readFileSync('src/image-manager.js','utf8');assert.match(compactHtml,/class="toolbar main-toolbar"/);assert.match(compactHtml,/class="resource-tools" id="resourceTools" hidden/);assert.doesNotMatch(compactHtml,/class="resource-panel-title"/);assert.doesNotMatch(compactRenderer,/共 ' \+ resources\.length/);assert.match(compactRenderer,/resourceTools\.hidden = codeActive/);assert.match(compactRenderer,/const openedMessage = '已打开版头帖：'/);assert.match(compactCss,/\.post-status \{ display:none; \}/);assert.match(compactHtml,/id="imageManagerHoverPreview"/);assert.match(compactManager,/function initHoverPreview/);assert.match(compactManager,/data-preview-url/);assert.match(compactCss,/--checkerboard:/);assert.match(compactCss,/resource-tooltip img[^}]*background:var\(--checkerboard\)/);assert.match(compactCss,/resource-hover-preview[^}]*background:\s*var\(--checkerboard\)/);

const imageCss=fs.readFileSync('src/image-manager.css','utf8');assert.match(imageCss,/\.image-gallery \.preview \{[^}]*display:flex[^}]*height:112px/);assert.match(imageCss,/\.image-gallery \.preview img \{[^}]*max-width:100%[^}]*max-height:100%/);assert.match(compactCss,/resource-tooltip img[^}]*max-width:100%[^}]*max-height:132px/);assert.match(compactManager,/hideHoverPreview\(\);\n    window\.__ngaImageDragActive = true/);assert.match(compactRenderer,/if\(!target\)\{event\.dataTransfer\.dropEffect='none';return;\}/);

const previewRenderer=fs.readFileSync('src/renderer.js','utf8');assert.match(previewRenderer,/opt:4\|1\|32768/);assert.doesNotMatch(previewRenderer,/opt:4\|1\|16\|32768/);assert.doesNotMatch(previewRenderer,/inTopImg:\[0,0\]/);

test('numeric style controls support thousandth precision', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  assert.match(renderer,/\{ min: '0\.001', step: '0\.001' \}/);
  assert.doesNotMatch(renderer,/step: 'any'/);
});

test('quick sorting, common posts, export, browser actions and workspace restore are wired', () => {
  const html = fs.readFileSync('src/index.html', 'utf8');
  const chrome = fs.readFileSync('src/chrome.css', 'utf8');
  const renderer = fs.readFileSync('src/renderer.js', 'utf8');
  const imageManager = fs.readFileSync('src/image-manager.js', 'utf8');
  const main = fs.readFileSync('src/main.js', 'utf8');
  const preload = fs.readFileSync('src/preload.js', 'utf8');
  const defaults = JSON.parse(fs.readFileSync('src/default-saved-posts.json', 'utf8'));
  assert.match(html, /id="simpleResourceSort"/);
  assert.match(chrome, /\.simple-catalog-dir > \.simple-tree-row \{[^}]*position:sticky[^}]*top:calc\(var\(--depth,0\)/);
  assert.match(renderer, /SIMPLE_SORT_STORAGE_KEY = 'simpleResourceSortMode'/);
  assert.match(renderer, /simpleResourceSortMode === 'name-desc'/);
  assert.match(html, /id="exportPost"[^>]*title="导出帖子代码到本地"/);
  assert.match(html, /id="exportPost" class="banner-action toolbar-icon-action"[^>]*aria-label="导出帖子"[^>]*><i[^>]*data-lucide="download"[^>]*><\/i><\/button>/);
  assert.match(html, /id="openBannerExternal"[^>]*title="在浏览器中打开"/);
  assert.match(html, /id="reimportPost" class="banner-action toolbar-icon-action"[^>]*aria-label="重新读取"[^>]*><i[^>]*data-lucide="refresh-cw"[^>]*><\/i><\/button>/);
  assert.match(html, /id="openImageExternal"[^>]*title="在浏览器中打开"/);
  assert.match(html, /id="imageManagerChange"[^>]*title="打开帖子"/);
  assert.match(preload, /exportPost: \(payload\) => ipcRenderer\.invoke\('post:export', payload\)/);
  assert.match(main, /ipcMain\.handle\('post:export'/);
  assert.match(imageManager, /openExternalButton.*api\.openExternal/s);
  assert.deepEqual(defaults.map((item) => item.title), ['鸣潮', '星塔旅人', '手综', '游综']);
  assert.match(renderer, /SAVED_POSTS_STORAGE_KEY = 'savedPostsV1'/);
  assert.match(renderer, /LAST_WORKSPACE_STORAGE_KEY = 'lastWorkspaceV1'/);
  assert.match(renderer, /async function restoreLastWorkspace/);
  assert.match(renderer, /await importBannerPost\(workspace\.bannerUrl\)[\s\S]*requestMediaPostLoad\(workspace\.imageUrl\)/);
});

test('the preview reproduces NGA post typography without app box-model leakage', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  assert.match(css,/\.preview-content \{[^}]*font-size: 1\.085em;[^}]*line-height: 1\.9em;[^}]*overflow-wrap: break-word;[^}]*word-break: break-all;/);
  assert.match(css,/\.preview-content,\s*\.preview-content \* \{\s*box-sizing: content-box;/);
  assert.match(css,/\.preview-content \.fixblk div\[style\*="display:inline-block"\]\[style\*="font-size:"\] \{\s*vertical-align: top;/);
});

const statusHtml=fs.readFileSync('src/index.html','utf8'),statusRenderer=fs.readFileSync('src/renderer.js','utf8'),statusMain=fs.readFileSync('src/main.js','utf8'),statusPreload=fs.readFileSync('src/preload.js','utf8');for(const id of ['mainPostStatus','mediaPostStatus','errorStatus','loginStatus','loginGate','postSetupGate'])assert.match(statusHtml,new RegExp('id=\"'+id+'\"'));assert.match(statusRenderer,/function updateStatusbar/);assert.match(statusRenderer,/function lockWorkspace/);assert.match(statusRenderer,/appShell\.inert = !authenticated \|\| !postSetupGate\.hidden/);assert.match(statusMain,/function requireNgaAuth/);assert.match(statusMain,/loginSuccessOverlayScript/);assert.match(statusPreload,/onAuthState/);assert.match(statusPreload,/onLoginSuccess/);

const finalHtml=fs.readFileSync('src/index.html','utf8'),finalCss=fs.readFileSync('src/app.css','utf8'),finalRenderer=fs.readFileSync('src/renderer.js','utf8');assert.match(finalHtml,/<main class="app-shell"[\s\S]*?<section class="workbench-pane"[\s\S]*?<\/section>\s*<footer id="statusbar"/);assert.doesNotMatch(finalHtml,/class="global-bar"|class="preview-toolbar"/);assert.match(finalCss,/\.app-shell \{ grid-template-rows:min\(25em,calc\(100vh - 249px\)\) 5px minmax\(220px,1fr\) 24px; \}/);assert.doesNotMatch(finalCss,/\.statusbar \{[^}]*background:var\(--vscode-status\)/);assert.match(finalCss,/\.statusbar-warning::before/);assert.match(finalCss,/\.statusbar-errors\.is-error::before/);assert.match(finalRenderer,/function updateStatusbar/);assert.match(finalRenderer,/updateResourceList\(text\)/);
const syncMain=fs.readFileSync('src/main.js','utf8'),syncPreload=fs.readFileSync('src/preload.js','utf8');assert.match(syncMain,/media:content', \{ content: mainPostContext\.content, attachments: mainPostContext\.attachments/);assert.match(syncPreload,/onMediaContent: \(callback\) => ipcRenderer\.on\('media:content', \(_event, context\) => callback\(context\)\)/);assert.match(finalRenderer,/\.\.\.\(typeof context === 'object' \? context : \{\}\), content/);assert.match(finalRenderer,/const bodyChanged = content !== publishedContent/);assert.match(finalRenderer,/if \(bodyChanged\) \{\s*setSourceValue\(content\);\s*resetWorkspaceHistory\(\);/);assert.match(finalRenderer,/else if \(subjectCommitted\) \{\s*subjectUndoStack\.length = 0;\s*subjectRedoStack\.length = 0;/);



const finalMain=fs.readFileSync('src/main.js','utf8'),finalPreload=fs.readFileSync('src/preload.js','utf8');assert.match(finalHtml,/id="errorStatus"/);assert.doesNotMatch(finalHtml,/pinnedErrorStatus|pinnedImageWarning/);assert.doesNotMatch(finalRenderer,/validatePinnedRender|refreshQuotaMetadata|collectPinnedImageReferences|inTopImg/);assert.doesNotMatch(finalMain,/quota:image-metadata|imageQuotaMetadata/);assert.doesNotMatch(finalPreload,/imageQuotaMetadata/);

const colorRenderer=fs.readFileSync('src/renderer.js','utf8'),colorCss=fs.readFileSync('src/app.css','utf8');assert.match(colorRenderer,/renderColorField\(field\.label, field\.value, field\.range, field\.kind === 'color-alpha'\)/);assert.match(colorRenderer,/data-edit-kind="color-alpha"/);assert.match(colorRenderer,/maxlength="7"/);assert.match(colorCss,/\.color-swatch-input::-webkit-color-swatch/);assert.match(colorCss,/appearance: none/);

const alphaRenderer=fs.readFileSync('src/renderer.js','utf8'),alphaCss=fs.readFileSync('src/app.css','utf8'),undoAdapter=fs.readFileSync('src/editor-adapter.js','utf8');assert.doesNotMatch(alphaRenderer,/color-alpha-control/);assert.match(alphaRenderer,/color-alpha-range/);assert.match(alphaRenderer,/data-color-alpha="1"/);assert.match(alphaCss,/\.color-alpha-preview-fill/);assert.match(alphaCss,/height: 34px/);assert.match(undoAdapter,/undo:\(\)=>model\.undo\(\)/);assert.match(undoAdapter,/redo:\(\)=>model\.redo\(\)/);assert.match(undoAdapter,/canUndo:\(\)=>model\.canUndo\(\)/);assert.match(undoAdapter,/getHistoryVersion:\(\)=>model\.getAlternativeVersionId\(\)/);assert.match(alphaRenderer,/function initBbcodeUndoRouting/);assert.match(alphaRenderer,/event\.target === bannerSubjectInput/);assert.match(alphaRenderer,/event\.stopPropagation\(\)/);assert.match(alphaRenderer,/function restoreWorkspaceHistory/);

const simpleHtml=fs.readFileSync('src/index.html','utf8'),simpleRenderer=fs.readFileSync('src/renderer.js','utf8'),simpleCss=fs.readFileSync('src/app.css','utf8');for(const id of ['simpleModeTab','simpleModePanel','simpleBlockList','simpleInspector'])assert.equal((simpleHtml.match(new RegExp('id="'+id+'"','g'))||[]).length,1);for(const name of ['simpleBlockVisible','rebuildSimpleMode','renderSimpleInspector','renderSimpleSlot'])assert.equal((simpleRenderer.match(new RegExp('function '+name,'g'))||[]).length,1);assert.match(simpleRenderer,/simpleDirectoryOpenState.has\(child.key\)\?simpleDirectoryOpenState.get\(child.key\):!child.isSystemUncategorized/);assert.doesNotMatch(simpleRenderer,/return !node\.isSystemUncategorized/);assert.match(simpleRenderer,/const visible=currentModel\.blocks\.filter\(block=>!block\.hiddenInSimpleMode\)/);assert.doesNotMatch(simpleRenderer,/!block\.virtual&&!block\.hiddenInSimpleMode/);assert.match(simpleRenderer,/function directSimpleResources/);assert.match(simpleRenderer,/block\.children\.filter\(child=>child\.isLeaf\)\.flatMap\(child=>filteredResources\(child\.resources/);assert.match(simpleRenderer,/renderResourceEditor\(item,\{simple:true\}\)/);assert.match(simpleRenderer,/function renderImageEditor\(item, options = \{\}\)/);assert.match(simpleRenderer,/!options\.simple && item\.params/);assert.match(simpleRenderer,/simple-image-clear/);assert.match(simpleCss,/\.simple-workspace/);assert.doesNotMatch(simpleRenderer,/color-alpha-popover|data-alpha-picker-toggle|toggleAlphaPicker/);assert.match(simpleRenderer,/color-alpha-inline/);assert.match(simpleRenderer,/data-edit-kind="color-alpha-range"/);

const simpleTreeRenderer=fs.readFileSync('src/renderer.js','utf8'),simpleTreeCss=fs.readFileSync('src/app.css','utf8');assert.match(simpleTreeRenderer,/function renderSimpleBlockTree/);assert.match(simpleTreeRenderer,/class=\"catalog-dir simple-catalog-dir/);assert.match(simpleTreeRenderer,/simpleDirectoryOpenState/);assert.match(simpleTreeRenderer,/function renderSimpleBlockIcons/);for(const icon of ['image','type','link','settings-2'])assert.match(simpleTreeRenderer,new RegExp(icon));assert.match(simpleTreeRenderer,/directSimpleResources\(block\)/);assert.doesNotMatch(simpleTreeCss,/\.simple-block-row/);assert.match(simpleTreeCss,/\.simple-catalog-dir\.is-active > \.simple-tree-row/);assert.match(simpleTreeRenderer,/const dropAttrs=item\.type==='image'\?' data-drop-target=\"image-slot\" data-drop-stable-id=/);assert.match(simpleTreeRenderer,/advancedModePanel\.contains\(node\) \|\| simpleModePanel\.contains\(node\)/);assert.match(simpleTreeRenderer,/const dropWorkspace = document\.querySelector\('\.editor-pane'\)/);

const previewDropRenderer=fs.readFileSync('src/renderer.js','utf8'),previewDropCss=fs.readFileSync('src/app.css','utf8');assert.match(previewDropRenderer,/const leftSpace=anchorRect\.left-margin-gap, rightSpace=window\.innerWidth-anchorRect\.right-margin-gap/);assert.match(previewDropRenderer,/const overlapsAnchor=left<anchorRect\.right\+gap&&left\+width>anchorRect\.left-gap/);assert.doesNotMatch(previewDropRenderer,/const resourceRect = resourceList\.getBoundingClientRect\(\)/);assert.match(previewDropCss,/\.simple-slot-card\[data-drop-target="image-slot"\]\.is-drop-target/);assert.match(previewDropCss,/\.resource-detail\[data-drop-target="image-slot"\]\.is-drop-target, \.simple-slot-card/);assert.match(previewDropRenderer,/dropWorkspace\.querySelectorAll\('\.is-drop-target'\)/);assert.match(previewDropRenderer,/addEventListener\('dragend',clear\)/);

const leafTreeRenderer=fs.readFileSync('src/renderer.js','utf8'),leafTreeCss=fs.readFileSync('src/app.css','utf8');assert.match(leafTreeRenderer,/function visibleSimpleChildBlocks/);assert.match(leafTreeRenderer,/hasChildren=childBlocks\.length>0/);assert.match(leafTreeRenderer,/simple-tree-spacer/);assert.match(leafTreeRenderer,/hasChildren\?'<div class="simple-tree-children"/);assert.match(leafTreeCss,/\.simple-tree-row/);assert.doesNotMatch(leafTreeRenderer,/<details class="catalog-dir simple-catalog-dir/);

const occupancyRenderer=fs.readFileSync('src/renderer.js','utf8');assert.match(occupancyRenderer,/occupancyTone\(items\.filter\(item=>item\.type===type\)\)/);assert.match(occupancyRenderer,/label=metadata\.label\+'：'\+tone\.label/);assert.match(occupancyRenderer,/<span class="simple-block-icons">/);assert.doesNotMatch(occupancyRenderer,/simple-block-icons '\+tone\.className/);assert.match(occupancyRenderer,/warnings=item\.errors\?\.length\?'<div class="resource-item-errors">'/);assert.match(occupancyRenderer,/renderResourceEditor\(item\)\+warnings/);

const renameRenderer=fs.readFileSync('src/renderer.js','utf8');assert.match(renameRenderer,/function renameReplacements/);assert.match(renameRenderer,/expected:token.name/);assert.match(renameRenderer,/attach\(simpleBlockList\)/);assert.match(renameRenderer,/snapshot=context/);assert.match(renameRenderer,/blur',\(\)=>finish\(true\)/);assert.match(fs.readFileSync('src/banner-model-view.js','utf8'),/renameDescriptor: descriptor/);

const renameSelectionRenderer=fs.readFileSync('src/renderer.js','utf8');assert.match(renameSelectionRenderer,/function currentSelectionHint/);assert.match(renameSelectionRenderer,/function predictRenameSelectionHint/);assert.match(renameSelectionRenderer,/restoreSelectionFromHint\(selectionHint\)/);assert.match(renameSelectionRenderer,/sourceStart:resource\.range\?\.start/);assert.match(renameSelectionRenderer,/simpleInspectorScrollTop:simpleInspector\.scrollTop/);assert.match(renameSelectionRenderer,/descriptor\.kind==='Block'/);assert.match(renameSelectionRenderer,/data\.tooltipKind!=='path'/);assert.doesNotMatch(renameSelectionRenderer,/data-tooltip-kind="path"[^>]*data-tooltip-value/);


test('image manager uses reconciled candidates with delegated fallback status', () => {
  const manager=fs.readFileSync('src/image-manager.js','utf8'), css=fs.readFileSync('src/image-manager.css','utf8'), main=fs.readFileSync('src/main.js','utf8');
  assert.match(manager,/function imageCandidates\(item, mode = 'card'\)/); assert.match(manager,/mode === 'hover'[\s\S]*variants\.medium[\s\S]*variants\.thumb/); assert.match(manager,/data-hover-candidates/); assert.match(manager,/activeCandidates = JSON\.parse\(preview\.dataset\.hoverCandidates/); assert.match(manager,/data-candidates=\"\$\{escapeHtml\(JSON\.stringify\(candidates\)\)\}\"/); assert.match(manager,/<img src=\"\$\{first\}\" alt=\"\" loading=\"lazy\" decoding=\"async\"><span/); assert.match(manager,/addEventListener\('error'/); assert.match(manager,/load-failed/); assert.match(manager,/图片加载失败/);
  assert.doesNotMatch(manager,/<article class="card" title="图片"/);
  assert.match(manager,/<article class="card" aria-label="图片"/);
  assert.match(manager,/class="delete-image icon-cross"[^>]*title="删除图片"/);
  assert.match(manager,/gallery\.addEventListener\('mouseover'[\s\S]*?closest\('\.preview'\)[\s\S]*?loadNext\(\)/);
  assert.match(css,/\.preview\.load-failed/); assert.match(main,/session: getNgaSession\(\)/); assert.match(main,/isImg: data\.isImg/);
});

// Chromium cannot complete a TLS handshake with NGA's image CDN, so attachments must never be
// requested over https by the renderer; they go through the main-process nga-img proxy.
test('attachment urls are routed through the nga-img proxy scheme', () => {
  const manager=fs.readFileSync('src/image-manager.js','utf8'), renderer=fs.readFileSync('src/renderer.js','utf8');
  const shim=fs.readFileSync('src/nga-shim.js','utf8'), html=fs.readFileSync('src/index.html','utf8');
  for (const source of [manager, renderer]) {
    assert.match(source,/const ATTACH_BASE = 'nga-img:\/\/img\.nga\.cn\/attachments'/);
    assert.match(source,/if \(NGA_ATTACH_ORIGIN_RE\.test\(/);
    assert.doesNotMatch(source,/'https:\/\/img\.nga\.178\.com/);
  }
  assert.match(shim,/nga-img:\/\/img\.nga\.cn\/attachments/);
  assert.match(html,/img-src[^;]*nga-img:/);
  assert.doesNotMatch(manager,/sourceHost/);
  assert.match(manager,/values\.map\(toImageUrl\)/);
  const re=(0,eval)(manager.match(/const NGA_ATTACH_ORIGIN_RE = (\/.*\/i);/)[1]);
  for (const url of ['https://img.ngacn.cc/attachments/mon_202607/10/a.webp','http://img4.nga.178.com/attachments/mon_202607/10/a.webp','https://imgs.nga.cn/attachments/mon_202607/10/a.webp','nga-img://img.nga.178.com/attachments/mon_202607/10/a.webp']) {
    assert.ok(re.test(url), `must rewrite ${url}`);
    assert.equal('nga-img://img.nga.cn/attachments/' + url.replace(re,''), 'nga-img://img.nga.cn/attachments/mon_202607/10/a.webp');
  }
  assert.ok(!re.test('https://example.com/attachments/mon_202607/10/a.webp'));
});

test('thumbnails hug the picture so the checkerboard marks only transparent pixels', () => {
  const css=fs.readFileSync('src/app.css','utf8'), managerCss=fs.readFileSync('src/image-manager.css','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  // A fixed-size box plus object-fit letterboxes the image and paints the checkerboard past it.
  assert.doesNotMatch(css,/\.simple-image-preview \.resource-thumb \{[^}]*width:7em/);
  assert.match(css,/\.simple-image-preview \{[^}]*display:inline-flex;[^}]*width:7em; height:4em/);
  assert.match(css,/\.simple-image-preview \.resource-thumb \{[^}]*flex:none/);
  assert.match(css,/\.resource-thumb \{[^}]*max-width: 7em;[^}]*max-height: 4em;[^}]*background: var\(--checkerboard\)/s);
  assert.match(managerCss,/\.image-gallery \.preview img \{[^}]*flex:none;[^}]*background:var\(--checkerboard\)/);
  assert.doesNotMatch(managerCss,/\.image-gallery \.preview img \{[^}]*object-fit:contain/);
  assert.match(renderer,/resource-thumb-empty-marker" aria-hidden="true">NO IMAGE</);
  assert.doesNotMatch(css,/\.resource-thumb-empty \{[^}]*var\(--checkerboard\)/s);
});

test('theme tokens and control affordances survive dark mode', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  // The unconditional :root later in the file overrides the first dark block, so the dark
  // override that follows it must re-declare every token it clobbers.
  const dark=css.match(/@media \(prefers-color-scheme:dark\) \{ :root \{([^}]*)\}/)[1];
  for (const token of ['--color-error:', '--color-error-strong:', '--color-icon-empty:']) assert.ok(dark.includes(token), `dark theme must set ${token}`);
  assert.match(css,/\.resource-icon\.is-empty[^{]*\{ color:var\(--color-icon-empty\)/);
  assert.equal(css.match(/\.statusbar-errors\.is-error \{/g).length, 1);
  assert.doesNotMatch(css,/border-color:#94a3b8/);
  assert.match(css,/\.dir-system-mark \{/);
});

test('file picker stays keyboard reachable', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  assert.doesNotMatch(css,/\.image-dropzone input \{ display: none; \}/);
  assert.match(css,/\.image-dropzone input \{[\s\S]*?clip-path: inset\(50%\)/);
  assert.match(css,/\.image-dropzone:focus-within/);
  assert.match(manager,/if \(event\.target === fileInput\) return;/);
  assert.match(manager,/const files = \[\.\.\.fileInput\.files\];[\s\S]*fileInput\.value = '';[\s\S]*if \(files\.length\) void uploadFiles\(files\)/);
});

test('color fields expose names and the alpha slider keeps focus across re-renders', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  assert.match(renderer,/type="range"[^>]*data-edit-kind="color-alpha-range" data-focus-key="range:/);
  assert.equal(renderer.match(/class="color-swatch-input" type="color" aria-label="/g).length, 2);
  assert.equal(renderer.match(/class="color-hex-input" aria-label="/g).length, 2);
  assert.match(renderer,/class="resource-thumb-link" aria-label="/);
  // Reclassifying the live control made a failed write send the raw percentage to the source.
  assert.doesNotMatch(renderer,/control\.dataset\.editKind = 'range'/);
  assert.doesNotMatch(renderer,/postStatus\.textContent = '\u767b\u5f55\u72b6\u6001\u68c0\u67e5\u5931\u8d25/);
});

test('batch upload saves and reconciles once for the whole selection', () => {
  const main=fs.readFileSync('src/main.js','utf8'), manager=fs.readFileSync('src/image-manager.js','utf8');
  assert.match(main,/async function uploadAttachmentFile\(payload, context/);
  assert.match(main,/async function confirmUploadedAttachments\(identities/);
  assert.doesNotMatch(main,/confirmUploadedAttachment\(/);
  // Scope the count to the batch function: other mutations legitimately save too.
  const batch=main.slice(main.indexOf('async function uploadAttachments'), main.indexOf('async function deleteAttachment'));
  assert.ok(batch.length > 0);
  assert.equal((batch.match(/await saveContext\(/g)||[]).length, 1);
  assert.equal((batch.match(/confirmUploadedAttachments\(/g)||[]).length, 1);
  const perFile=main.slice(main.indexOf('async function uploadAttachmentFile'), main.indexOf('async function uploadAttachments'));
  assert.doesNotMatch(perFile,/saveContext\(/);
  assert.match(main,/IMAGE_UPLOAD_TIMEOUT_PER_FILE_MS/);
  assert.match(main,/runImmediateImageMutation\(label, operation, timeoutMs = IMAGE_OPERATION_TIMEOUT_MS\)/);
  assert.match(manager,/await api\.uploadMedia\(payloads\)/);
});

test('status bar refreshes do not rewrite unchanged items', () => {
  const src=fs.readFileSync('src/renderer.js','utf8');
  // Rewriting a label or title restarts Chromium's tooltip dwell timer. The bar refreshes on every
  // render and every setStatus call, so unconditional writes made the hover tip fire only when the
  // app happened to be idle.
  const helper=src.match(/function setStatusbarItem\(item, text, tooltip\) \{[\s\S]*?\n  \}/);
  assert.ok(helper,'status bar writes must go through a comparing helper');
  // Native title tooltips are cancelled by the very DOM churn this bar produces, so the items feed
  // the app's own tooltip, which is driven by a JS timer instead.
  assert.match(helper[0],/dataset\.tooltipPath/);
  assert.ok(!/setAttribute\('title'/.test(helper[0]),'must not fall back to native title tooltips');
  assert.match(src,/document\.addEventListener\('pointerover'[\s\S]*closest\?\.\(selector\)/);
  const body=src.match(/function updateStatusbar\(\) \{[\s\S]*?\n  \}/)[0];
  for (const id of ['mainPostStatus','mediaPostStatus','errorStatus','loginStatus']) {
    assert.ok(!new RegExp(id+'\\.(textContent|title) =').test(body),`${id} must not be written directly`);
    assert.ok(body.includes('setStatusbarItem('+id+','),`${id} must route through the helper`);
  }
  // Behavioural check: a repeat refresh must touch nothing at all.
  const setStatusbarItem=new Function('return '+helper[0].replace('function setStatusbarItem','function'))();
  let writes=0;
  const store={text:null,tip:null};
  const dataset={get tooltipPath(){return store.tip;},set tooltipPath(v){writes++;store.tip=v;}};
  const item={get textContent(){return store.text;},set textContent(v){writes++;store.text=v;},dataset};
  setStatusbarItem(item,'主帖子：A','url-a');
  assert.equal(writes,2,'the first paint writes both fields');
  writes=0;
  for(let i=0;i<25;i++) setStatusbarItem(item,'主帖子：A','url-a');
  assert.equal(writes,0,'an unchanged refresh must not touch the DOM');
  setStatusbarItem(item,'主帖子：B','url-a');
  assert.equal(writes,1,'only the changed field is written');
  setStatusbarItem(item,'主帖子：B','url-b');
  assert.equal(writes,2);
});

test('all transient feedback surfaces in the one status bar', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const css=fs.readFileSync('src/app.css','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  // The image panel's own status line is gone; it reports through the shared bar instead.
  assert.ok(!/imageStatus/.test(html+manager+css),'the panel status line must be fully removed');
  assert.ok(!/image-post-loader/.test(html+css),'its container must be removed too');
  assert.match(manager,/function setStatus\(text, error\) \{ window\.dispatchEvent\(new CustomEvent\('nga:status'/);
  assert.match(renderer,/addEventListener\('nga:status',\s*\(event\) => setStatus\(/);
  assert.match(html,/<output id="statusMessage" class="statusbar-message"/);
  assert.match(html,/aria-live="polite"/,'the live region must be announced');
  // Non-error notes clear themselves; failures stay until replaced.
  const show=renderer.match(/function showStatusMessage\(message, severity\) \{[\s\S]*?\n  \}/)[0];
  assert.match(show,/clearTimeout\(statusMessageTimer\)/);
  assert.match(show,/severity !== 'error'/,'errors must not auto-clear');
  assert.match(css,/\.statusbar-message \{[^}]*flex:1 1 auto/);
  assert.match(css,/\.statusbar-message\[data-severity="error"\]/);
  // Removing the loader row must leave the panel grid matching its remaining children.
  const grid=css.match(/\.embedded-image-manager \{[^}]*grid-template-rows:([^;]+);/)[1];
  assert.equal(grid.trim(),'auto auto minmax(0, 1fr)','a stale row would stop the gallery filling');
  assert.equal((html.match(/<section[^>]*class="[^"]*image-(dropzone|gallery)/g)||[]).length+1,3);
});

test('a post without an id reads as not imported, and not having one is not an error', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  const loaded=renderer.match(/function loadedPost\(context\) \{[\s\S]*?\n  \}/)[0];
  const isLoaded=new Function('return '+loaded.replace('function loadedPost','function'))();
  assert.equal(isLoaded(null),null);
  assert.equal(isLoaded({ originalUrl:'', subject:'' }),null,'a half-built context is not a post');
  assert.equal(isLoaded({ tid:1 })?.tid,1);
  assert.equal(isLoaded({ pid:0 })?.pid,0,'pid 0 is a real post');
  assert.match(renderer,/postStatusText\(loadedPost\(currentMediaContext\)/);
  assert.match(renderer,/postStatusText\(loadedPost\(currentPostContext\)/);
  // Starting with no picture post is normal, so it must not be counted as an error.
  const refresh=manager.match(/async function refresh\(\) \{[\s\S]*?\n  \}/)[0];
  assert.match(refresh,/if \(!\/[^/]+\/\.test\(error\.message\)\) setStatus\(error\.message, true\)/);
  assert.match(refresh,/applyMediaState\(next\)/);
  assert.match(manager,/context: state\.context \|\| null/,'no synthetic stand-in context');
  assert.ok(!/originalUrl: postUrl\.value/.test(manager),'the stand-in produced "tid=undefined"');
});

test('refreshing a post context keeps the address it was imported from', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  // Both refreshes synthesise a descriptor from ids alone. getPostContext copies originalUrl
  // straight off that descriptor, so omitting it silently drops the address on every save and
  // every upload, and the status bar then contradicts itself.
  assert.match(main,/originalUrl: parsed\.originalUrl/,'the field is taken from the descriptor');
  const calls=[...main.matchAll(/(?:getPostContext|openEditablePostContext)\(\s*\{([^}]*)\}/g)].map((m)=>m[1]);
  const synthesised=calls.filter((args)=>/action: 'modify'/.test(args));
  assert.ok(synthesised.length >= 5,'banner, image, upload and floor-switch paths must keep originalUrl');
  for (const args of synthesised) assert.match(args,/originalUrl:/,`descriptor drops originalUrl: ${args.trim()}`);
});

test('the post label and its tooltip never disagree about being imported', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const fn=renderer.match(/function postStatusText\(context, label, hint\) \{[\s\S]*?\n  \}/)[0];
  const postStatusText=new Function('return '+fn.replace('function postStatusText','function'))();
  const missing=postStatusText({ tid:47128398, subject:'WW_3.5_GALLERY' },'图片','图片资源帖');
  assert.match(missing.text,/WW_3\.5_GALLERY/);
  assert.ok(!/未导入/.test(missing.tooltip),'a named post must not be described as not imported');
  const full=postStatusText({ tid:1, subject:'S', originalUrl:'https://bbs.nga.cn/read.php?tid=1' },'图片','图片资源帖');
  assert.equal(full.tooltip,'https://bbs.nga.cn/read.php?tid=1');
  const titledReply=postStatusText({ tid:7, pid:8, subject:'回复标题' },'版头帖','版头帖子');
  assert.equal(titledReply.text,'版头帖：回复标题');
  const untitledReply=postStatusText({ tid:7, pid:8, subject:'  ' },'版头帖','版头帖子');
  assert.equal(untitledReply.text,'版头帖：tid=7');
  const none=postStatusText(null,'图片','图片资源帖');
  assert.equal(none.text,'图片：未设置');
  assert.match(none.tooltip,/尚未打开图片资源帖/);
  // Clearing the panel must also clear the bar, whoever triggered it.
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  const reset=manager.match(/addEventListener\('nga:media-reset'[\s\S]*?\n  \}\);/)[0];
  assert.match(reset,/nga:media-post-state[\s\S]*?context: null/);
});

test('a guest visit to NGA does not count as being signed in', async () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const body=main.match(/async function hasNgaCookie\(\) \{[\s\S]*?\n\}/)[0];
  const build=(cookies)=>new Function('getNgaSession',`${body}\nreturn hasNgaCookie;`)(()=>({ cookies:{ get: async () => cookies } }));
  // Captured from a real signed-out visit: NGA issues a full cookie set, uid included.
  const guest=[
    { name:'lastvisit', value:'1787663651' },
    { name:'ngaPassportUid', value:'guest06a8d95237ac64' },
    { name:'guestJs', value:'1787663646_1y4h2cp' },
    { name:'bbsmisccookies', value:'%7B%22uisetting%22' },
  ];
  assert.equal(await build(guest)(),false,'a guest ticket must not pass as an account');
  // The old check accepted any NGA-looking cookie name, which is why this ever passed.
  assert.ok(guest.some((c)=>/uid|cid|nga/i.test(c.name)),'the old check would have accepted this');
  assert.equal(await build([...guest,{ name:'ngaPassportUid', value:'42931677' }])(),true,
    'a real uid alongside a guest copy must still count');
  assert.equal(await build([{ name:'ngaPassportUid', value:'42931677' },{ name:'ngaPassportCid', value:'tok' }])(),true);
  assert.equal(await build([])(),false,'no cookies means signed out');
});

test('login state is confirmed with the server, with cookies only as a fallback', async () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const pieces=[main.match(/async function hasNgaCookie\(\) \{[\s\S]*?\n\}/)[0],
    main.match(/const SIGNED_IN_PROBE_URL = [^\n]*/)[0],
    main.match(/async function verifySignedIn\(\) \{[\s\S]*?\n\}/)[0]];
  const build=(requestText,cookies)=>new Function('requestText','getNgaSession','BBS_ORIGIN',
    `${pieces.join('\n')}\nreturn verifySignedIn;`
  )(requestText,()=>({ cookies:{ get: async () => cookies } }),'https://bbs.nga.cn');
  const guest=[{ name:'ngaPassportUid', value:'guest06a8d9' }];
  const account=[{ name:'ngaPassportUid', value:'42931677' }];
  const reply=(text)=>async()=>text;
  // Captured from the live endpoint while signed out.
  assert.equal(await build(reply('{"error":{"0":"你必须先登录论坛"},"time":1}'),account)(),false,
    'a stale cookie must not outvote the server');
  assert.equal(await build(reply('{"error":{"0":"2048:你没有登录"}}'),account)(),false);
  assert.equal(await build(reply('{"data":{"0":[]},"time":1}'),account)(),true);
  // A network problem is not a logout, so the cookie decides rather than locking the user out.
  const offline=async()=>{ throw new Error('offline'); };
  assert.equal(await build(offline,account)(),true);
  assert.equal(await build(offline,guest)(),false);
  // Nor is an unrelated server error.
  assert.equal(await build(reply('{"error":{"0":"操作太快"}}'),account)(),true);
  assert.equal(await build(reply('{"error":{"0":"操作太快"}}'),guest)(),false);
  // The decisive moments must use it, while per-call checks stay on the cheap cookie test.
  assert.match(main,/ipcMain\.handle\('auth:status', async \(\) => \(\{ loggedIn: await verifySignedIn\(\) \}\)\)/);
  assert.match(main,/const loggedIn = await verifySignedIn\(\);\n      broadcastAuthState\(loggedIn\)/);
  assert.match(main,/function requireNgaAuth\(\) \{\n  return hasNgaCookie\(\)/);
});

function loadShim() {
  const src=fs.readFileSync('src/nga-shim.js','utf8');
  const window={ location:{ pathname:'/app/src/index.html' } };
  const document={ addEventListener(){}, createElement:()=>({ style:{}, appendChild(){} }),
    documentElement:{ style:{} }, head:{ appendChild(){} }, body:{ appendChild(){} } };
  new Function('window','location','document',src)(window,window.location,document);
  return window.commonui;
}

test('the preview can render images NGA itself would render', () => {
  const commonui=loadShim();
  // imgGen calls this for every non-attachment image and aborts the whole preview if it is
  // missing, which is how a single foreign image blanked the preview.
  assert.equal(typeof commonui.checkOtherImg,'function');
  assert.ok(commonui.checkOtherImg('https://i0.hdslb.com/bfs/x.png'),'a host NGA allows must render');
  assert.ok(!commonui.checkOtherImg('https://example.com/a.png'),'a host NGA refuses must not render');
  // Bad input must return an answer rather than throwing back into the parser.
  for (const value of ['',null,undefined,'not a url']) assert.equal(Boolean(commonui.checkOtherImg(value)),false);
  // The vendored NGA script is the source of this list; if it is refreshed, this must be updated.
  const original=fs.readFileSync('img4.nga.178.com/ngabbs/nga_classic/js_default.js','utf8')
    .match(/commonui\.checkOtherImg = function\(u\)\{\nif\(u\.match\((\/\^https\?[\s\S]*?)\)\)/)[1];
  const shim=fs.readFileSync('src/nga-shim.js','utf8')
    .match(/const NGA_EXTERNAL_IMAGE_HOSTS = (\/\^https\?[\s\S]*?\/);/)[1];
  const hosts=(re)=>re.slice(re.indexOf('(')+1,re.lastIndexOf(')')).split('|').sort();
  assert.deepEqual(hosts(shim),hosts(original),'the whitelist has drifted from the NGA original');
});

test('attachment addresses survive the parser forcing an https prefix', () => {
  const commonui=loadShim();
  // js_bbscode_core rewrites any src without an http scheme to 'https://' + src, so the editor's
  // own scheme came back as https://nga-img://… and the picture was dropped.
  assert.equal(commonui.correctAttachUrl('https://nga-img://img.nga.178.com/attachments/a.webp'),
    'nga-img://img.nga.178.com/attachments/a.webp');
  // Ordinary addresses must pass through untouched, including ones that merely contain a scheme.
  for (const url of ['https://img.nga.178.com/attachments/a.jpg','http://example.com/a.png',
    'https://example.com/redirect?to=https://x.com/a.png','nga-img://img.nga.178.com/attachments/a.webp','']) {
    assert.equal(commonui.correctAttachUrl(url),url);
  }
  // Once repaired, the address must still be recognised as an attachment rather than a stranger's
  // image, or it loses the attachment handling entirely.
  assert.equal(commonui.ifUrlAttach('nga-img://img.nga.178.com/attachments/mon_202607/10/a.webp'),2);
  assert.equal(commonui.ifUrlAttach('https://img.nga.178.com/attachments/mon_202607/10/a.webp'),2);
  assert.equal(commonui.ifUrlAttach('https://example.com/a.png'),0);
  assert.ok(commonui.checkOtherImg('nga-img://img.nga.178.com/attachments/a.webp'),
    'the editor scheme must never be suppressed as a foreign image');
});

test('the login page opens only when the user asks for it', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const init=renderer.match(/async function init\(\) \{[\s\S]*?\n  \}/)[0];
  assert.ok(!/openLogin\(\)/.test(init),'startup must not open NGA on its own; the gate asks first');
  // The gate and the status bar remain the two ways in.
  assert.match(renderer,/loginGateButton\.addEventListener\('click', openLogin\)/);
  assert.match(renderer,/loginStatus\.addEventListener\('click', openLogin\)/);
  const html=fs.readFileSync('src/index.html','utf8');
  assert.match(html,/id="loginGate" class="login-gate is-checking"/,'the checking gate must paint with the first HTML frame');
  assert.match(renderer,/会打开 NGA 网页/,'the completed login gate must say what the button does');
  // The banner must wait for confirmation instead of racing NGA's own post-login prompt.
  const main=fs.readFileSync('src/main.js','utf8');
  const banner=main.match(/const showSignedInBanner = async \(\) => \{[\s\S]*?\n    \};/)[0];
  assert.match(banner,/await verifySignedIn\(\)/);
  assert.ok(!/hasNgaCookie/.test(banner),'a cookie alone must not raise the banner');
});

test('after login the user is asked for a banner post and an optional image post', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const css=fs.readFileSync('src/app.css','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const main=fs.readFileSync('src/main.js','utf8');
  const preload=fs.readFileSync('src/preload.js','utf8');
  assert.match(html,/id="postSetupGate"[^>]*hidden/);
  assert.match(html,/id="postSetupBannerUrl"[^>]*required/);
  assert.doesNotMatch(html,/id="postSetupImageUrl"[^>]*required/);
  assert.match(html,/id="postSetupBannerStatus"/);
  assert.match(html,/id="postSetupImageStatus"/);
  assert.match(html,/版头帖地址/);
  assert.match(html,/图片资源帖地址/);
  assert.match(html,/必填/);
  assert.match(html,/选填/);
  assert.match(html,/不设置图片资源帖时，图片会作为版头帖附件上传/);
  assert.doesNotMatch(html,/登录后先指定要编辑的版头帖/);
  assert.doesNotMatch(html,/post-setup-lead/);
  assert.match(html,/novalidate/);
  assert.match(css,/\.login-gate \{[^}]*z-index:20000/);
  assert.match(css,/\.post-setup-gate \{ z-index:19990; \}/);
  assert.match(css,/\.post-setup-status\.is-ok/);
  assert.match(renderer,/function showPostSetupIfNeeded/);
  assert.match(renderer,/if \(authenticated && becameAuthenticated\) void restoreLastWorkspace\(\)/);
  assert.match(renderer,/loadedPost\(currentPostContext\)/);
  assert.match(renderer,/function inspectPostSetupUrl/);
  assert.match(renderer,/function applyDefaultImagePostFromBanner/);
  assert.match(renderer,/defaultMediaPostUrl/);
  assert.doesNotMatch(renderer,/可使用：/);
  assert.match(renderer,/check\.textContent = '✓'/);
  assert.match(renderer,/链接有效：/);
  assert.match(renderer,/默认图片帖/);
  assert.match(renderer,/正在检查这个帖子/);
  assert.match(renderer,/已按版头帖填入/);
  assert.match(renderer,/inspectPost\(/);
  assert.match(renderer,/schedulePostSetupInspect\('banner'\)/);
  assert.match(renderer,/applyDefault: true/);
  assert.match(renderer,/current !== autoFilledImageUrl/);
  assert.match(preload,/inspectPost: \(postUrl\) => ipcRenderer\.invoke\('post:inspect', postUrl\)/);
  const inspect=main.slice(main.indexOf("ipcMain.handle('post:inspect'"), main.indexOf("ipcMain.handle('post:load'"));
  assert.match(inspect,/const parsed = parsePostUrl\(postUrl\)[\s\S]*openEditablePostContext\(parsed\)/);
  assert.doesNotMatch(inspect,/mainPostContext\s*=/);
  assert.doesNotMatch(inspect,/imagePostContext\s*=/);
  const setup=renderer.match(/async function submitPostSetup\([\s\S]*?\n  \}/)[0];
  assert.match(setup,/请填写版头帖地址/);
  assert.match(setup,/inspectPostSetupUrl\('banner'\)/);
  assert.doesNotMatch(setup,/applyDefault/);
  assert.match(setup,/importBannerPost\(bannerUrl\)/);
  assert.match(setup,/requestMediaPostLoad\(nextImageUrl\)/);
  assert.ok(setup.indexOf("inspectPostSetupUrl('banner')")<setup.indexOf('importBannerPost(bannerUrl)'),'the editor check must precede the import');
  assert.ok(setup.indexOf('importBannerPost(bannerUrl)')<setup.indexOf('requestMediaPostLoad(nextImageUrl)'),'banner post must load before the image post');
  assert.doesNotMatch(renderer,/preferSetupMediaPost/);
  const init=renderer.match(/async function init\(\) \{[\s\S]*?\n  \}/)[0];
  assert.match(init,/postSetupForm\.addEventListener\('submit', submitPostSetup\)/);
  assert.ok(!/submitPostSetup\(\)/.test(init),'startup must not submit the setup form on its own');
  assert.match(init,/schedulePostSetupInspect\('banner'\)/);
});

test('the server has the final say on whether we are signed in', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  assert.match(main,/const payload = parseNgaPayload\(text\);\n  noteServerAuthVerdict\(payload\);/,
    'every NGA call must pass through the check');
  const parts=[main.match(/function formatNgaValue\(value\) \{[\s\S]*?\n\}/)[0],
    main.match(/function noteServerAuthVerdict\(payload\) \{[\s\S]*?\n\}/)[0]];
  const seen=[];
  const note=new Function('broadcastAuthState',`${parts.join('\n')}\nreturn noteServerAuthVerdict;`)((s)=>seen.push(s));
  const armed=(payload)=>{ seen.length=0; note(payload); return seen.includes(false); };
  // The exact rejection seen when cookies looked valid but the session was gone.
  assert.equal(armed({ error:'2048:你没有登录' }),true);
  assert.equal(armed({ data:{ __MESSAGE:[2048,'你没有登录'] } }),true);
  assert.equal(armed({ error:'未登录' }),true);
  // Unrelated failures must not throw the user out.
  assert.equal(armed({ error:'39:发帖间隔过短' }),false);
  assert.equal(armed({ data:{ tid:1 } }),false);
  assert.equal(armed(null),false);
});

test('the signed-in banner survives the reload NGA does after login', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  // Injecting only on the cookie change loses the banner to NGA's post-login reload, and shows
  // nothing at all when the window is opened while already signed in.
  assert.match(main,/loginWindow\.webContents\.on\('did-finish-load', showSignedInBanner\)/);
  const banner=main.match(/const showSignedInBanner = async \(\) => \{[\s\S]*?\n    \};/)[0];
  assert.match(banner,/await verifySignedIn\(\)/,'the banner must only appear once the session is confirmed');
  assert.match(banner,/loginSuccessOverlayScript\(\)/);
  // Re-running the injection must be harmless.
  assert.match(main,/if\(document\.getElementById\('nga-login-success'\)\)return/);
  // The one-shot guard covers only the notification, so the banner can be re-raised after a reload.
  assert.match(banner,/if \(!notified\) \{/);
  assert.match(banner,/auth:login-success/);
  const changed=main.match(/const onCookieChanged = async \(\) => \{[\s\S]*?\n    \};/)[0];
  assert.match(changed,/showSignedInBanner\(\);/,'a new cookie must still trigger a check');
  // The window may close during the round trip, so the handle is re-checked after awaiting.
  assert.equal((banner.match(/loginWindow\.isDestroyed\(\)/g)||[]).length,2);
});

test('a slot shows that it is working while a picture is being uploaded into it', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const css=fs.readFileSync('src/app.css','utf8');
  assert.match(renderer,/function markSlotPending\(stableId, label\)/);
  const flow=renderer.match(/async function uploadLocalImagesIntoSlot\([\s\S]*?\n  \}/)[0];
  const start=flow.indexOf("markSlotPending(stableId,'\\u6b63\\u5728\\u4e0a\\u4f20\\u2026')");
  assert.ok(start>=0,'the slot must be marked before the upload starts');
  assert.ok(start<flow.indexOf('await manager.uploadImages'),'marked before awaiting');
  // A failed upload must not leave the slot stuck looking busy.
  assert.match(flow,/finally \{ markSlotPending\(stableId,''\); \}/);
  assert.match(css,/\[data-drop-target="image-slot"\]\.is-slot-pending/);
  assert.match(css,/content:attr\(data-pending-label\)/);
  assert.match(css,/@media \(prefers-reduced-motion:reduce\)[^}]*is-slot-pending/);
});

test('the login page offers a way back out of the account', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  // The overlay is injected into a page with no preload, so a sentinel navigation is the only
  // signal the main process can intercept.
  assert.match(main,/const LOGOUT_SENTINEL_URL = BBS_ORIGIN \+ '\/__nga_editor_logout__'/);
  assert.match(main,/signOut\.textContent='退出登录'/);
  assert.match(main,/location\.href='\$\{LOGOUT_SENTINEL_URL\}'/);
  assert.match(main,/on\('will-navigate'[\s\S]*?LOGOUT_SENTINEL_URL[\s\S]*?event\.preventDefault\(\)/);
  const logout=main.match(/async function logoutNga\(\) \{[\s\S]*?\n\}/)[0];
  assert.match(logout,/clearStorageData\(\{ storages: \['cookies'\] \}\)/);
  assert.match(logout,/broadcastAuthState\(false\)/,'the gate must come back up');
  assert.match(logout,/loginWindow\.close\(\)/,'the web page must close');
  for (const stale of ['mainPostContext = null','imagePostContext = null']) assert.ok(logout.includes(stale),`${stale} must be cleared`);
  // The renderer must drop posts it can no longer reach so the bar stops naming them.
  const auth=renderer.match(/function setAuthenticated\(next, reason = ''\) \{[\s\S]*?\n  \}/)[0];
  assert.match(auth,/const signedOut = authenticated && !next/);
  assert.match(auth,/nga:media-reset/);
});

test('user-facing text avoids developer jargon', () => {
  const sources=['src/renderer.js','src/image-manager.js','src/main.js'].map((f)=>fs.readFileSync(f,'utf8')).join('\n');
  // Words that mean something to us but not to whoever is making a banner.
  for (const jargon of ['冷却','卸载','暂存','原解析器','未同步','插槽已失效','ubbcode.bbsCode 不可用']) {
    assert.ok(!sources.includes(jargon),`user-facing text still says "${jargon}"`);
  }
  const css=fs.readFileSync('src/app.css','utf8');
  // The picture panel needs its own tone so it reads as separate from the editor.
  assert.match(css,/\.embedded-image-manager \{ background:var\(--vscode-panel\); \}/);
  assert.ok(!/\.editor-pane,\.embedded-image-manager,\.resource-list/.test(css),'it must not share the editor tone');
});

test('an image post whose pid is 0 still counts as imported', () => {
  const src=fs.readFileSync('src/image-manager.js','utf8');
  // The first post in a thread has pid 0, so a truthiness test wrongly reports "no post imported"
  // and blocks uploading local images into a slot.
  const fn=src.match(/function hasImagePost\(\) \{[\s\S]*?\n  \}/);
  assert.ok(fn,'hasImagePost must stay a compact standalone guard');
  const body=fn[0].replace('function hasImagePost()','function').match(/\{([\s\S]*)\}/)[1];
  const has=new Function('state',body);
  assert.equal(has({images:[],attachments:[]}),false,'nothing imported yet');
  assert.equal(has({context:null}),false,'a null context is not a post');
  assert.equal(has({context:{tid:47128398,pid:0}}),true,'first post of a thread');
  assert.equal(has({context:{tid:47128398,pid:123456}}),true,'a later reply');
});

test('controls do not inherit the margin from NGA\'s bundled stylesheet', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  // css_default.css sets an em-based margin on every control, which reopened the tab gaps and
  // padded out the toolbar rows. Spacing here comes from flex and grid gaps instead.
  const reset=css.match(/button,\s*\ninput,\s*\nselect,\s*\ntextarea \{[^}]*\}/);
  assert.ok(reset,'a shared control margin reset must exist');
  assert.match(reset[0],/margin: 0;/);
  assert.match(css,/\.editor-tab \{ margin:0;/,'tabs reset it explicitly so the strip stays flush');
});

test('address entry lives in the setup dialog, not the panel headers', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const css=fs.readFileSync('src/app.css','utf8');
  // The image sub-window title is only the label; the old address row is gone from both headers.
  const header=html.match(/<header class="image-panel-title">[\s\S]*?<\/header>/);
  assert.ok(header);
  assert.match(header[0],/id="imageManagerTitle"/,'image sub-window has a dynamic post title');
  assert.match(header[0],/class="image-panel-kind">图片资源帖<\/span>/,'image sub-window keeps its post-kind label without punctuation');
  assert.match(header[0],/id="imageSubjectText">未设置<\/span>/,'image subject defaults to 未设置');
  assert.match(header[0],/id="imageSubjectInput"[^>]*maxlength="100"/,'image subject edits in place with NGA\'s length limit');
  assert.doesNotMatch(header[0],/id="imagePostUrl"/,'no address input in the image panel title');
  assert.doesNotMatch(header[0],/id="imageLoadPost"/,'no import button in the image panel title');
  // The banner title is a persistent input; the old address import button is gone.
  assert.match(html,/id="bannerSubjectInput"/,'the toolbar shows the banner title input');
  assert.doesNotMatch(html,/id="loadPost"/,'the banner header no longer has an import button');
  assert.doesNotMatch(html,/id="openPostSetup"/,'the old standalone settings button is gone');
  assert.match(html,/id="postSetupBannerUrl"/);
  assert.match(html,/id="postSetupImageUrl"/);
  assert.doesNotMatch(css,/\.image-post-loader input/,'stale selector for the removed input');
  assert.match(fs.readFileSync('src/chrome.css','utf8'),/\.embedded-image-manager \.image-panel-title \{ display:grid;/);
  assert.doesNotMatch(css,/\.editor-actions input/,'banner header no longer styles an address input');
});

test('simple slots and image cards expose centred geometric delete buttons', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  const managerCss=fs.readFileSync('src/image-manager.css','utf8');
  // U+00D7 rides the font's math axis, so a centred line box still paints it ~1.6px low.
  const bars=css.match(/\.icon-cross::before,\s*\n\.icon-cross::after \{[^}]*\}/);
  assert.ok(bars,'shared .icon-cross bar geometry must exist');
  assert.match(bars[0],/position:absolute/);
  assert.match(bars[0],/top:50%/);
  assert.match(bars[0],/left:50%/);
  assert.match(css,/\.icon-cross::before \{ transform:translate\(-50%,-50%\) rotate\(45deg\)/);
  assert.match(css,/\.icon-cross::after \{ transform:translate\(-50%,-50%\) rotate\(-45deg\)/);
  // Both hosts opt in, are positioned, and keep an accessible name now the glyph is gone.
  for (const [label,markup] of [['simple clear',renderer],['gallery delete',manager]]) {
    // Match through the closing tag so a glyph returning as button content is caught too.
    const button=markup.match(/<button[^>]*icon-cross[\s\S]*?<\/button>/);
    assert.ok(button,`${label} button must carry .icon-cross`);
    assert.match(button[0],/aria-label=/,`${label} button needs an accessible name`);
    assert.ok(!/&times;|×/.test(button[0]),`${label} button must not fall back to the glyph`);
  }
  assert.match(css,/\.simple-image-clear \{[^}]*position:absolute/);
  assert.match(manager,/data-delete-image/);
  assert.match(manager,/<button[^>]*class="delete-image icon-cross"/);
  // The glyph font sizing is what mis-centred the mark, so it must not come back.
  assert.ok(!/\.simple-image-clear \{[^}]*font:/.test(css));
  assert.match(managerCss,/\.image-gallery \.delete-image \{[^}]*position:absolute/);
  assert.match(managerCss,/\.image-gallery \.delete-image \{[^}]*border:[^;}]*#ef4444/);
});

test('editor tabs form a flush strip with no gaps, rounding or leading space', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  const strip=css.match(/\.editor-tabs \{ display:flex;[^}]*\}/);
  assert.ok(strip);
  assert.match(strip[0],/gap:0/);
  // The compact override must not reintroduce the old inset or spacing.
  const compact=css.match(/\.editor-tabs \{ height:[^}]*\}/);
  assert.ok(compact);
  assert.match(compact[0],/padding:0/);
  assert.match(compact[0],/gap:0/);
  const tab=css.match(/\.editor-tab \{ margin:0; border:0;[^}]*\}/);
  assert.ok(tab,'tabs must be square and flush');
  assert.match(tab[0],/border-radius:0/);
  const toolbar=css.match(/\.main-toolbar \{[^}]*grid-area:\s*chrome;[^}]*\}/);
  assert.ok(toolbar);
  assert.match(toolbar[0],/grid-template-columns:\s*1fr auto 1fr/,'tabs, centred banner, and balancing space');
  assert.match(toolbar[0],/align-items:\s*stretch/,'toolbar controls fill the bar height');
});

test('banner identity and actions share one compact flat group', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  const shell=(css.match(/\.banner-cluster \{[^}]*\}/g)||[]).at(-1);
  assert.ok(shell,'the identity group must have a final surface rule');
  assert.match(shell,/border-radius:\s*var\(--ui-radius\)/);
  assert.match(shell,/border:\s*1px solid var\(--line-soft\)/);
  assert.match(shell,/background:\s*var\(--surface-subtle\)/);
  const shared=(css.match(/\.banner-cluster > button \{[^}]*\}/g)||[]).at(-1);
  assert.ok(shared,'one rule must size the banner identity group');
  assert.match(shared,/height:\s*24px/);
  assert.match(shared,/color:\s*var\(--text-main\)/);
  const title=(css.match(/\.banner-cluster \.banner-title \{[^}]*\}/g)||[]).at(-1);
  assert.ok(title);
  assert.match(title,/color:\s*var\(--text-main\)/);
  assert.match(css,/\.banner-cluster button:focus-visible \{[^}]*var\(--accent-main\)/);
});

test('image resource empty state shows at startup and opens the setup dialog', () => {
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const html=fs.readFileSync('src/index.html','utf8');
  assert.match(html,/id="imageManagerEmpty"/);
  assert.match(html,/id="imageManagerSetup"/);
  assert.match(manager,/function updateEmptyOverlay/);
  assert.match(manager,/emptyOverlay\.hidden = hasImagePost\(\)/);
  assert.match(manager,/emptySetupButton\?\.addEventListener\('click'/);
  assert.match(manager,/nga:open-post-setup/);
  assert.match(renderer,/nga:open-post-setup',\s*openPostSetup/);
  // A startup render is required so the empty overlay is actually unhidden when no post is set.
  const tail=manager.slice(manager.indexOf('initHoverPreview();'));
  assert.match(tail,/initHoverPreview\(\);\s*\n\s*render\(\);/);
});

test('post display names use each reply subject and mark empty replies', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const loaded=renderer.match(/function loadedPost\(context\) \{[\s\S]*?\n  \}/)[0];
  const display=renderer.match(/function postDisplayName\(context\) \{[\s\S]*?\n  \}/)[0];
  const postDisplayName=new Function('loadedPost','return '+display.replace('function postDisplayName','function'))(
    new Function('return '+loaded.replace('function loadedPost','function'))()
  );
  assert.equal(postDisplayName({tid:47128398,pid:0,subject:'素材库',threadSubject:'素材库'}),'素材库');
  assert.equal(postDisplayName({tid:47128398,pid:123456,subject:'第三层素材',threadSubject:'素材库',lou:3}),'第三层素材');
  assert.equal(postDisplayName({tid:47128398,pid:123456,subject:'',threadSubject:'素材库',lou:3}),'无标题');
  assert.equal(postDisplayName(null),'');
});

test('clearing the image-post address unloads the current image post', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const preload=fs.readFileSync('src/preload.js','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  assert.match(main,/ipcMain\.handle\('media:unload'/);
  assert.match(main,/flushPendingImagePost\('unload-media'\)/);
  assert.match(preload,/unloadMediaPost: \(\) => ipcRenderer\.invoke\('media:unload'\)/);
  const submit=renderer.match(/async function submitPostSetup\([\s\S]*?\n  \}/)[0];
  assert.match(submit,/loadedPost\(currentMediaContext\)/);
  assert.match(submit,/unloadMediaPost\(\)/);
  assert.match(submit,/nga:media-reset/);
});

test('quick and advanced feature bars share a one-row search, type and sort layout', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const css=fs.readFileSync('src/app.css','utf8');
  assert.match(html,/class="advanced-tree"/);
  assert.ok(html.indexOf('id="resourceTools"')<html.indexOf('id="resourceList"'),'feature bar must precede the tree');
  assert.ok(html.indexOf('id="simpleResourceTools"')<html.indexOf('id="simpleBlockList"'),'simple feature bar must precede the tree');
  assert.match(css,/\.advanced-tree \{[^}]*grid-template-rows:\s*auto minmax\(0,\s*1fr\)/);
  for(const id of ['resourceSearch','resourceTypeFilter','resourceSort','simpleResourceSearch','simpleResourceTypeFilter','simpleResourceSort'])assert.match(html,new RegExp('id="'+id+'"'));
  assert.equal((html.match(/placeholder="搜索"/g)||[]).length,2);
  assert.doesNotMatch(html,/搜索资源|resource-tools-search|resource-tools-options/);
  assert.doesNotMatch(html,/id="resourceCount"/);
  assert.match(css,/#advancedModePanel \.resource-tools,[\s\S]*#simpleModePanel \.resource-tools \{[^}]*grid-template-columns:minmax\(44px,1fr\) 76px 76px/);
});

test('resource search uses user-facing names and editable content only', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const names=['normalizeResourceQuery','searchableResourceValue','resourceMatchesQuery','resourceMatchesType','filteredResources','blockMatchesQuery'];
  const source=names.map((name)=>renderer.match(new RegExp('  function '+name+'\\([\\s\\S]*?\\n  \\}'))?.[0].trim()).join('\n');
  const helpers=new Function(source+'\nreturn {'+names.join(',')+'};')();
  const image={type:'image',leafName:'主视觉',url:'./mon_202609/banner.webp',value:'ignored'};
  const text={type:'text',leafName:'说明',value:'欢迎来到版面'};
  const link={type:'url',leafName:'入口',value:'https://bbs.nga.cn/thread.php?fid=-444012'};
  const attr={type:'attr',leafName:'样式',value:'secret-token'};
  assert.equal(helpers.resourceMatchesQuery(image,'banner.webp'),true);
  assert.equal(helpers.resourceMatchesQuery(text,'欢迎'),true);
  assert.equal(helpers.resourceMatchesQuery(link,'fid=-444012'),true);
  assert.equal(helpers.resourceMatchesQuery(attr,'secret-token'),false);
  assert.equal(helpers.resourceMatchesQuery({...attr,path:'可搜索路径',sourceKind:'可搜索类型'},'可搜索'),false);
  assert.deepEqual(helpers.filteredResources([image,text],'版头背景','image',true),[image]);
  assert.equal(helpers.blockMatchesQuery({name:'版头背景'},'版头'),true);
  assert.match(renderer,/let resourceQuery = '';[\s\S]*let simpleResourceQuery = '';/);
  assert.match(renderer,/simpleResourceSearch\.addEventListener\('input'/);
  assert.match(renderer,/resourceSearch\.addEventListener\('input'/);
  assert.match(renderer,/const selectableBlocks=blocks\.filter\(simpleBlockHasDirectMatches\)/);
});

test('advanced block and slot rows receive the same explicit visual depth', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  assert.match(renderer,/<details class="catalog-dir[\s\S]*style="--depth:' \+ depth/);
  assert.match(renderer,/renderLeafNode\(child,depth,ownerBlockMatched\)/);
  assert.match(renderer,/renderResourceItem\(item,\{node,index,count:resources\.length,depth\}\)/);
  assert.match(renderer,/class="resource-row[\s\S]*style="--depth:'\+Number\(leaf\.depth\|\|0\)/);
});

test('image cards drag from the preview and expose size-aware context actions', () => {
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  const css=fs.readFileSync('src/image-manager.css','utf8');
  assert.match(manager,/<div class="preview" draggable="true"/);
  assert.doesNotMatch(manager,/<article class="card" draggable="true"/);
  assert.match(manager,/gallery\.addEventListener\('contextmenu'/);
  assert.match(manager,/navigator\.clipboard/);
  assert.doesNotMatch(manager,/<div class="url"/);
  assert.match(manager,/复制地址（\$\{escapeHtml\(choice\[0\]\)\}）/);
  assert.match(manager,/data-delete-image/);
  assert.match(css,/\.image-gallery \.preview\[draggable="true"\]/);
});

test('image pane is flush and the advanced feature bar uses a subtle divider', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  const toolbar=css.match(/\.main-toolbar \{[^}]*background:\s*var\(--color-toolbar-bg\);[^}]*\}/);
  assert.ok(toolbar);
  assert.doesNotMatch(toolbar[0],/border-bottom/);
  const feature=css.match(/#advancedModePanel \.resource-tools,\s*#simpleModePanel \.resource-tools \{[^}]*\}/);
  assert.ok(feature);
  assert.match(feature[0],/border-bottom:\s*1px solid var\(--color-border\)/);
  assert.match(feature[0],/var\(--color-muted\)\s*2%/);
  const workbench=css.match(/\.workbench-pane \{[^}]*gap:\s*0;[^}]*\}/);
  assert.ok(workbench);
  assert.match(workbench[0],/gap:\s*0/);
  const card=css.match(/\.embedded-image-manager \{[^}]*border-radius:\s*0;[^}]*\}/);
  assert.ok(card);
  assert.match(card[0],/margin:\s*0/);
  assert.match(card[0],/border:\s*0/);
  assert.match(css,/\.workbench-pane\.is-code-mode \{[^}]*grid-template-columns/);
});

test('startup checks authentication and initializes concurrently behind one gate', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const startup=fs.readFileSync('src/startup-gate.js','utf8');
  assert.match(html,/id="loginGateMessage"/);
  assert.match(html,/id="loginGate" class="login-gate is-checking"/);
  assert.match(html,/src="\.\/startup-gate\.js"/);
  assert.doesNotMatch(html,/src="\.\.\/dist\/renderer\.js"/);
  assert.match(renderer,/function showAuthChecking\(\)/);
  assert.match(html,/正在检查 NGA 登录状态并初始化编辑器/);
  assert.match(renderer,/loginGateButton\.hidden = true/);
  const init=renderer.match(/async function init\(\) \{[\s\S]*?\n  \}/)[0];
  assert.match(init,/window\.__NGA_INITIAL_AUTH_PROMISE \|\| refreshAuthStatus\(\)/);
  assert.doesNotMatch(init,/createEditorAdapter/);
  assert.doesNotMatch(init,/getPaths\(\)/);
  assert.match(renderer,/function ensureEditor\(\)/);
  assert.match(renderer,/if \(codeActive\) \{[\s\S]*?ensureEditor\(\)/);
  assert.ok(startup.indexOf('const authPromise') < startup.indexOf('requestAnimationFrame'));
  assert.match(startup,/const pending = scripts\.map/);
  assert.match(startup,/await Promise\.all\(pending\)/);
  assert.match(startup,/authPromise\.then\(noteAuthResult\)/);
  assert.doesNotMatch(startup,/authPromise\.then\([^)]*\)\.finally/);
  assert.match(renderer,/window\.__NGA_APP_READY_PROMISE = appReadyPromise/);
  assert.match(renderer,/window\.__NGA_FINISH_BOOTSTRAP =/);
  assert.match(startup,/window\.__NGA_FINISH_BOOTSTRAP\(auth\)/);
});

test('editor and image manager use a persistent adaptive splitter', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const css=fs.readFileSync('src/app.css','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  assert.match(html,/id="workbenchSeparator"[^>]*role="separator"[^>]*tabindex="0"/);
  assert.match(css,/"editor split images"/);
  assert.match(css,/\.workbench-separator \{[^}]*cursor:\s*col-resize/);
  assert.match(css,/@media \(max-width: 1000px\)[\s\S]*"split"[\s\S]*\.workbench-separator \{[^}]*cursor:row-resize/);
  assert.match(renderer,/WORKBENCH_SPLIT_KEY/);
  assert.match(renderer,/localStorage\.getItem\(WORKBENCH_SPLIT_KEY\)/);
  assert.match(renderer,/localStorage\.setItem\(WORKBENCH_SPLIT_KEY/);
  assert.match(renderer,/setPointerCapture/);
  assert.match(renderer,/editor\?\.layout\(\)/);
  assert.match(renderer,/ArrowLeft[\s\S]*ArrowRight[\s\S]*ArrowDown/);
});

test('image manager and title share a flat neutral panel treatment', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  const panel=(css.match(/\.embedded-image-manager \{[^}]*\}/g)||[]).at(-1);
  assert.match(panel,/background:\s*var\(--surface-subtle\)/);
  const title=(css.match(/\.embedded-image-manager \.image-panel-title \{[^}]*\}/g)||[]).at(-1);
  assert.match(title,/background:var\(--surface-subtle\)/);
  assert.match(title,/border-bottom:1px solid var\(--line-soft\)/);
  const label=(css.match(/\.image-panel-title \.panel-label \{[^}]*\}/g)||[]).at(-1);
  assert.match(label,/color:var\(--text-secondary\)/);
  assert.match(css,/\.embedded-image-manager \.image-gallery \{ background:var\(--surface-subtle\); \}/);
});

test('empty simple blocks require at least one disabled slot before muting', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const tree=renderer.match(/function renderSimpleBlockTree\(node, depth=0\) \{[^\n]+/)[0];
  assert.match(tree,/items=directSimpleResources\(child\)/);
  assert.match(tree,/items\.length&&items\.every\(item=>item\.valueState==='disabled'\)/);
  assert.doesNotMatch(tree,/occupancyTone\(directSimpleResources\(child\)\)/);
});

test('adjustable separators use a thick gray track and centred white dots', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const css=fs.readFileSync('src/app.css','utf8');
  assert.equal((html.match(/class="separator-grip"/g)||[]).length,2);
  assert.equal((html.match(/class="separator-grip" aria-hidden="true"><\/span>/g)||[]).length,2);
  assert.match(css,/\.adjustable-separator \.separator-grip/);
  assert.match(css,/\.adjustable-separator \.separator-grip \{[^}]*top:50%[^}]*left:50%[^}]*background:#fff[^}]*translate\(-50%,-50%\)/);
  assert.match(css,/--splitter-track:color-mix\(in srgb,var\(--vscode-panel\) 72%,var\(--vscode-border\)\)/);
  assert.match(css,/\.main-resizer \{[^}]*background:\s*var\(--splitter-track\)/);
  const splitterRules = css.match(/\.workbench-separator \{[^}]*\}/g) || [];
  assert.ok(splitterRules.some((rule) =>
    /grid-area:\s*split/.test(rule) && /background:\s*var\(--splitter-track\)/.test(rule)
  ));
  assert.match(css,/\.workbench-separator \.separator-grip \{[^}]*box-shadow:0 -5px #fff,0 5px #fff/);
  assert.match(css,/@media \(max-width: 1000px\)[\s\S]*\.workbench-separator \.separator-grip \{ box-shadow:-5px 0 #fff,5px 0 #fff/);
});

test('quick advanced code title and the application menu share one workspace history', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const main=fs.readFileSync('src/main.js','utf8');
  const routing=renderer.match(/function initBbcodeUndoRouting\(\) \{[\s\S]*?\n  \}/)[0];
  assert.match(routing,/!editorPane\.contains\(event\.target\)/);
  assert.doesNotMatch(routing,/!advancedModePanel\.contains/);
  assert.match(routing,/restoreWorkspaceHistory\(direction/);
  assert.match(main,/sendMenuAction\('editor-undo'\)/);
  assert.match(main,/sendMenuAction\('editor-redo'\)/);
  assert.match(renderer,/action === 'editor-undo'[\s\S]*restoreWorkspaceHistory\('undo'/);
  assert.match(renderer,/action === 'editor-redo'[\s\S]*restoreWorkspaceHistory\('redo'/);
});

test('image title and advanced tools are compact and interactive', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  const chrome=fs.readFileSync('src/chrome.css','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const title=chrome.match(/\.embedded-image-manager \.image-panel-title \{[^}]*\}/)[0];
  assert.match(title,/height:34px/);
  assert.match(title,/padding:3px 5px 3px 8px/);
  const imagePanelAction=chrome.match(/\.embedded-image-manager \.image-panel-title \.image-panel-action \{[^}]*\}/)[0];
  const imagePanelActionHover=chrome.match(/\.embedded-image-manager \.image-panel-title \.image-panel-action:hover:not\(:disabled\) \{[^}]*\}/)[0];
  assert.match(imagePanelAction,/border:0/);
  assert.match(imagePanelAction,/background:transparent/);
  assert.match(imagePanelAction,/box-shadow:none/);
  assert.match(imagePanelActionHover,/border:0/);
  assert.match(imagePanelActionHover,/background:var\(--surface-subtle\)/);
  assert.doesNotMatch(imagePanelAction,/(?:font|content):[^;}]*[\u4e00-\u9fff]/);
  const imageSubject=chrome.match(/\.embedded-image-manager \.image-panel-title \.panel-label \{[^}]*\}/)[0];
  const imageSubjectHover=chrome.match(/\.embedded-image-manager \.image-panel-title \.panel-label:hover:not\(:disabled\) \{[^}]*\}/)[0];
  assert.match(imageSubject,/border:1px solid var\(--line-soft\)/);
  assert.match(imageSubject,/background:var\(--surface-subtle\)/);
  assert.match(imageSubject,/color:var\(--text-secondary\)/);
  assert.match(imageSubject,/cursor:text/);
  assert.match(imageSubjectHover,/color:var\(--text-secondary\)/);
  assert.doesNotMatch(imageSubjectHover,/color:var\(--accent-main\)/);
  assert.match(chrome,/\.embedded-image-manager \.image-panel-title \.panel-label:disabled \{[^}]*color:var\(--text-secondary\)/);
  assert.doesNotMatch(renderer,/imageManagerTitle\.addEventListener/);
  const tools=css.match(/#advancedModePanel \.resource-tools,\s*#simpleModePanel \.resource-tools \{[^}]*\}/)[0];
  assert.match(tools,/border-right:\s*1px solid var\(--color-border\)/);
  assert.match(tools,/padding:\s*2px 4px/);
  assert.match(css,/#advancedModePanel \.resource-tools input,#advancedModePanel \.resource-tools select,[\s\S]*#simpleModePanel \.resource-tools input,#simpleModePanel \.resource-tools select \{[^}]*font-size:11px/);
});

test('dropzone copy and auth checking overlay use the requested presentation', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  assert.match(html,/将图片拖放到这里上传/);
  assert.doesNotMatch(html,/&#25903;&#25345;&#26080;&#27700;&#21360;|支持无水印/);
  assert.match(html,/id="loginGate" class="login-gate is-checking"/);
  assert.match(html,/id="postSetupGate" class="login-gate post-setup-gate"/);
  assert.match(renderer,/loginGate\.setAttribute\('aria-busy', 'true'\)/);
  assert.match(renderer,/loginGate\.removeAttribute\('aria-busy'\)/);
});

test('native application menu exposes editor actions on every desktop platform', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const preload=fs.readFileSync('src/preload.js','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  assert.match(main,/function installApplicationMenu\(\)/);
  assert.match(main,/Menu\.setApplicationMenu\(Menu\.buildFromTemplate\(template\)\)/);
  for (const action of ['setup-posts','reimport','publish','mode-simple','mode-advanced','mode-code']) assert.match(main,new RegExp("sendMenuAction\\('"+action+"'\\)"));
  assert.match(main,/process\.platform === 'darwin'/);
  const ready=main.slice(main.indexOf('app.whenReady().then'));
  assert.ok(ready.indexOf('installApplicationMenu();') < ready.indexOf('createWindow();'));
  assert.match(preload,/onMenuAction: \(callback\) => ipcRenderer\.on\('app:menu-action'/);
  assert.match(renderer,/window\.bbcodePreview\.onMenuAction/);
});

test('file menu groups banner and image post actions by context', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  assert.match(main,/label: '版头帖', submenu: \[[\s\S]*?sendMenuAction\('reimport'\)[\s\S]*?sendMenuAction\('publish'\)[\s\S]*?sendMenuAction\('set-topic-pin'\)/);
  assert.match(main,/label: '图片资源帖', submenu: \[[\s\S]*?sendMenuAction\('reload-media'\)[\s\S]*?sendMenuAction\('create-media-floor'\)/);
  assert.match(renderer,/action === 'reload-media'[\s\S]*?nga:refresh-media-post/);
  assert.match(renderer,/action === 'set-topic-pin'[\s\S]*?setTopicPinButton\.click\(\)/);
  assert.match(manager,/window\.addEventListener\('nga:refresh-media-post'[\s\S]*?loadPost\(postUrl\.value\.trim\(\)\)/);
});

test('local image files dropped on a slot upload to the image post', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  const preload=fs.readFileSync('src/preload.js','utf8');
  const main=fs.readFileSync('src/main.js','utf8');
  // The manager owns the prepare/upload/reconcile pipeline, including busy and cooldown guards.
  assert.match(manager,/async function runUpload\(files/);
  assert.match(manager,/window\.ngaImageManager = \{/);
  assert.match(manager,/function hasImagePost\(\) \{[\s\S]*?context = state && state\.context;/);
  assert.match(manager,/async uploadImages\(files/);
  // runUpload must reject rather than swallow, so slot drops can report the reason.
  const core=manager.match(/async function runUpload\(files, options = \{\}\) \{[\s\S]*?\n  \}/)[0];
  assert.ok(!/setStatus\(/.test(core),'runUpload reports through its caller, not the panel');
  assert.match(core,/throw new Error/);
  assert.match(manager,/async function uploadFiles\(files\) \{\s*\n\s*try \{ await runUpload\(files\); \} catch/);
  // The renderer must recognise a file drag before the files are readable.
  assert.match(renderer,/function draggedImageFileCount\(transfer\)/);
  assert.match(renderer,/entry\.kind==='file'/);
  assert.match(renderer,/types\.includes\('application\/x-nga-image'\)\|\|draggedImageFileCount\(event\.dataTransfer\)>0/);
  const flow=renderer.match(/async function uploadLocalImagesIntoSlot\([\s\S]*?\n  \}/)[0];
  const guard=flow.indexOf('hasImagePost()'), send=flow.indexOf('uploadImages(files');
  assert.ok(guard>=0&&send>guard,'the missing-post guard must precede the upload');
  assert.match(flow,/alert\(/);
  assert.match(flow,/confirm\(/);
  assert.match(flow,/未设置图片资源帖/);
  assert.match(flow,/版头帖附件/);
  assert.match(flow,/设置图片资源帖/);
  assert.doesNotMatch(flow,/正文/);
  assert.doesNotMatch(flow,/填进这个位置/);
  assert.match(flow,/target:'main'/);
  assert.ok(flow.indexOf('confirm(')<send,'the continue-on-banner prompt must precede the upload');
  assert.match(preload,/uploadMediaToBanner: \(files\) => ipcRenderer\.invoke\('media:upload', \{ target: 'main', files \}\)/);
  const upload=main.slice(main.indexOf('async function uploadAttachmentFile'), main.indexOf('async function uploadAttachments'));
  assert.match(upload,/if \(options\.appendToBody !== false\) next\.content = mergeAttachmentImages/);
  const batch=main.slice(main.indexOf('async function uploadAttachments'), main.indexOf('async function deleteAttachment'));
  assert.match(batch,/appendToBody !== false/);
  assert.match(main,/contextKey: toBanner \? 'main' : 'image'/);
  assert.match(main,/appendToBody: !toBanner/);
  // The upload reparses the document, so the slot is re-resolved rather than reused.
  assert.ok(flow.indexOf('currentResourceBindings.find')>send,'slot must be re-resolved after awaiting');
  assert.match(flow,/applyReplacements\(\[\{start:item\.urlRange\.start/);
  // An unclaimed file drop would otherwise navigate the window away and destroy the workspace.
  assert.match(renderer,/function initFileDropGuard\(\)/);
  assert.match(renderer,/initFileDropGuard\(\);/);
  const guardFn=renderer.match(/function initFileDropGuard\(\) \{[\s\S]*?\n  \}/)[0];
  assert.match(guardFn,/if\(event\.defaultPrevented\) return;/,'handled drops must stay untouched');
  assert.match(guardFn,/includes\('Files'\)/,'text drags into inputs must keep working');
});

test('transparent sources are previewed from the original, not the JPEG variants', () => {
  const src=fs.readFileSync('src/image-manager.js','utf8');
  const asVar=(re)=>src.match(re)[0].replace(/^\s*const /,'var ');
  const grab=(a,b)=>src.slice(src.indexOf(a), src.indexOf(b));
  const scope={};
  const build=new Function(`${asVar(/const ATTACH_BASE = [^\n]+/)}
    ${asVar(/const NGA_ATTACH_ORIGIN_RE = [^\n]+/)}
    ${asVar(/const ALPHA_CAPABLE_RE = [^\n]+/)}
    ${grab('function toImageUrl','function imageCandidates')}
    ${grab('function imageCandidates','function imageKey')}
    return imageCandidates;`);
  scope.imageCandidates=build();
  const P='./mon_202601/18/';
  const item=(name)=>({attachment:{variants:{full:P+name,medium:P+name+'.medium.jpg',thumb:P+name+'.thumb.jpg',thumbSmall:P+name+'.thumb_s.jpg'}}});
  const first=(name,mode)=>scope.imageCandidates(item(name),mode)[0].split('/').pop();
  // NGA renders every variant as JPEG, which cannot hold alpha; measured, a 99.4% transparent
  // WebP came back as a 99.4% pure-black JPEG.
  for (const name of ['a.webp','c.png','d.gif']) {
    assert.equal(first(name,'card'), name, `${name} card preview must use the original`);
    assert.equal(first(name,'hover'), name, `${name} hover preview must use the original`);
  }
  // A JPEG source cannot be transparent, so the cheap variants stay first.
  assert.equal(first('b.jpg','card'), 'b.jpg.thumb_s.jpg');
  assert.equal(first('b.jpg','hover'), 'b.jpg.medium.jpg');
  // Variants remain available as a fallback when the original fails to load.
  assert.ok(scope.imageCandidates(item('a.webp'),'card').length > 1);
});

test('dark checkerboard keeps enough contrast to read as transparency', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  const pick=(block,name)=>block.match(new RegExp('--'+name+':\\s*#([0-9a-f]{6})','i'))[1];
  const lum=(hex)=>[0,2,4].map((i)=>parseInt(hex.slice(i,i+2),16));
  const spread=(block)=>{ const a=lum(pick(block,'checker-light')), b=lum(pick(block,'checker-dark'));
    return Math.min(...a.map((v,i)=>Math.abs(v-b[i]))); };
  const dark=css.slice(css.indexOf('@media (prefers-color-scheme: dark)'));
  const light=css.slice(0, css.indexOf('@media (prefers-color-scheme: dark)'));
  // Squares that differ by only a few levels render as one flat near-black fill, which users
  // read as "the transparent area has a black background".
  assert.ok(spread(light) >= 20, `light checkerboard contrast too low: ${spread(light)}`);
  assert.ok(spread(dark) >= 20, `dark checkerboard contrast too low: ${spread(dark)}`);
});

test('simple tree indents linearly and empty blocks are muted', () => {
  const css=fs.readFileSync('src/app.css','utf8'), chrome=fs.readFileSync('src/chrome.css','utf8'), managerCss=fs.readFileSync('src/image-manager.css','utf8');
  assert.match(css,/\.simple-tree-row \{[^}]*padding-left:calc\(var\(--depth,0\) \* var\(--tree-indent-size\)\)/);
  assert.match(css,/\.simple-block-list \{[^}]*font-size:12px/);
  assert.match(css,/\.simple-catalog-dir\.is-empty > \.simple-tree-row \.dir-name-static \{[^}]*color:var\(--color-icon-empty\)/);
  assert.match(css,/\.resource-row\.is-active \{[^}]*box-shadow:none/);
  assert.match(chrome,/--tree-row-height:22px/);
  assert.match(chrome,/--tree-indent-size:10px/);
  assert.match(chrome,/--tree-leading-size:16px/);
  assert.match(chrome,/\.simple-tree-disclosure \{[^}]*border:0[^}]*font-size:0/);
  assert.match(chrome,/\.simple-tree-disclosure::before \{[^}]*border-right:1\.25px solid currentColor/);
  assert.match(chrome,/\.catalog-dir > summary \{[^}]*grid-template-columns:var\(--tree-leading-size\)[^}]*padding:[^}]*var\(--depth,0\)[^}]*box-shadow:none/);
  const resourceRow=chrome.match(/\.resource-row \{[^}]*\}/)[0];
  assert.match(resourceRow,/grid-template-columns:var\(--tree-leading-size\)/);
  assert.match(resourceRow,/margin:0/);
  assert.match(resourceRow,/padding:[^;]*var\(--depth,0\)/);
  assert.match(resourceRow,/border:0/);
  assert.match(chrome,/\.resource-row \.resource-icon \{[^}]*width:14px[^}]*height:14px[^}]*justify-self:center/);
  assert.match(chrome,/\.simple-tree-select \.dir-name-static \{[^}]*font-weight:400/);
  assert.match(chrome,/\.simple-catalog-dir > \.simple-tree-row \{[^}]*background-color:var\(--surface-main\)[^}]*box-shadow:none/);
  assert.match(chrome,/\.simple-tree-children::before \{[^}]*top:0[^}]*bottom:0[^}]*left:calc\(\(var\(--depth,0\) \+ 1\) \* var\(--tree-indent-size\) - 1px\)[^}]*background-color:color-mix\(in srgb,var\(--line-strong\) 32%,transparent\)/);
  assert.match(chrome,/\.simple-tree-children\[hidden\] \{[^}]*display:none/);
  const simpleRow=chrome.match(/\.simple-tree-row \{[^}]*\}/)[0];
  assert.doesNotMatch(simpleRow,/background-image/);
  assert.match(chrome,/\.simple-catalog-dir\.is-active > \.simple-tree-row \{[^}]*background-color:/);
});

test('quick and advanced workspaces share a stable resource-tree width', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  assert.match(css,/\.advanced-workspace,\.simple-workspace \{[^}]*grid-template-columns:minmax\(220px,32%\) minmax\(300px,1fr\)/);
  assert.match(css,/@media \(max-width:720px\) \{[\s\S]*?\.advanced-workspace,\.simple-workspace \{[^}]*grid-template-columns:1fr/);
});

test('application surfaces share one corner radius while semantic circles stay round', () => {
  const files=['src/app.css','src/chrome.css','src/image-manager.css'];
  const css=files.map((file)=>fs.readFileSync(file,'utf8')).join('\n');
  const main=fs.readFileSync('src/main.js','utf8');
  assert.match(css,/--ui-radius:\s*6px/);
  assert.doesNotMatch(css,/border-radius:\s*(?:3|4|5|7|8|9|10|11|999)px/);
  assert.match(css,/\.simple-image-clear \{[^}]*border-radius:50%/);
  assert.match(css,/\.media-floor-create-icon \{[^}]*border-radius:50%/);
  assert.match(css,/\.image-gallery \.delete-image \{[^}]*border-radius:50%/);
  assert.match(main,/const button = '[^']*border-radius:6px/);
  assert.match(main,/card\.style\.cssText='[^']*border-radius:6px/);
});

test('user-facing messages are intact Chinese, not mojibake or English placeholders', () => {
  for (const file of ['src/main.js','src/renderer.js','src/image-manager.js','src/preload.js']) {
    const source=fs.readFileSync(file,'utf8');
    // Earlier encoding damage left runs of '?' where Chinese text used to be.
    assert.doesNotMatch(source,/['"`][^'"`\n]*\?{3,}[^'"`\n]*['"`]/, `${file} still contains mojibake`);
    assert.doesNotMatch(source,/\uFFFD/, `${file} contains a replacement character`);
  }
  const main=fs.readFileSync('src/main.js','utf8');
  assert.match(main,/throw new Error\('请先打开图片资源帖'\)/);
  assert.match(main,/message: '关闭前保存失败：' \+ error\.message/);
  assert.doesNotMatch(main,/'Closing: |'Save before closing failed|'HTTP request failed /);
});

test('batch upload accumulates one attachment token per file', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  // Each upload response carries only its own token; NGA submits them as a tab-separated list
  // (o_attach.value += attach + '\t'). Overwriting stranded every earlier file in temp storage.
  const upload=main.slice(main.indexOf('async function uploadAttachmentFile'), main.indexOf('async function uploadAttachments'));
  assert.match(upload,/attachmentsValue: appendAttachmentToken\(context\.attachmentsValue, data\.attachments\)/);
  assert.match(upload,/attachmentsCheckValue: appendAttachmentToken\(context\.attachmentsCheckValue, data\.attachments_check\)/);
  // The load path may still read data.attachments; only the upload path must not overwrite.
  assert.doesNotMatch(upload,/attachmentsValue: String\(/);
  const fn=main.slice(main.indexOf('function appendAttachmentToken'), main.indexOf("// NGA's attach.php accepts"));
  const appendAttachmentToken=new Function('return ' + fn.slice(fn.indexOf('function')))();
  assert.equal(appendAttachmentToken('', 'a'), 'a\t');
  assert.equal(appendAttachmentToken('a\t', 'b'), 'a\tb\t');
  assert.equal(appendAttachmentToken('existing', 'a'), 'existing\ta\t');
  assert.equal(appendAttachmentToken('a\tb\t', 'b'), 'a\tb\t');
  assert.equal(appendAttachmentToken('a\t', ''), 'a\t');
  assert.equal(appendAttachmentToken(null, 'a'), 'a\t');
  let value='';
  for (let i=1;i<=6;i+=1) value=appendAttachmentToken(value, 'tok'+i);
  assert.equal(value.split('\t').filter(Boolean).length, 6);
});

test('empty resource panels still fill the available height', () => {
  const css=fs.readFileSync('src/app.css','utf8'), html=fs.readFileSync('src/index.html','utf8');
  // The title element is gone, so a leading auto row would strand the workspace at content
  // height (measured 140px of 476px) and leave the rest of the pane blank.
  assert.doesNotMatch(html,/resource-panel-title/);
  assert.doesNotMatch(css,/resource-panel-title/);
  for (const rule of css.match(/\.resource-panel \{[^}]*\}/g)||[]) assert.doesNotMatch(rule,/grid-template-rows:\s*auto/);
  assert.match(css,/\.resource-panel \{[^}]*grid-template-rows:\s*minmax\(0(px)?,\s*1fr\)/s);
  // The last declaration wins, so the compact override must agree with the base rule.
  const overrides=css.match(/\.resource-panel \{ grid-template-rows:[^}]*\}/g)||[];
  assert.equal(overrides.length, 1);
  assert.match(overrides[0],/minmax\(0,1fr\)/);
  assert.match(css,/\.resource-panel \{[^}]*height: 100%/s);
  assert.match(css,/\.editor-mode-panel \{[^}]*height:100%/);
});

test('importing an empty address unloads the workspace instead of only warning', () => {
  const main=fs.readFileSync('src/main.js','utf8'), preload=fs.readFileSync('src/preload.js','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8'), manager=fs.readFileSync('src/image-manager.js','utf8');
  assert.match(preload,/unloadPost: \(\) => ipcRenderer\.invoke\('post:unload'\)/);
  const handler=main.slice(main.indexOf("ipcMain.handle('post:unload'"), main.indexOf("ipcMain.handle('media:load-post'"));
  // The staged image-post save must be flushed through the queue before the contexts are dropped.
  assert.match(handler,/enqueueImageMutation\('unload-flush'/);
  assert.match(handler,/flushPendingImagePost\('unload'\)/);
  assert.ok(handler.indexOf('flushPendingImagePost') < handler.indexOf('mainPostContext = null'));
  for (const reset of ['mainPostContext = null', 'imagePostContext = null', 'imagePostDirty = false', 'imagePostLoadVersion += 1']) assert.ok(handler.includes(reset), `unload must reset ${reset}`);
  // No savePost: unpublished editor text is discarded rather than written back.
  assert.doesNotMatch(handler,/savePost\(/);

  const unload=renderer.slice(renderer.indexOf('async function unloadWorkspace()'), renderer.indexOf('async function loadPostFromUrl()'));
  assert.match(unload,/hasUnpublishedEdits\(\) && !confirm\(/);
  assert.match(renderer,/return getSourceText\(\) !== publishedContent/);
  // A failed flush must abort the unload so pending work is not dropped silently.
  assert.ok(unload.indexOf("setStatus('卸载失败：") < unload.indexOf('currentPostContext = null'));
  assert.match(unload,/return;\s*\}\s*cancelPendingUpdates\(\)/);
  // renderImmediately rebuilds the catalog from the now-empty editor text, clearing both trees.
  for (const reset of ['currentPostContext = null', 'currentMediaContext = null', "appliedDefaultMediaPostUrl = ''", "setSourceValue('')", 'renderImmediately()']) assert.ok(unload.includes(reset), `unload must reset ${reset}`);
  assert.ok(unload.indexOf("setSourceValue('')") < unload.indexOf('renderImmediately()'));
  assert.match(unload,/new CustomEvent\('nga:media-reset'\)/);
  assert.match(renderer,/if \(!currentPostContext && !currentMediaContext\) \{[\s\S]*?\}\s*await unloadWorkspace\(\)/);
  const reset=manager.slice(manager.indexOf("window.addEventListener('nga:media-reset'"), manager.indexOf('loadButton.addEventListener'));
  assert.match(reset,/loadRequestVersion \+= 1/);
  assert.match(reset,/state = \{ images: \[\], attachments: \[\] \}/);
});

test('re-importing an image post flushes staged lazy-saves first', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const handler=main.slice(main.indexOf("ipcMain.handle('media:load-post'"), main.indexOf("ipcMain.handle('media:state'"));
  assert.match(handler,/enqueueImageMutation\('load-post'/);
  assert.match(handler,/flushPendingImagePost\('reload'\)/);
  assert.ok(handler.indexOf('flushPendingImagePost') < handler.indexOf('imagePostContext = context'));
  assert.ok(handler.indexOf("flushPendingImagePost('reload')") < handler.indexOf('openEditablePostContext'));
});

test('post imports publish terminal operation outcomes before idle cleanup', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const chrome=fs.readFileSync('src/chrome.css','utf8');
  for (const name of ['post:load', 'media:load-post']) {
    const start=main.indexOf(`ipcMain.handle('${name}'`);
    const end=main.indexOf(name === 'post:load' ? "ipcMain.handle('post:save'" : "ipcMain.handle('media:state'", start);
    const handler=main.slice(start,end);
    assert.match(handler,/outcome: 'success'/);
    assert.match(handler,/outcome: 'error'/);
    assert.match(handler,/phase: 'idle'/);
  }
  const notice=renderer.slice(renderer.indexOf('function showOperationNotice'), renderer.indexOf('function getSourceText'));
  assert.match(notice,/phase === 'idle'/);
  assert.match(notice,/dataset\.outcome === 'busy'/);
  assert.match(notice,/removeAttribute\('data-countdown'\)/);
  assert.match(notice,/operationNoticeProgress\.offsetWidth/,'a layout boundary restarts consecutive countdowns');
  assert.match(notice,/operationNotice\.dataset\.countdown = 'true'/);
  assert.match(chrome,/\.operation-notice\[data-countdown="true"\] \.operation-notice-progress > span \{ animation:operation-countdown 4\.2s linear forwards; \}/);
  assert.match(chrome,/@keyframes operation-countdown \{ from \{ width:100%; \} to \{ width:0; \} \}/);
  const title=renderer.slice(renderer.indexOf('function noticeTitle'),renderer.indexOf('function showOperationNotice'));
  assert.match(title,/detail\.phase === 'load-banner'\) return '版头帖已打开'/);
  const bannerImport=renderer.slice(renderer.indexOf('async function importBannerPost'),renderer.indexOf('async function loadPostFromUrl'));
  assert.match(bannerImport,/showOperationNotice\(\{ outcome: 'success', phase: 'load-banner', message: openedMessage \}\)/);
});

test('switching the banner post flushes staged image-post saves first', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const handler=main.slice(main.indexOf("ipcMain.handle('post:load'"), main.indexOf("ipcMain.handle('post:save'"));
  assert.match(handler,/enqueueImageMutation\('load-banner'/);
  assert.match(handler,/flushPendingImagePost\('switch-banner'\)/);
  assert.ok(handler.indexOf("flushPendingImagePost('switch-banner')") < handler.indexOf('mainPostContext = await openEditablePostContext'));
});

test('main process proxies attachments over Node TLS and restricts the host', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  assert.match(main,/registerSchemesAsPrivileged/);
  // The windows run on the NGA partition; registering on the default protocol would make every
  // attachment fail with ERR_UNKNOWN_URL_SCHEME.
  assert.match(main,/getNgaSession\(\)\.protocol\.handle\(ATTACHMENT_SCHEME/);
  assert.doesNotMatch(main,/^\s*protocol\.handle\(/m);
  assert.match(main,/installAttachmentProtocol\(\)/);
  assert.match(main,/NGA_ATTACHMENT_HOST_RE\.test\(requested\.hostname\)/);
  assert.match(main,/status: 403/);
  const re=(0,eval)(main.match(/const NGA_ATTACHMENT_HOST_RE = (\/.*\/i);/)[1]);
  assert.ok(re.test('img.nga.178.com'));
  assert.ok(re.test('img.ngacn.cc'));
  assert.ok(!re.test('evil.example.com'));
});

test('attachments follow NGA\'s advertised view host, and upload uses attach_url', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  assert.match(main,/DEFAULT_ATTACHMENT_CDN_HOST = 'img\.nga\.cn'/);
  assert.doesNotMatch(main,/https:\/\/' \+ ATTACHMENT_CDN_HOST/);
  assert.doesNotMatch(main,/'https:\/\/img\.nga\.178\.com/);
  assert.match(main,/target = 'https:\/\/' \+ attachmentCdnHost/,'the proxy must use the advertised host');
  assert.doesNotMatch(main,/selectAttachmentCdnAtStartup/);
  assert.doesNotMatch(main,/ATTACHMENT_VIEW_CANDIDATES/);
  assert.doesNotMatch(main,/probeAttachmentViewHost/);

  const re=(0,eval)(main.match(/const NGA_ATTACHMENT_HOST_RE = (\/.*\/i);/)[1]);
  assert.ok(re.test('img.nga.cn'),'the live CDN must be allowed through the proxy');
  assert.ok(re.test('img8.nga.cn'),'NGA hands out numbered picture hosts too');

  // Same source the webpage uses: __GLOBAL._ATTACH_BASE_VIEW, rewritten onto every attachment.
  assert.match(main,/function noteAttachmentBase\(payload\)/);
  const note=main.match(/function noteAttachmentBase\(payload\) \{[\s\S]*?\n\}/)[0];
  assert.match(note,/_ATTACH_BASE_VIEW/);
  assert.match(note,/NGA_ATTACHMENT_HOST_RE\.test\(host\)/,'an off-site host must be ignored');
  assert.match(note,/attachmentCdnHost = host/);

  const fromView=main.match(/function hostFromAttachBaseView\(value\) \{[\s\S]*?\n\}/)[0];
  const fromViewFn=new Function('value','"use strict";'+fromView.replace(/^function [^{]*\{/,'').replace(/\}$/,''));
  assert.equal(fromViewFn('img.nga.cn/attachments'),'img.nga.cn');
  assert.equal(fromViewFn('https://img.nga.cn/attachments'),'img.nga.cn');
  assert.equal(fromViewFn(''),'');

  assert.match(main,/DEFAULT_UPLOAD_URL = 'https:\/\/img8\.nga\.cn\/attach\.php'/);
  assert.match(main,/data\.attach_url \|\| data\.attach_url_sec \|\| lastUploadUrl/);
  assert.doesNotMatch(main,/attachmentCdnHost \+ '\/attach\.php'/,'uploading must not follow the view CDN');
  assert.match(main,/noteUploadUrl\(data\)/);
});

test('a link to a single reply resolves its thread before opening the editor', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  // post.php answers "版面ID0不存在" for a bare pid, so the tid has to be looked up first.
  assert.match(main,/if \(parsed\.pid && !parsed\.tid\) parsed = \{ \.\.\.parsed, tid: await resolveThreadIdForPid\(parsed\.pid\) \}/);
  const lookup=main.match(/async function resolveThreadIdForPid\(pid\) \{[\s\S]*?\n\}/)[0];
  assert.match(lookup,/read\.php\?pid='/);
  assert.match(lookup,/__output=8/);
  assert.match(lookup,/__R/,'the reply row carries the thread id');
  assert.match(lookup,/找不到这个回复所属的主题/);
  // A pid-only address must still get past the parser to reach that lookup.
  const parse=main.match(/function parsePostUrl\(input\) \{[\s\S]*?\n\}/)[0];
  assert.match(parse,/if \(!tid && !pid\)/);
});

test('NGA replies containing raw tabs still parse', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const fn=main.match(/function escapeControlCharsInJsonStrings\(text\) \{[\s\S]*?\n\}/)[0];
  const escape=new Function('text','"use strict";'+fn.replace(/^function [^{]*\{/,'').replace(/\}$/,''));
  // read.php puts an unescaped tab inside alterinfo, which JSON.parse rejects outright.
  const reply='{"data":{"__R":{"0":{"alterinfo":"[E1 0 0]\tmore","tid":47128398}}}}';
  assert.throws(()=>JSON.parse(reply));
  const parsed=JSON.parse(escape(reply));
  assert.equal(parsed.data.__R['0'].tid,47128398);
  assert.equal(parsed.data.__R['0'].alterinfo,'[E1 0 0]\tmore');
  // Whitespace between tokens is not inside a string and must be left alone.
  assert.equal(JSON.parse(escape('{\n\t"a": 1\n}')).a,1);
  // An escaped quote must not be mistaken for the end of the string.
  assert.equal(JSON.parse(escape('{"a":"say \\" then\tstop"}')).a,'say " then\tstop');
  assert.match(main,/JSON\.parse\(escapeControlCharsInJsonStrings\(trimmed\)\)/);
});

test('media floor switching is permission-lazy, ordered, and cancellable', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const preload=fs.readFileSync('src/preload.js','utf8');
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  assert.match(preload,/listMediaFloors: \(\) => ipcRenderer\.invoke\('media:list-floors'\)/);
  assert.match(preload,/selectMediaFloor: \(pid\) => ipcRenderer\.invoke\('media:select-floor', pid\)/);
  assert.match(preload,/createMediaFloor: \(\) => ipcRenderer\.invoke\('media:create-floor'\)/);
  const loader=main.slice(main.indexOf('async function loadMediaFloorList'), main.indexOf('function floorByPid'));
  assert.match(loader,/new AbortController\(\)/);
  assert.match(loader,/Math\.min\(3, pendingPages\.length\)/);
  assert.match(loader,/broadcastMediaFloors\(\{ floors: updateMediaFloorCache\(groups\)/);
  assert.match(loader,/failedPages: failures/);
  assert.match(main,/mediaFloorEditability\.clear\(\)/);
  const select=main.slice(main.indexOf('async function selectMediaFloor'), main.indexOf('async function createMediaFloor'));
  assert.ok(select.indexOf("flushPendingImagePost('switch-floor')") < select.indexOf('openEditablePostContext('));
  assert.match(select,/markFloorEditability\(tid, floor\.pid, 'editable'\)/);
  assert.match(select,/markFloorEditability\(tid, floor\.pid, 'denied'\)/);
  assert.match(select,/const floorName = mediaFloorName\(floor\)/);
  assert.match(select,/正在打开' \+ floorName/);
  assert.match(select,/已切换到' \+ floorName/);
  assert.match(select,/无法编辑' \+ floorName/);
  assert.doesNotMatch(select,/floor\.label/);
  const html=fs.readFileSync('src/index.html','utf8');
  assert.match(manager,/floorState\.floors\.filter/);
  assert.match(html,/搜索楼层、作者或标题/);
  assert.match(manager,/\$\{floor\.label\} \$\{floor\.authorName \|\| ''\} \$\{floor\.lou\} \$\{floorSubject\(floor\)\}/);
  assert.match(manager,/class="media-floor-subject"/);
  assert.match(manager,/renderFloorList\(\)/);
});

test('floor switching clears and suspends stale gallery hover previews', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  const domain=fs.readFileSync('src/media-floor-domain.js','utf8');
  assert.match(html,/id="mediaFloorTrigger"[^>]*>主题层<\/button>/);
  assert.match(manager,/hoverPreviewSuspended = true;\s*hideHoverPreview\(\);\s*closeFloorPopup\(\)/);
  assert.match(manager,/finally \{ hoverPreviewSuspended = false; \}/);
  assert.match(manager,/image\.addEventListener\('load', \(\) => \{ if \(!active \|\| hoverPreviewSuspended/);
  assert.match(manager,/gallery\.addEventListener\('mouseover', \(event\) => \{ if \(hoverPreviewSuspended\) return;/);
  assert.match(manager,/if \(!samePostIdentity\(state\.context, next\.context\)\) hideHoverPreview\(\)/);
  assert.match(manager,/floor\.kind === 'topic' \? '主题层' : floor\.lou \+ '楼'/);
  assert.match(domain,/floor\.pid > 0 \? floor\.lou \+ '楼' : '主题层'/);
  assert.match(html,/主题帖：read\.php\?tid=/,'post-type terminology remains unchanged in setup');
});

test('new floor replies use the fixed body and preserve partial success', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  const create=main.slice(main.indexOf('async function createMediaFloor'), main.indexOf('function attachmentIdOf'));
  assert.match(create,/action: 'reply'/);
  assert.match(create,/post_content: '图片资源'/);
  assert.match(create,/waitForSaveCooldown/);
  assert.match(create,/replyCreationResult\(response, tid\)/);
  assert.match(create,/if \(!creation\.created\)/);
  assert.match(create,/created = true/);
  assert.match(create,/部分成功：楼层已创建，但暂时无法切换/);
  assert.match(create,/created: true, switched: false, partial: true/);
  assert.match(manager,/confirm\('将发布一个新回复。'\)/);
  assert.doesNotMatch(manager,/新楼层会永久保留|正文为/);
  assert.match(manager,/api\.createMediaFloor\(\)/);
  assert.match(main,/sendMenuAction\('create-media-floor'\)/);
});

test('publish uses the submitted snapshot as baseline and exposes operation feedback', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const html=fs.readFileSync('src/index.html','utf8');
  const publish=renderer.slice(renderer.indexOf('async function saveCurrentPost'), renderer.indexOf('// Re-imports the currently loaded banner post'));
  assert.match(publish,/const submittedContent = getSourceText\(\)/);
  assert.match(publish,/const submittedSubject = String\(currentPostContext\.subject \|\| ''\)/);
  assert.match(publish,/savePost\(submittedContent, submittedSubject\)/);
  assert.match(publish,/publishedContent = submittedContent/);
  assert.match(publish,/publishedSubject = savedSubject/);
  assert.match(publish,/subjectChangedDuringPublish/);
  assert.match(publish,/savePostLabel\.textContent = '发布中…'/);
  assert.match(publish,/savePostLabel\.textContent = '已发布'/);
  assert.match(publish,/publishing = false/);
  assert.match(renderer,/getSourceText\(\) !== publishedContent \|\| String\(currentPostContext\.subject \|\| ''\) !== publishedSubject/);
  assert.match(html,/id="operationNotice"[^>]*aria-live="polite"/);
  assert.match(html,/id="operationNoticeProgress"/);
  assert.match(renderer,/outcome === 'success'/);
});

test('gallery reconciles image identities without rebuilding unchanged cards', () => {
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  assert.match(manager,/const existing = new Map\(\[\.\.\.gallery\.querySelectorAll\('\.card\[data-image-identity\]'\)/);
  assert.match(manager,/existing\.forEach\(\(card\) => card\.remove\(\)\)/);
  assert.match(manager,/loading="lazy" decoding="async"/);
  assert.match(manager,/applyCooldown\(\{ until: cooldownUntil \}\)/);
  assert.doesNotMatch(manager,/cooldownTimer[^\n]*render\(/);
});

test('simple mode refreshes dirty initial icons even when the content fingerprint is unchanged', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const update=renderer.slice(renderer.indexOf('function updateResourceList'),renderer.indexOf('function updateModelLines'));
  assert.match(update,/simpleNeedsRender = true/);
  assert.match(update,/previousFp&&previousFp\.content===nextFp\.content[\s\S]*?!simpleModePanel\.hidden&&simpleNeedsRender\)rebuildSimpleMode\(currentProjection\.tree\)/);
  assert.doesNotMatch(update,/currentProjection=null/);
  assert.match(update,/!simpleModePanel\.hidden\)rebuildSimpleMode\(currentProjection\.tree\)/);
  assert.match(renderer,/occupancyTone\(items\.filter\(item=>item\.type===type\)\)/);
});

test('banner post subjects are local drafts and publish through the existing post save IPC', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const preload=fs.readFileSync('src/preload.js','utf8');
  const main=fs.readFileSync('src/main.js','utf8');
  for(const id of ['bannerSubjectControl','bannerSubjectDisplay','bannerSubjectInput','unpublishedStatus']) assert.match(html,new RegExp('id="'+id+'"'));
  assert.doesNotMatch(html,/id="undoWorkspace"/);
  assert.doesNotMatch(html,/id="editBannerSubject"|id="commitBannerSubject"|id="cancelBannerSubject"/);
  assert.match(html,/id="bannerSubjectInput"[^>]*maxlength="100"/);
  assert.match(renderer,/function editableBannerPost\(context = currentPostContext\)/);
  assert.match(renderer,/return Boolean\(loadedPost\(context\) && context\.pid != null\)/);
  assert.match(renderer,/function commitBannerSubjectEdit/);
  assert.match(renderer,/function beginBannerSubjectEdit/);
  assert.match(renderer,/function setBannerSubjectWidth/);
  assert.match(renderer,/context\.measureText\(String\(value \|\| ''\)\)\.width/);
  assert.match(renderer,/bannerSubjectInput\.addEventListener\('blur'/);
  assert.match(renderer,/event\.key === 'Escape'/);
  assert.match(renderer,/isTopicPost\(currentPostContext\) && !subject/);
  assert.match(renderer,/subjectUndoStack\.push\(\{ before: previous, after: subject, bodyVersion: bodyHistoryVersion\(\) \}\)/);
  assert.match(renderer,/待发布修改：' \+ \(unpublished \? '有' : '无'\)/);
  assert.match(renderer,/publishedSubject = String\(currentPostContext\.subject \|\| ''\)/);
  assert.match(preload,/savePost: \(content, subject\) => ipcRenderer\.invoke\('post:save', content, subject\)/);
  assert.match(main,/async function savePost\(content, subject\)/);
  assert.match(main,/nextSubject\.length > 100/);
  assert.match(main,/if \(topic && !nextSubject\)/);
  assert.match(main,/subjectOverride: context\.subject/);
  assert.match(main,/subject: state\.subjectOverride/);
  assert.match(main,/ipcMain\.handle\('post:save', async \(_event, content, subject\)/);
});

test('current toolbar, reply titles, and image header use the new explicit layout', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const chrome=fs.readFileSync('src/chrome.css','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  assert.match(html,/class="toolbar-actions"[\s\S]*id="changePost"[\s\S]*id="bannerSubjectDisplay"[\s\S]*id="bannerSubjectInput"[\s\S]*id="reimportPost"[\s\S]*id="savePost"[\s\S]*id="setTopicPin"/);
  assert.doesNotMatch(html,/id="savePost"[^>]*is-primary/);
  assert.doesNotMatch(html,/id="undoWorkspace"/);
  assert.match(chrome,/\.editor-tab\.is-active::after[^}]*bottom:0[^}]*height:2px/);
  assert.match(chrome,/grid-template-columns:minmax\(0,1fr\) auto minmax\(0,1fr\)/);
  assert.match(chrome,/--subject-width:150px/);
  assert.match(chrome,/\.banner-subject-display[^}]*text-align:center/);
  assert.match(renderer,/if \(Number\(post\.pid\) > 0\) return subject \|\| '无标题'/);
  assert.doesNotMatch(renderer,/回复帖不能修改主题标题/);
  for(const id of ['imageSubjectControl','imageManagerTitle','imageSubjectText','imageSubjectInput']) assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(manager,/function commitSubjectEdit/);
  assert.match(manager,/api\.saveMediaSubject\(nextSubject\)/);
  assert.match(html,/class="image-panel-kind">图片资源帖<\/span>[\s\S]*id="imageManagerChange"[\s\S]*id="imageManagerTitle"[\s\S]*id="imageManagerRefresh"[\s\S]*id="mediaFloorPicker"[\s\S]*id="mediaFloorAdd"/);
  assert.match(manager,/refreshButton\?\.addEventListener\('click'/);
  assert.match(manager,/changeButton\?\.addEventListener\('click'/);
  assert.match(chrome,/\.media-floor-create-icon[^}]*place-items:center/);
});

test('preview uses an adaptive 25em default height before manual resizing', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  const adaptiveRows='min\\(25em,calc\\(100vh - 249px\\)\\) 5px minmax\\(220px,1fr\\) 24px';
  assert.match(css,new RegExp('/\\* Final shell layout:[^\\n]*\\*/[\\s\\S]*?\\.app-shell \\{ grid-template-rows:'+adaptiveRows+'; \\}'));
  assert.match(css,new RegExp('@media \\(max-width:1000px\\) \\{ \\.app-shell \\{ grid-template-rows:'+adaptiveRows+'; \\} \\}'));
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  assert.match(renderer,/appShell\.style\.gridTemplateRows = previewHeight \+ 'px '/);
});

test('topic pin settings are topic-only and use semantic IPC values', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const preload=fs.readFileSync('src/preload.js','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const main=fs.readFileSync('src/main.js','utf8');
  assert.match(html,/id="setTopicPin"[\s\S]*data-lucide="arrow-up-to-line"/);
  assert.match(html,/id="topicPinDialog"[\s\S]*name="level" value="direct" checked[\s\S]*name="featured" value="keep" checked[\s\S]*name="recommended" value="keep" checked/);
  assert.match(preload,/setTopicPin: \(settings\) => ipcRenderer\.invoke\('post:set-pin', settings\)/);
  assert.match(renderer,/setTopicPinButton\.disabled = publishing \|\| pinning \|\| !isTopicPost\(currentPostContext\)/);
  assert.match(renderer,/window\.bbcodePreview\.setTopicPin\(settings\)/);
  assert.match(main,/__lib: 'topic_top'[\s\S]*__act: 'set'[\s\S]*level: String\(params\.level\)[\s\S]*opt: params\.opt/);
  assert.match(main,/回复帖不能设置置顶/);
});

test('post setup and topic pin dialogs use consistent primary and cancel actions', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const chrome=fs.readFileSync('src/chrome.css','utf8');
  assert.match(html,/id="postSetupSubmit" class="dialog-primary"[\s\S]*id="postSetupCancel" class="dialog-secondary"/);
  assert.match(html,/id="topicPinSubmit" class="dialog-primary"[\s\S]*id="topicPinCancel" class="dialog-secondary"/);
  assert.match(chrome,/\.post-setup-card h1 \{ text-align:left; \}/);
  assert.match(chrome,/\.post-setup-actions \.dialog-primary \{[^}]*background:var\(--accent-main\)[^}]*color:#fff/);
  assert.match(chrome,/\.post-setup-actions \.dialog-secondary,[^}]*background:var\(--surface-main\)[^}]*color:var\(--text-main\)/);
});

test('advanced resource headers stay on the inspector surface', () => {
  const chrome=fs.readFileSync('src/chrome.css','utf8');
  assert.match(chrome,/\.resource-inspector \.resource-detail\.catalog-resource \{[^}]*background:transparent/);
  assert.match(chrome,/\.resource-inspector \.resource-detail-header \{ background:transparent; \}/);
  assert.match(chrome,/\.resource-inspector \.resource-detail-body \{[^}]*background:var\(--surface-subtle\)/);
});

test('floor popup fits the image manager and application tooltips cover ordinary controls', () => {
  const chrome=fs.readFileSync('src/chrome.css','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  assert.match(chrome,/\.embedded-image-manager \{[^}]*container-type:inline-size/);
  assert.match(chrome,/\.embedded-image-manager \.media-floor-popup \{ width:min\(330px,calc\(100cqw - 10px\),calc\(100vw - 16px\)\); \}/);
  assert.match(renderer,/const selector='\[data-tooltip-kind\],\[data-app-tooltip\]'/);
  assert.match(renderer,/new MutationObserver/);
  assert.match(renderer,/node\.dataset\.appTooltip=title;node\.removeAttribute\('title'\)/);
  assert.match(renderer,/!target\.closest\('\.preview-pane'\)/);
  assert.match(chrome,/\.resource-tooltip\.is-plain \.tooltip-path/);
});

test('empty resource tips are explicit and toolbar tips use vertical placement', () => {
  const chrome=fs.readFileSync('src/chrome.css','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  assert.match(renderer,/value:empty\?'\(空\)':String\(value\),empty/);
  assert.match(renderer,/data-tooltip-empty=/);
  assert.match(renderer,/data\.tooltipEmpty==='true'\?' is-empty'/);
  assert.match(chrome,/\.resource-tooltip \.tooltip-value\.is-empty \{[^}]*color:var\(--text-secondary\)/);
  assert.match(renderer,/target\.closest\('\.main-toolbar,\.image-panel-title'\)/);
  assert.match(renderer,/top=rect\.bottom\+gap/);
  assert.match(renderer,/top=rect\.top-tip\.height-gap/);
  assert.match(renderer,/left=rect\.right\+gap,top=rect\.top/);
});

test('Windows top-level native menus receive additional label spacing', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  assert.match(main,/function topLevelMenuLabel\(label\)/);
  assert.match(main,/process\.platform === 'win32' \? '\\u2002' \+ label \+ '\\u2002'/);
  for(const label of ['文件','编辑','视图','窗口','帮助']) assert.match(main,new RegExp("label: topLevelMenuLabel\\('"+label+"'\\)"));
});

test('image subjects save immediately and synchronize with banner subject drafts', () => {
  const preload=fs.readFileSync('src/preload.js','utf8');
  const main=fs.readFileSync('src/main.js','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const manager=fs.readFileSync('src/image-manager.js','utf8');
  const chrome=fs.readFileSync('src/chrome.css','utf8');
  assert.match(preload,/saveMediaSubject: \(subject\) => ipcRenderer\.invoke\('media:subject', subject\)/);
  assert.match(main,/ipcMain\.handle\('media:subject'/);
  const save=main.slice(main.indexOf('async function saveMediaSubject(subject, signal)'),main.indexOf('async function saveMediaSubjectTransaction'));
  assert.match(save,/const nextSubject = String\(subject == null \? '' : subject\)\.trim\(\)/);
  assert.match(save,/if \(topic && !nextSubject\)/);
  assert.match(save,/const saved = await saveContext\(working, working\.content, undefined, signal\)/);
  assert.ok(save.indexOf('const saved = await saveContext') < save.indexOf('imagePostContext = saved.context'),'failed saves must not replace the authoritative context');
  assert.match(manager,/subjectInput\?\.addEventListener\('blur',[\s\S]*commitSubjectEdit/);
  assert.match(manager,/event\.key === 'Enter'[\s\S]*commitSubjectEdit/);
  assert.match(manager,/event\.key === 'Escape'[\s\S]*cancelSubjectEdit/);
  assert.match(manager,/subjectInput\.value = nextSubject[\s\S]*标题保存失败/,'failed input remains available for retry');
  assert.match(manager,/ensureSubjectSaved\(\{ waitForCooldown: true \}\)/);
  assert.match(renderer,/nga:banner-subject-draft/);
  assert.match(renderer,/nga:media-subject-saved/);
  assert.match(manager,/nga:banner-subject-saved/);
  assert.match(chrome,/\.banner-subject-display\.is-untitled-reply,\.image-subject-display\.is-untitled-reply[\s\S]*font-weight:400/);
  assert.match(chrome,/\.banner-subject-display\.is-untitled-reply,\.image-subject-display\.is-untitled-reply[\s\S]*color:color-mix\(in srgb,var\(--text-secondary\) 68%,var\(--surface-main\)\)/);
  assert.doesNotMatch(chrome,/is-untitled-reply[\s\S]{0,160}color-badge-text-resource/);
});

test('editable post contexts share cooldown waiting and retry code 39 once', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const gate=main.slice(main.indexOf('async function openEditablePostContext'), main.indexOf('async function refreshPostContext'));
  assert.match(gate,/waitForSaveCooldown\(trace\)/);
  assert.match(gate,/retryDelay\(String\(error && error\.message/);
  assert.match(gate,/rateLimitRetries >= 1/);
  assert.match(gate,/正在等待 NGA 操作限制解除/);
  const select=main.slice(main.indexOf('async function selectMediaFloor'), main.indexOf('async function createMediaFloor'));
  assert.match(select,/openEditablePostContext/);
  assert.match(select,/!\/\^39:\/\.test\(error\.message\)/);
  assert.match(main,/data\.__MESSAGE[\s\S]*code \+ ':'/);
});

test('post terminology uses 帖 while preserving the clipboard word 粘贴', () => {
  const sources=['src/index.html','src/renderer.js','src/image-manager.js','src/main.js'].map((file)=>fs.readFileSync(file,'utf8')).join('\n');
  assert.doesNotMatch(sources,/打开或更换帖子|更换帖子|重新导入|版头贴|图片贴|主题贴|回复贴|置顶贴/);
  assert.match(sources,/粘贴/);
});

test('status error count opens an accessible detail list with source navigation', () => {
  const html=fs.readFileSync('src/index.html','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const css=fs.readFileSync('src/app.css','utf8');
  assert.match(html,/id="errorStatus"[^>]*aria-expanded="false"[^>]*aria-controls="errorDetailsPopover"/);
  assert.match(html,/id="errorDetailsPopover"[^>]*role="dialog"/);
  assert.match(html,/id="errorDetailsList"[^>]*role="list"/);
  assert.match(renderer,/function errorDetailItems\(\)/);
  assert.match(renderer,/kind: 'runtime'/);
  assert.match(renderer,/diagnostics\.find\(\(item\) => item\.id === errorButton\.dataset\.errorId\)/);
  assert.match(renderer,/advancedModeTab\.click\(\);[\s\S]*locateCodeRange\(issue\.from, issue\.to\)/);
  assert.match(renderer,/event\.key === 'Escape' && !errorDetailsPopover\.hidden/);
  assert.match(css,/@media \(max-width:720px\) \{ #errorStatus \{ display:block!important; \}/);
});

test('application controls use a thin keyboard ring and suppress pointer-only outlines', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  const imageCss=fs.readFileSync('src/image-manager.css','utf8');
  const chrome=fs.readFileSync('src/chrome.css','utf8');
  assert.match(css,/:focus:not\(:focus-visible\)[\s\S]*?outline:none!important;[\s\S]*?box-shadow:none!important;/);
  assert.match(css,/:focus-visible[\s\S]*?outline:1px solid var\(--accent-main\)!important;[\s\S]*?outline-offset:1px;[\s\S]*?box-shadow:none!important;/);
  assert.match(css,/:not\(\.preview-pane \*\)/);
  assert.match(css,/@media \(forced-colors:active\)/);
  assert.match(imageCss,/\.embedded-image-manager :where\(button,input\):focus-visible \{ outline:1px solid/);
  assert.match(chrome,/#appShell :where\(input,textarea,select\):focus-visible[\s\S]*?outline:none!important;[\s\S]*?box-shadow:none!important;/);
  assert.match(chrome,/\.statusbar \.statusbar-item:not\(\.has-changes\):not\(\.is-error\)[^}]*font-weight:400/);
});

test('final chrome aligns status, floor controls, dropzone, and media surfaces', () => {
  const chrome=fs.readFileSync('src/chrome.css','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const subject=chrome.match(/\.banner-subject-display \{[^}]*\}/)[0];
  const subjectHover=chrome.match(/\.banner-subject-display:hover:not\(:disabled\) \{[^}]*\}/)[0];
  assert.match(subject,/border:1px solid var\(--line-soft\)/);
  assert.match(subject,/background:var\(--surface-subtle\)/);
  assert.match(subject,/color:var\(--text-secondary\)/);
  assert.match(subjectHover,/background:color-mix/);
  assert.match(subjectHover,/border-color:var\(--line-soft\)!important/);
  assert.match(subjectHover,/color:var\(--text-secondary\)/);
  assert.match(chrome,/\.statusbar \{[^}]*align-items:center[^}]*font:12px\/24px/);
  assert.match(chrome,/\.statusbar \.statusbar-item,\.statusbar \.statusbar-message \{[^}]*display:flex[^}]*align-items:center[^}]*font-size:12px[^}]*line-height:24px/);
  assert.match(chrome,/\.media-floor-trigger,\.embedded-image-manager \.media-floor-option \{ font-size:11px; \}/);
  assert.match(chrome,/\.image-dropzone \{ display:grid; place-items:center; align-content:center; \}/);
  assert.match(chrome,/--media-surface:color-mix\(in srgb,var\(--surface-subtle\) 60%,var\(--surface-raised\)\)/);
  assert.match(chrome,/\.image-gallery,\.embedded-image-manager \.image-manager-empty \{ background:var\(--media-surface\); \}/);
  assert.doesNotMatch(renderer,/可使用：/);
  assert.match(renderer,/check\.setAttribute\('aria-hidden', 'true'\)/);
  assert.match(renderer,/node\.setAttribute\('aria-label', '链接有效：' \+ message\)/);
});

test('live preview commits only a settled, generation-owned NGA parse', () => {
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const render=renderer.slice(renderer.indexOf('function render(rebuildCatalog'),renderer.indexOf('function initMainResize'));
  assert.match(render,/renderWithOriginalParser\(txt, renderSequence\)/);
  assert.match(render,/createPreviewCandidate/);
  assert.match(render,/visibility: 'hidden'/);
  assert.match(render,/hydrateRandomBlocks/);
  assert.match(render,/collapse\.loadr\(container, argsId\)/);
  assert.match(render,/version !== updateVersion \|\| renderSequence !== previewRenderSequence/);
  assert.match(render,/preview\.replaceChildren/);
  assert.match(render,/finally \{[\s\S]*window\.ubbcode\.regexplock = 0/,'outer and randomblock failures must not permanently lock later renders');
});

test('Monaco find close stays above action tips', () => {
  const css=fs.readFileSync('src/app.css','utf8');
  assert.match(css,/#source \.monaco-editor \.find-widget \{ z-index:2600; \}/);
});

test('code and native context menus use explicit editing command paths', () => {
  const main=fs.readFileSync('src/main.js','utf8');
  const preload=fs.readFileSync('src/preload.js','utf8');
  const renderer=fs.readFileSync('src/renderer.js','utf8');
  const adapter=fs.readFileSync('src/editor-adapter.js','utf8');
  assert.doesNotMatch(main,/document\.elementFromPoint/);
  assert.match(main,/ipcMain\.on\('app:context-menu', showContextMenu\)/);
  assert.match(main,/contents\[command\]\(\)/);
  assert.match(main,/sendMenuAction\('editor-' \+ action\)/);
  assert.match(preload,/showContextMenu: \(payload\) => ipcRenderer\.send\('app:context-menu', payload\)/);
  assert.match(preload,/clipboard, contextBridge, ipcRenderer/);
  assert.match(preload,/readClipboardText: \(\) => clipboard\.readText\(\)/);
  assert.match(preload,/writeClipboardText: \(text\) => clipboard\.writeText/);
  assert.match(adapter,/getSelectedText\(\)[\s\S]*model\.getValueInRange/);
  assert.match(adapter,/executeEdits\('context-menu'/);
  assert.match(adapter,/selectAll\(\)[\s\S]*model\.getFullModelRange\(\)/);
  assert.match(renderer,/function runEditorContextAction/);
  assert.match(renderer,/function initEditContextMenus/);
  assert.match(renderer,/nativeInMonacoWidget/);
  assert.match(renderer,/activeEditor\.replaceSelections\(window\.bbcodePreview\.readClipboardText\(\)\)/);
  assert.match(renderer,/window\.bbcodePreview\.writeClipboardText\(selected\)/);
});
