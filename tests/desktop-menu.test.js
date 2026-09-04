'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createDesktopMenu } = require('../src/desktop-menu');

function fixture(platform = 'darwin') {
  const sent = [];
  const built = [];
  const popups = [];
  const contents = {
    send: (...args) => sent.push(args),
    isDestroyed: () => false,
    focus() {},
    paste() { sent.push(['native-paste']); }
  };
  const window = { isDestroyed: () => false, webContents: contents };
  const Menu = {
    buildFromTemplate(template) {
      built.push(template);
      return { popup: (options) => popups.push(options) };
    },
    setApplicationMenu() {}
  };
  const menu = createDesktopMenu({ Menu, dialog: { showMessageBox() {} }, appName: 'NGA Banner Editor', platform, getMainWindow: () => window });
  return { built, contents, menu, popups, sent, window };
}

test('application menu preserves grouped post actions and Windows spacing', () => {
  const { menu } = fixture('win32');
  const template = menu.buildApplicationTemplate();
  assert.equal(template[0].label, '\u2002文件\u2002');
  const file = template[0].submenu;
  assert.equal(file[0].label, '打开帖子…');
  assert.deepEqual(file.slice(1, 3).map((item) => item.label), ['版头帖', '图片资源帖']);
  file[1].submenu.find((item) => item.label === '发布修改').click();
  assert.deepEqual(fixture('darwin').menu.buildApplicationTemplate()[0].label, 'NGA Banner Editor');
});

test('context menu routes editor and native actions without DOM inspection', () => {
  const { built, contents, menu, popups, sent, window } = fixture();
  menu.showContextMenu({ sender: contents }, { kind: 'editor', x: 12.8, y: 24.2, flags: { canPaste: true } });
  assert.equal(popups[0].window, window);
  assert.equal(popups[0].x, 12);
  built[0].find((item) => item.label === '粘贴').click();
  assert.deepEqual(sent.pop(), ['app:menu-action', 'editor-paste']);

  menu.showContextMenu({ sender: contents }, { kind: 'native' });
  built[1].find((item) => item.label === '粘贴').click();
  assert.deepEqual(sent.pop(), ['native-paste']);
});
