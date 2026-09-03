'use strict';

const fs = require('fs');
const path = require('path');
const pkg = require('../package.json');

const releaseDir = path.resolve(__dirname, '..', 'release');
const generatedEntries = [
  'builder-effective-config.yaml',
  '.icon-icns',
  '.icon-ico',
  'mac-universal',
  'mac-universal-arm64-temp',
  'mac-universal-x64-temp',
  'win-unpacked',
  'latest-mac.yml',
  `NGA-Banner-Editor-${pkg.version}-mac-universal.dmg.blockmap`,
  `NGA-Banner-Editor-${pkg.version}-mac-universal.zip.blockmap`
];

for (const entry of generatedEntries) {
  const target = path.join(releaseDir, entry);
  if (!target.startsWith(releaseDir + path.sep)) throw new Error(`拒绝清理发布目录外的路径：${target}`);
  fs.rmSync(target, { recursive: true, force: true });
}
