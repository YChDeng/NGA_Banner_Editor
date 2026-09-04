'use strict';

const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const builder = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'electron-builder.cmd' : 'electron-builder');

function run(args) {
  const result = spawnSync(builder, args, { cwd: root, stdio: 'inherit', env: process.env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status == null ? 1 : result.status);
}

const mode = process.argv[2];
if (mode === 'quick') {
  const platformFlag = process.platform === 'darwin' ? '--mac' : process.platform === 'win32' ? '--win' : '--linux';
  run(['--dir', platformFlag, `--${process.arch}`, '--config.electronDist=node_modules/electron/dist']);
} else if (mode === 'cached-release') {
  const version = require(path.join(root, 'node_modules', 'electron', 'package.json')).version;
  const electronDist = `.cache/electron-dist/${version}`;
  run(['--mac', '--universal', `--config.electronDist=${electronDist}`]);
  run(['--mac', '--arm64', `--config.electronDist=${electronDist}`]);
  run(['--win', '--x64', `--config.electronDist=${electronDist}`]);
} else {
  throw new Error('未知打包模式：' + mode);
}
