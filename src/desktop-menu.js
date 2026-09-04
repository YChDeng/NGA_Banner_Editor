'use strict';

function createDesktopMenu(options) {
  const { Menu, dialog, appName, platform, getMainWindow } = options;

  function sendAction(action) {
    const window = getMainWindow();
    if (!window || window.isDestroyed()) return;
    window.webContents.send('app:menu-action', action);
  }

  function runNativeEditCommand(command) {
    const window = getMainWindow();
    if (!window || window.isDestroyed()) return;
    const contents = window.webContents;
    if (contents.isDestroyed() || typeof contents[command] !== 'function') return;
    contents.focus();
    contents[command]();
  }

  function showContextMenu(event, payload = {}) {
    const window = getMainWindow();
    if (!window || window.isDestroyed() || event.sender !== window.webContents) return;
    const kind = payload.kind === 'editor' ? 'editor' : payload.kind === 'native' ? 'native' : '';
    if (!kind) return;
    const flags = payload.flags && typeof payload.flags === 'object' ? payload.flags : {};
    const editorAction = (action) => () => sendAction('editor-' + action);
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
    const popup = { window };
    if (Number.isFinite(payload.x)) popup.x = Math.max(0, Math.trunc(payload.x));
    if (Number.isFinite(payload.y)) popup.y = Math.max(0, Math.trunc(payload.y));
    Menu.buildFromTemplate(template).popup(popup);
  }

  function topLevelLabel(label) {
    return platform === 'win32' ? '\u2002' + label + '\u2002' : label;
  }

  function buildApplicationTemplate() {
    const isMac = platform === 'darwin';
    return [
      ...(isMac ? [{
        label: appName,
        submenu: [
          { role: 'about', label: '关于 ' + appName },
          { type: 'separator' },
          { role: 'services', label: '服务' },
          { type: 'separator' },
          { role: 'hide', label: '隐藏 ' + appName },
          { role: 'hideOthers', label: '隐藏其他' },
          { role: 'unhide', label: '全部显示' },
          { type: 'separator' },
          { role: 'quit', label: '退出 ' + appName }
        ]
      }] : []),
      {
        label: topLevelLabel('文件'),
        submenu: [
          { label: '打开帖子…', accelerator: 'CmdOrCtrl+,', click: () => sendAction('setup-posts') },
          { label: '版头帖', submenu: [
            { label: '导出帖子代码…', click: () => sendAction('export-post') },
            { label: '重新读取', accelerator: 'CmdOrCtrl+Shift+R', click: () => sendAction('reimport') },
            { label: '发布修改', accelerator: 'CmdOrCtrl+S', click: () => sendAction('publish') },
            { label: '设置置顶…', click: () => sendAction('set-topic-pin') }
          ] },
          { label: '图片资源帖', submenu: [
            { label: '重新读取', click: () => sendAction('reload-media') },
            { label: '添加回复楼层', accelerator: 'CmdOrCtrl+Shift+N', click: () => sendAction('create-media-floor') }
          ] },
          { type: 'separator' },
          isMac ? { role: 'close', label: '关闭窗口' } : { role: 'quit', label: '退出' }
        ]
      },
      {
        label: topLevelLabel('编辑'),
        submenu: [
          { label: '撤销', accelerator: 'CmdOrCtrl+Z', click: () => sendAction('editor-undo') },
          { label: '重做', accelerator: isMac ? 'CmdOrCtrl+Shift+Z' : 'Ctrl+Y', click: () => sendAction('editor-redo') },
          { type: 'separator' },
          { role: 'cut', label: '剪切' }, { role: 'copy', label: '复制' }, { role: 'paste', label: '粘贴' },
          ...(isMac ? [{ role: 'pasteAndMatchStyle', label: '粘贴并匹配样式' }] : []),
          { role: 'delete', label: '删除' }, { role: 'selectAll', label: '全选' }
        ]
      },
      {
        label: topLevelLabel('视图'),
        submenu: [
          { label: '快速模式', accelerator: 'CmdOrCtrl+1', click: () => sendAction('mode-simple') },
          { label: '高级模式', accelerator: 'CmdOrCtrl+2', click: () => sendAction('mode-advanced') },
          { label: '代码模式', accelerator: 'CmdOrCtrl+3', click: () => sendAction('mode-code') },
          { type: 'separator' },
          { role: 'resetZoom', label: '实际大小' }, { role: 'zoomIn', label: '放大' }, { role: 'zoomOut', label: '缩小' },
          { type: 'separator' }, { role: 'togglefullscreen', label: '切换全屏' }
        ]
      },
      {
        label: topLevelLabel('窗口'),
        submenu: [
          { role: 'minimize', label: '最小化' },
          ...(isMac ? [{ role: 'zoom', label: '缩放' }, { type: 'separator' }, { role: 'front', label: '前置全部窗口' }] : [{ role: 'close', label: '关闭' }])
        ]
      },
      {
        label: topLevelLabel('帮助'),
        submenu: [{
          label: '快捷键',
          click: () => dialog.showMessageBox(getMainWindow(), {
            type: 'info',
            title: '快捷键',
            message: appName + ' 快捷键',
            detail: '发布修改  Cmd/Ctrl+S\n打开帖子  Cmd/Ctrl+,\n重新读取  Cmd/Ctrl+Shift+R\n快速/高级/代码模式  Cmd/Ctrl+1 / 2 / 3'
          })
        }]
      }
    ];
  }

  function install() {
    Menu.setApplicationMenu(Menu.buildFromTemplate(buildApplicationTemplate()));
  }

  return { buildApplicationTemplate, install, sendAction, showContextMenu };
}

module.exports = { createDesktopMenu };
