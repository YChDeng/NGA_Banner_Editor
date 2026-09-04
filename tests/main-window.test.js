'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMainApplicationWindow } = require('../src/main-window');

function fixture(overrides = {}) {
  const listeners = {};
  const contentsListeners = {};
  const opened = [];
  class BrowserWindow {
    constructor(config) {
      this.config = config;
      this.webContents = {
        on: (name, listener) => { contentsListeners[name] = listener; },
        setWindowOpenHandler: (handler) => { this.openHandler = handler; }
      };
    }
    loadFile(file) { this.file = file; }
    on(name, listener) { listeners[name] = listener; }
  }
  const window = createMainApplicationWindow({
    BrowserWindow,
    backgroundColor: '#fff',
    documentPath: '/app/index.html',
    documentUrl: 'file:///app/index.html',
    preloadPath: '/app/preload.js',
    session: {},
    isE2E: () => false,
    canClose: () => false,
    onCloseRequested: () => opened.push('close'),
    onOpenExternal: (url) => opened.push(url),
    ...overrides
  });
  return { contentsListeners, listeners, opened, window };
}

test('main window preserves dimensions, session isolation and external navigation', () => {
  const { contentsListeners, opened, window } = fixture();
  assert.equal(window.config.width, 1400);
  assert.equal(window.config.minWidth, 960);
  assert.equal(window.config.webPreferences.contextIsolation, true);
  assert.equal(window.file, '/app/index.html');
  assert.deepEqual(window.openHandler({ url: 'https://example.com' }), { action: 'deny' });
  assert.equal(opened.pop(), 'https://example.com');
  const event = { prevented: false, preventDefault() { this.prevented = true; } };
  contentsListeners['will-navigate'](event, 'https://example.com/path');
  assert.equal(event.prevented, true);
  assert.equal(opened.pop(), 'https://example.com/path');
});

test('main window close gate delegates unsaved shutdown once permitted', async () => {
  const { listeners, opened } = fixture();
  const event = { prevented: false, preventDefault() { this.prevented = true; } };
  listeners.close(event);
  await Promise.resolve();
  assert.equal(event.prevented, true);
  assert.deepEqual(opened, ['close']);
});
