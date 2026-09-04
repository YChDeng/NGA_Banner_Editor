'use strict';

async function resolveEditablePostTarget(parsed, options) {
  const { readBoard, parsePostUrl, extractBoardBannerHref, origin = 'https://bbs.nga.cn' } = options;
  if (!parsed || parsed.kind !== 'board-banner') return parsed;
  const html = await readBoard(parsed.originalUrl);
  const href = extractBoardBannerHref(html);
  if (!href) throw new Error('该版面当前没有可编辑的版头帖');
  const resolved = parsePostUrl(new URL(href, origin + '/').toString());
  if (resolved.kind !== 'post') throw new Error('该版面当前没有可编辑的版头帖');
  return { ...resolved, requestedUrl: parsed.originalUrl, boardFid: parsed.fid };
}

module.exports = { resolveEditablePostTarget };
