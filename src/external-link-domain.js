const DEFAULT_EXTERNAL_BASE = 'https://bbs.nga.cn/';

function normalizeExternalUrl(input, base = DEFAULT_EXTERNAL_BASE) {
  const raw = String(input == null ? '' : input).trim();
  if (!raw) return '';
  let parsed;
  try {
    parsed = raw.startsWith('//') ? new URL('https:' + raw) : new URL(raw, base);
  } catch (_error) {
    return '';
  }
  return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
}

module.exports = { DEFAULT_EXTERNAL_BASE, normalizeExternalUrl };
