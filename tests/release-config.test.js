'use strict';

const assert = require('assert');
const fs = require('fs');
const test = require('node:test');

const pkg = require('../package.json');
const main = fs.readFileSync('src/main.js', 'utf8');
const html = fs.readFileSync('src/index.html', 'utf8');
const icon = fs.readFileSync('assets/icon.svg', 'utf8');
const releaseClean = fs.readFileSync('scripts/release-clean.js', 'utf8');
const fixedPosts = require('../src/default-saved-posts.json');

test('release metadata uses the formal product name and version', () => {
  assert.equal(pkg.productName, 'NGA Banner Editor');
  assert.equal(pkg.version, '1.1.2');
  assert.equal(pkg.devDependencies.electron, '43.0.0');
  assert.match(main, /const APP_NAME = 'NGA Banner Editor'/);
  assert.match(main, /const APP_ID = 'com\.ngabannereditor\.app'/);
  assert.match(main, /app\.setName\(APP_NAME\)/);
  assert.match(main, /app\.setAboutPanelOptions\(/);
  assert.match(main, /applicationVersion: app\.getVersion\(\)/);
});

test('release icon follows the NGA preview palette and Lucide pencil geometry', () => {
  assert.match(icon, /fill="#f5e8cb"/);
  assert.match(icon, /stroke="#591804"/);
  assert.match(icon, /M21\.174 6\.812/);
  assert.doesNotMatch(icon, /gradient|filter|<text/i);
});

test('packaging includes only runtime sources and preview dependencies', () => {
  const files = pkg.build.files;
  assert.deepEqual(pkg.build.mac.target, ['dmg', 'zip']);
  assert.deepEqual(pkg.build.win.target, ['portable']);
  assert.equal(pkg.build.asar, true);
  assert.equal(pkg.build.mac.identity, null);
  assert.equal(pkg.build.mac.hardenedRuntime, false);
  for (const required of ['src/**/*', 'dist/**/*', 'img4.nga.178.com/common_res/js_bbscode_core.js']) {
    assert.ok(files.includes(required), `missing runtime path: ${required}`);
  }
  const manifest = JSON.stringify(pkg.build);
  for (const excluded of ['test_picture', 'tests/**/*', 'tmp/**/*', 'docs/**/*']) {
    assert.ok(!manifest.includes(excluded), `development path must not be packaged: ${excluded}`);
  }
  assert.doesNotMatch(manifest, /nsis/i);
  assert.match(pkg.scripts['release:mac'], /--mac --universal && npm run release:clean/);
  assert.match(pkg.scripts['release:mac-arm'], /--mac --arm64 && npm run release:clean/);
  assert.match(pkg.scripts['release:win'], /--win --x64 && npm run release:clean/);
  assert.match(pkg.scripts['release:all'], /--mac --universal && electron-builder --mac --arm64 && electron-builder --win --x64/);
  assert.match(pkg.scripts['release:all'], /release:clean && npm run release:checksums/);
  assert.match(releaseClean, /'builder-effective-config\.yaml'/);
  assert.match(releaseClean, /mac-arm64\.dmg/);
  const checksums = fs.readFileSync('scripts/release-checksums.js', 'utf8');
  assert.match(checksums, /mac-arm64\.dmg/);
  assert.match(checksums, /mac-arm64\.zip/);
});

test('packaging exposes a host-fast path and a reusable Electron runtime cache', () => {
  assert.match(pkg.scripts['package:quick'], /package-electron\.js quick/);
  assert.match(pkg.scripts['release:prepare-electron'], /prepare-electron-cache\.js/);
  assert.match(pkg.scripts['release:cached'], /package-electron\.js cached-release/);
  assert.ok(pkg.devDependencies['@electron/get']);
  const helper = fs.readFileSync('scripts/prepare-electron-cache.js', 'utf8');
  assert.match(helper, /electron-v\$\{version\}-\$\{target\.platform\}-\$\{target\.arch\}\.zip/);
  assert.match(helper, /darwin[\s\S]*arm64[\s\S]*darwin[\s\S]*x64[\s\S]*win32[\s\S]*x64/);
  const packager = fs.readFileSync('scripts/package-electron.js', 'utf8');
  assert.match(packager, /--mac', '--universal'[\s\S]*--mac', '--arm64'[\s\S]*--win', '--x64'/);
});

test('image manager setup uses the complete user-facing term', () => {
  assert.match(html, /id="imageManagerSetup"[^>]*>设置图片资源帖<\/button>/);
  assert.doesNotMatch(html, />设置图资源帖<\/button>/);
});

test('fixed saved posts match the maintained post list', () => {
  assert.deepEqual(fixedPosts.map((item) => item.title), ['鸣潮', '星塔旅人', '棕色尘埃2', '二重螺旋', '手综', '游综']);
  assert.deepEqual(fixedPosts.map((item) => item.imageUrl), [
    'https://bbs.nga.cn/read.php?tid=47492127',
    'https://bbs.nga.cn/read.php?tid=47493736',
    'https://bbs.nga.cn/read.php?tid=47533970',
    'https://bbs.nga.cn/read.php?tid=47534922',
    'https://bbs.nga.cn/read.php?tid=47494883',
    'https://bbs.nga.cn/read.php?tid=47495113'
  ]);
});
