const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { normalizeExternalUrl } = require('../src/external-link-domain');

test('external links resolve NGA-relative addresses', () => {
  assert.equal(normalizeExternalUrl('/read.php?tid=123'), 'https://bbs.nga.cn/read.php?tid=123');
  assert.equal(normalizeExternalUrl('read.php?pid=456'), 'https://bbs.nga.cn/read.php?pid=456');
  assert.equal(normalizeExternalUrl('//example.com/path'), 'https://example.com/path');
  assert.equal(normalizeExternalUrl('https://example.com/path'), 'https://example.com/path');
});

test('external links reject empty and privileged schemes', () => {
  for (const value of ['', 'javascript:void(0)', 'file:///tmp/test', 'data:text/plain,test', 'about:blank']) {
    assert.equal(normalizeExternalUrl(value), '');
  }
});

test('preview delegates nested anchors while preserving javascript controls', () => {
  const shim = fs.readFileSync('src/nga-shim.js', 'utf8');
  const preload = fs.readFileSync('src/preload.js', 'utf8');
  const mainWindow = fs.readFileSync('src/main-window.js', 'utf8');
  assert.match(shim, /event\.target instanceof Element \? event\.target\.closest\('a'\)/);
  assert.match(shim, /target\.closest\('#preview'\)/);
  assert.match(shim, /\^javascript:\/i/);
  assert.match(shim, /bbcodePreview\.openExternal\(href\)/);
  assert.match(preload, /openExternal: \(href\) => ipcRenderer\.invoke\('app:open-external', href\)/);
  assert.match(mainWindow, /setWindowOpenHandler/);
  assert.match(mainWindow, /will-navigate/);
});
