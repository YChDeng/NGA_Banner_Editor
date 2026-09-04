'use strict';

const fs = require('node:fs');
const zlib = require('node:zlib');

for (const file of ['dist/renderer.js', 'dist/editor-adapter.js', 'dist/editor-adapter.css']) {
  const content = fs.readFileSync(file);
  console.log(`${file.padEnd(25)} ${(content.length / 1024).toFixed(1)} KiB gzip=${(zlib.gzipSync(content).length / 1024).toFixed(1)} KiB`);
}
