'use strict';

function createMainApplicationWindow(options) {
  const {
    BrowserWindow,
    backgroundColor,
    documentPath,
    documentUrl,
    isE2E,
    onCloseRequested,
    onOpenExternal,
    preloadPath,
    session
  } = options;
  const window = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      session
    }
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    void onOpenExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (url === documentUrl) return;
    event.preventDefault();
    void onOpenExternal(url);
  });
  window.loadFile(documentPath);
  window.on('close', (event) => {
    if (isE2E() || options.canClose()) return;
    event.preventDefault();
    void onCloseRequested();
  });
  return window;
}

module.exports = { createMainApplicationWindow };
