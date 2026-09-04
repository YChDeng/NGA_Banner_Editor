'use strict';

function decodeHref(value) {
  return String(value || '').replace(/&amp;/gi, '&');
}

function extractBoardBannerHref(html) {
  const source = String(html || '');
  const start = source.search(/\bid\s*=\s*['"]toptopics['"]/i);
  if (start < 0) return '';
  const boundary = source.slice(start + 1).search(/\bid\s*=\s*['"](?:toppedtopic|topicrows|topicrows_forum)['"]/i);
  const section = source.slice(start, boundary < 0 ? start + 120000 : start + 1 + boundary);
  const heading = section.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i);
  if (!heading) return '';
  const link = heading[1].match(/href\s*=\s*(['"])([^'"]*\/?read\.php\?[^'"]*\btid=\d+[^'"]*)\1/i);
  return link ? decodeHref(link[2]) : '';
}

module.exports = { extractBoardBannerHref };
