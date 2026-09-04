'use strict';

const fs = require('node:fs');

const limits = new Map([
  ['dist/renderer.js', 300 * 1024],
  ['dist/editor-adapter.js', 5.8 * 1024 * 1024],
  ['dist/editor-adapter.css', 500 * 1024]
]);

for (const [file, limit] of limits) {
  const size = fs.statSync(file).size;
  if (size > limit) throw new Error(`${file} exceeds bundle budget: ${size} > ${Math.round(limit)}`);
}
