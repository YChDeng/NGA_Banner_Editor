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
