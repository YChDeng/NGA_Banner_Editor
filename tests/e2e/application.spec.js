'use strict';

const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { test, expect, _electron: electron } = require('@playwright/test');
const electronExecutable = require('electron');

let electronApp;
let page;
let userDataDir;

async function openFixtureWorkspace() {
  await page.locator('#postSetupBannerUrl').fill('https://bbs.nga.cn/read.php?tid=47168557');
  await page.locator('#postSetupImageUrl').fill('https://bbs.nga.cn/read.php?tid=47168557&pid=9001');
  await page.locator('#postSetupSubmit').click();
  await expect(page.locator('#postSetupGate')).toBeHidden();
  await expect(page.locator('#bannerSubjectText')).toHaveText('测试版头');
}

test.beforeEach(async () => {
  userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nga-banner-e2e-'));
  const environment = { ...process.env, NGA_E2E: '1', NGA_E2E_USER_DATA: userDataDir };
  delete environment.ELECTRON_RUN_AS_NODE;
  electronApp = await electron.launch({
    executablePath: electronExecutable,
    args: [path.resolve(__dirname, '../..')],
    env: environment
  });
  page = await electronApp.firstWindow();
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.waitForFunction(() => window.__NGA_APP_READY === true);
});

test.afterEach(async () => {
  await electronApp?.close();
  fs.rmSync(userDataDir, { recursive: true, force: true });
});

test('publishing a new topic switches the workspace and its persisted source', async () => {
  await openFixtureWorkspace();
  await page.locator('#savePost').click();
  await expect(page.locator('#publishDialog')).toBeVisible();
  await expect(page.locator('#publishDialog input[type="text"]')).toHaveCount(0);
  await expect(page.locator('#publishSubmit')).toBeDisabled();
  await expect(page.locator('#publishBoard')).toHaveText('发布到 鸣潮（fid=854）');
  await page.locator('input[name="publishMode"][value="new"]').check();
  await page.locator('#publishSubmit').click();
  await expect(page.locator('#publishDialog')).toBeHidden();
  expect(await page.evaluate(() => window.__ngaE2E.lastNewPublication().subject)).toBe('测试版头');
  await expect(page.locator('#bannerSubjectText')).toHaveText('测试版头');
  await expect(page.locator('#unpublishedStatus')).toHaveText('待发布修改：无');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lastWorkspaceV1')).bannerUrl)).toBe('https://bbs.nga.cn/read.php?tid=999999');
  await expect(page.locator('#postUrl')).toHaveValue('https://bbs.nga.cn/read.php?tid=999999');
  await page.locator('#bannerSubjectDisplay').click();
  await page.locator('#bannerSubjectInput').fill('修改后的标题');
  await page.locator('#bannerSubjectInput').press('Enter');
  await page.locator('#savePost').click();
  await expect(page.locator('#publishSubmit')).toBeEnabled();
  await page.locator('#publishSubmit').click();
  await expect(page.locator('#unpublishedStatus')).toHaveText('待发布修改：无');
});

test('workspace modes preserve the frozen visual contract', async () => {
  await openFixtureWorkspace();
  await expect(page.locator('#simpleModePanel')).toBeVisible();
  await expect(page).toHaveScreenshot('workspace-quick-light.png');

  await page.locator('#advancedModeTab').click();
  await expect(page.locator('#advancedModePanel')).toBeVisible();
  await expect(page).toHaveScreenshot('workspace-advanced-light.png');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page).toHaveScreenshot('workspace-advanced-dark.png');
});

test('categories are title drafts; title color saves independently without publishing those drafts', async () => {
  await openFixtureWorkspace();
  await expect(page.locator('#savePost')).toHaveAttribute('data-app-tooltip', '发布帖子');
  await expect(page.locator('#topicCategory svg')).toHaveCount(1);
  await expect(page.locator('#topicColor svg')).toHaveCount(1);
  await expect(page.locator('#topicColor')).toHaveAttribute('data-app-tooltip', '标题样式');
  await page.locator('#topicCategory').click();
  await expect(page.locator('#topicCategoryOptions')).toContainText('版主指定');
  await expect(page.locator('#topicToolsSubmit')).toBeDisabled();
  await expect(page).toHaveScreenshot('topic-categories-light.png');
  await page.locator('input[name="category"]').first().check();
  await page.locator('#topicToolsSubmit').click();
  await expect(page.locator('#bannerSubjectText')).toHaveText('[综合] 测试版头');
  await expect(page.locator('#unpublishedStatus')).toHaveText('待发布修改：有');
  await page.locator('#simpleResourceSearch').focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('#bannerSubjectText')).toHaveText('测试版头');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(page.locator('#bannerSubjectText')).toHaveText('[综合] 测试版头');
  await page.locator('#topicColor').click();
  await expect(page.locator('select[name="color"]')).toHaveValue('blue');
  await expect(page.locator('input[name="bold"]')).toBeChecked();
  await expect(page.locator('input[name="styleFeatured"][value="keep"]')).toBeChecked();
  await expect(page.locator('input[name="styleRecommended"][value="keep"]')).toBeChecked();
  await page.locator('select[name="color"]').selectOption('red');
  await expect(page.locator('input[name="styleFeatured"][value="add"]')).toBeChecked();
  await expect(page.locator('input[name="styleRecommended"][value="add"]')).toBeChecked();
  await page.locator('input[name="styleFeatured"][value="keep"]').check();
  await page.locator('input[name="styleRecommended"][value="remove"]').check();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page).toHaveScreenshot('topic-color-dark.png');
  await page.locator('#topicToolsSubmit').click();
  await expect(page.locator('#topicToolsDialog')).toBeHidden();
  expect(await page.evaluate(() => window.__ngaE2E.lastTopicColor().color)).toBe('red');
  expect(await page.evaluate(() => window.__ngaE2E.lastTopicColor().featured)).toBe('keep');
  expect(await page.evaluate(() => window.__ngaE2E.lastTopicColor().recommended)).toBe('remove');
  await expect(page.locator('#statusMessage')).toHaveText('已提交标题样式修改');
  await expect(page.locator('#bannerSubjectText')).toHaveText('[综合] 测试版头');
  await expect(page.locator('#unpublishedStatus')).toHaveText('待发布修改：有');
});

test('category errors can retry, oversized titles are rejected and dialog cancellation is non-mutating', async () => {
  await openFixtureWorkspace();
  await page.evaluate(() => window.__ngaE2E.setCategoryFailure(true));
  await page.locator('#topicCategory').click();
  await expect(page.locator('#topicToolsStatus')).toContainText('加载失败');
  await page.evaluate(() => window.__ngaE2E.setCategoryFailure(false));
  await page.locator('#topicToolsReload').click();
  await expect(page.locator('input[name="category"]')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.locator('#topicToolsDialog')).toBeHidden();
  await expect(page.locator('#unpublishedStatus')).toHaveText('待发布修改：无');
  await page.locator('#bannerSubjectDisplay').click();
  await page.locator('#bannerSubjectInput').fill('长'.repeat(100));
  await page.locator('#bannerSubjectInput').press('Enter');
  await page.locator('#topicCategory').click();
  await page.locator('input[name="category"]').first().check();
  await page.locator('#topicToolsSubmit').click();
  await expect(page.locator('#topicToolsStatus')).toContainText('超过 100');
});

test('reply title classification remains available but topic color is disabled', async () => {
  await page.locator('#postSetupBannerUrl').fill('https://bbs.nga.cn/read.php?tid=47168557&pid=9001');
  await page.locator('#postSetupSubmit').click();
  await expect(page.locator('#postSetupGate')).toBeHidden();
  await expect(page.locator('#topicCategory')).toBeEnabled();
  await expect(page.locator('#topicColor')).toBeDisabled();
  await expect(page.locator('#topicColor')).toHaveAttribute('data-app-tooltip', '回复帖不能设置主题标题样式');
});

test('compact viewport keeps toolbar and status controls visible', async () => {
  await page.setViewportSize({ width: 960, height: 640 });
  await openFixtureWorkspace();
  await expect(page.locator('.main-toolbar')).toBeVisible();
  await expect(page.locator('.statusbar')).toBeVisible();
  await expect(page).toHaveScreenshot('workspace-quick-compact.png');
});

test('canceling the image file chooser leaves the application responsive', async () => {
  await openFixtureWorkspace();
  const chooserPromise = page.waitForEvent('filechooser');
  await page.locator('#imageDropzone').click();
  const chooser = await chooserPromise;
  await chooser.setFiles([]);
  await page.locator('#advancedModeTab').click();
  await expect(page.locator('#advancedModePanel')).toBeVisible();
  await expect(page.locator('#statusMessage')).not.toContainText('正在上传');
});

test('switching to a post with quote blocks replaces the previous preview', async () => {
  await openFixtureWorkspace();
  await expect(page.locator('#preview')).toContainText('测试版头');

  const quoteBannerUrl = await page.evaluate(() => window.__ngaE2E.quoteBannerUrl);
  await page.locator('#changePost').click();
  await page.locator('#postSetupBannerUrl').fill(quoteBannerUrl);
  await page.locator('#postSetupImageUrl').fill('');
  await page.locator('#postSetupSubmit').click();

  await expect(page.locator('#postSetupGate')).toBeHidden();
  await expect(page.locator('#preview .quote')).toHaveCount(3);
  await expect(page.locator('#preview')).toContainText('第三段引用内容');
  await expect(page.locator('#preview')).not.toContainText('测试版头');
  await expect(page.locator('#statusMessage')).not.toContainText('NGA 渲染失败');
  await expect(page.locator('.preview-candidate-host')).toHaveCount(0);
});

test('render failures retain same-post output but clear output after a post switch', async () => {
  await openFixtureWorkspace();
  await expect(page.locator('#preview')).toContainText('测试版头');
  await page.evaluate(() => {
    window.__ngaOriginalBbsCode = window.ubbcode.bbsCode;
    window.ubbcode.bbsCode = () => { throw new Error('确定性渲染失败'); };
  });

  await page.locator('#reimportPost').click();
  await expect(page.locator('#statusMessage')).toContainText('NGA 渲染失败');
  await expect(page.locator('#preview')).toContainText('测试版头');
  await expect(page.locator('.preview-candidate-host')).toHaveCount(0);

  const quoteBannerUrl = await page.evaluate(() => window.__ngaE2E.quoteBannerUrl);
  await page.locator('#changePost').click();
  await page.locator('#postSetupBannerUrl').fill(quoteBannerUrl);
  await page.locator('#postSetupImageUrl').fill('');
  await page.locator('#postSetupSubmit').click();
  await expect(page.locator('#postSetupGate')).toBeHidden();
  await expect(page.locator('#statusMessage')).toContainText('NGA 渲染失败');
  await expect(page.locator('#preview')).toBeEmpty();
  await expect(page.locator('.preview-candidate-host')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => Object.values(window.ubbcode.bbscodeConvArgsSave || {}).filter((args) => args?.c === document.querySelector('#preview')).length)).toBe(0);
});

test('superseded preview candidates release their DOM and parser state', async () => {
  await openFixtureWorkspace();
  await page.evaluate(() => {
    const reload = document.querySelector('#reimportPost');
    reload.click();
    reload.click();
  });

  await expect(page.locator('#statusMessage')).toContainText('已按 NGA 的显示效果重新渲染');
  await expect(page.locator('#preview')).toContainText('测试版头');
  await expect(page.locator('.preview-candidate-host')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => Object.keys(window.ubbcode.bbscodeConvArgsSave || {}).filter((key) => key.startsWith('previewRender')).length)).toBe(1);
});

test('32.4em randomblocks render completely, selectors work and new topics retain the collection', async () => {
  await page.locator('#postSetupBannerUrl').fill(await page.evaluate(() => window.__ngaE2E.tallBannerUrl));
  await page.locator('#postSetupImageUrl').fill('');
  await page.locator('#postSetupSubmit').click();
  await expect(page.locator('#postSetupGate')).toBeHidden();
  await expect(page.locator('#preview')).not.toContainText('过高或过宽');
  await expect(page.locator('#preview .fixblk')).toHaveCount(1);
  await expect.poll(() => page.locator('#preview .fixblk').evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThan(300);
  const selectors = page.locator('#preview a.block_txt[name]');
  await expect(selectors).toHaveCount(2);
  await selectors.nth(1).click();
  await expect(page.locator('#preview')).toContainText('鸣潮备用随机块');
  await selectors.nth(0).click();
  await expect(page.locator('#preview')).toContainText('鸣潮3.6版本剧情评分');
  await page.locator('#reimportPost').click();
  await expect(page.locator('#preview .fixblk')).toHaveCount(1);
  await expect(page.locator('#preview')).not.toContainText('过高或过宽');
  expect(await page.evaluate(() => window.ubbcode.regexplock)).toBe(0);
  await page.locator('#savePost').click();
  await expect(page.locator('#publishBoard')).toHaveText('发布到 鸣潮 / [剧情]瑝览类书（fid=854，stid=44346835）');
});

test('semantic comments are hidden in TextSlot fields and survive editing, clearing and undo', async () => {
  await page.locator('#postSetupBannerUrl').fill('https://bbs.nga.cn/read.php?tid=47678931');
  await page.locator('#postSetupImageUrl').fill('');
  await page.locator('#postSetupSubmit').click();
  await expect(page.locator('#postSetupGate')).toBeHidden();
  await page.locator('#advancedModeTab').click();
  await page.locator('.resource-row').filter({ hasText: '标题' }).first().click();
  const field = page.locator('#resourceInspector textarea[data-edit-kind="range"]');
  await expect(field).toHaveValue('鸣潮3.6版本剧情评分');
  await field.fill('更新后的标题'); await field.press('Tab');
  await expect(field).toHaveValue('更新后的标题');
  await expect(page.locator('#preview')).toContainText('更新后的标题');
  await page.locator('#codeModeTab').click();
  const source = (await page.locator('.monaco-editor .view-lines').textContent()).replace(/\u00a0/g,' ');
  expect(source).toContain('[comment game_title_cn]更新后的标题[/comment game_title_cn][/b]');
  await page.locator('#advancedModeTab').click();
  await page.locator('#resourceInspector [data-resource-action="clear"]').click();
  await expect(field).toHaveValue('');
  await page.locator('#codeModeTab').click();
  const cleared = (await page.locator('.monaco-editor .view-lines').textContent()).replace(/\u00a0/g,' ');
  expect(cleared).toContain('[comment game_title_cn][/comment game_title_cn][/b]');
  await page.locator('.monaco-editor textarea').focus();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await page.locator('#advancedModeTab').click();
  await expect(field).toHaveValue('更新后的标题');
});

test('Monaco is loaded only when code mode is opened', async () => {
  await openFixtureWorkspace();
  await expect.poll(() => page.evaluate(() => Boolean(window.__NGA_EDITOR_ADAPTER__))).toBe(false);
  await expect(page.locator('script[src$="editor-adapter.js"]')).toHaveCount(0);
  await expect(page.locator('link[href$="editor-adapter.css"]')).toHaveCount(0);

  await page.locator('#codeModeTab').click();
  await expect(page.locator('#codeModePanel')).toBeVisible();
  await expect(page.locator('#source .monaco-editor')).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(window.__NGA_EDITOR_ADAPTER__))).toBe(true);
  await expect(page.locator('script[src$="editor-adapter.js"]')).toHaveCount(1);
  await expect(page.locator('link[href$="editor-adapter.css"]')).toHaveCount(1);
});
