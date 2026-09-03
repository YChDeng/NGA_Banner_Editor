'use strict';

function formBody(values, options = {}) {
  const keepEmptyKeys = new Set(Array.isArray(options.keepEmptyKeys) ? options.keepEmptyKeys : []);
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(values || {})) {
    if (value === undefined || value === null || value === 0) continue;
    if (value === '' && !keepEmptyKeys.has(key)) continue;
    body.set(key, String(value));
  }
  return body.toString();
}

module.exports = { formBody };
