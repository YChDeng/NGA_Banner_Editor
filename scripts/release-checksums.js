'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const pkg = require('../package.json');

const releaseDir = path.resolve(__dirname, '..', 'release');
const files = [
  `NGA-Banner-Editor-${pkg.version}-mac-universal.dmg`,
  `NGA-Banner-Editor-${pkg.version}-mac-universal.zip`,
  `NGA-Banner-Editor-${pkg.version}-mac-arm64.dmg`,
  `NGA-Banner-Editor-${pkg.version}-mac-arm64.zip`,
  `NGA-Banner-Editor-${pkg.version}-windows-x64-portable.exe`
];

const rows = files.map((file) => {
  const target = path.join(releaseDir, file);
  if (!fs.statSync(target).isFile()) throw new Error(`缺少发布文件：${file}`);
  const digest = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
  return `${digest}  ${file}`;
});

fs.writeFileSync(path.join(releaseDir, 'SHA256SUMS.txt'), rows.join('\n') + '\n');
console.log(rows.join('\n'));
