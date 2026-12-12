'use strict';

const vm = require('node:vm');
const { formBody } = require('./post-form-domain');

function toNumber(value) {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeUrl(input, origin) {
  const trimmed = String(input || '').trim();
  if (!trimmed) throw new Error('请输入帖子地址');
  if (/^https?:\/\//i.test(trimmed)) return new URL(trimmed);
  if (trimmed.startsWith('//')) return new URL('https:' + trimmed);
  if (trimmed.startsWith('/')) return new URL(trimmed, origin);
  return new URL(origin + '/' + trimmed);
}

function parsePostUrl(input, origin = 'https://bbs.nga.cn') {
  const url = normalizeUrl(input, origin);
  const pathname = url.pathname.toLowerCase();
  const tid = toNumber(url.searchParams.get('tid'));
  const pid = toNumber(url.searchParams.get('pid')) || 0;
  const fid = toNumber(url.searchParams.get('fid'));
  const stid = toNumber(url.searchParams.get('stid'));
  const actionParam = url.searchParams.get('action');
  if (pathname.endsWith('/thread.php') && fid && !tid && !pid) {
    if (url.hostname.toLowerCase() !== new URL(origin).hostname) throw new Error('版面地址必须来自 bbs.nga.cn');
    return { originalUrl: url.toString(), kind: 'board-banner', fid };
  }
  let action = 'modify';
  if (['modify', 'reply', 'new', 'quote'].includes(actionParam)) action = actionParam;
  else if (pathname.endsWith('thread.php')) action = 'new';
  else if (pathname.endsWith('read.php')) action = 'modify';
  if (action !== 'modify') throw new Error('当前只支持修改已有帖子链接');
  if (!tid && !pid) throw new Error('目标帖子地址需要包含 tid 或 pid');
  return { originalUrl: url.toString(), requestedUrl: url.toString(), kind: 'post', action, fid, tid, pid, stid };
}

function formatNgaValue(value) {
  if (value === undefined || value === null) return '未知错误';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(formatNgaValue).filter(Boolean).join(' ');
  if (typeof value === 'object') {
    const preferred = value.message ?? value.msg ?? value.error ?? value[0] ?? value[1];
    if (preferred !== undefined) return formatNgaValue(preferred);
    try { return JSON.stringify(value); } catch { return Object.prototype.toString.call(value); }
  }
  return String(value);
}

function isAuthenticationRejection(payload) {
  const reported = payload && (payload.error ?? (payload.data && payload.data.__MESSAGE));
  return Boolean(reported && /没有登录|未登录|请先登录|请登录/.test(formatNgaValue(reported)));
}

function extractBalancedObject(text, marker) {
  const markerIndex = text.indexOf(marker);
  if (markerIndex < 0) return null;
  const start = text.indexOf('{', markerIndex + marker.length);
  if (start < 0) return null;
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === '{') depth += 1;
    else if (char === '}' && --depth === 0) return text.slice(start, index + 1);
  }
  return null;
}

function extractAssignmentStatement(text, variableName) {
  const marker = 'var ' + variableName + '=';
  const altMarker = variableName + '=';
  const markerIndex = text.indexOf(marker);
  const startMarker = markerIndex >= 0 ? marker : altMarker;
  const startIndex = markerIndex >= 0 ? markerIndex : text.indexOf(altMarker);
  if (startIndex < 0) return null;
  const objectExpression = extractBalancedObject(text, startMarker);
  return objectExpression ? 'var ' + variableName + '=' + objectExpression + ';' : null;
}

function evaluateScriptAssignment(script, variableName) {
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox, { timeout: 1000 });
  return sandbox[variableName];
}

function escapeControlCharsInJsonStrings(text) {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (!inString) {
      if (char === '"') inString = true;
      out += char;
      continue;
    }
    if (escaped) { out += char; escaped = false; continue; }
    if (char === '\\') { out += char; escaped = true; continue; }
    if (char === '"') { out += char; inString = false; continue; }
    const code = text.charCodeAt(index);
    out += code < 0x20 ? '\\u' + code.toString(16).padStart(4, '0') : char;
  }
  return out;
}

function parseNgaPayload(text, logger = console) {
  const trimmed = String(text || '').trim().replace(/^﻿/, '');
  if (!trimmed) throw new Error('NGA 返回空响应');
  try { return JSON.parse(trimmed); } catch {}
  try { return JSON.parse(escapeControlCharsInJsonStrings(trimmed)); } catch {}
  const storeStatement = extractAssignmentStatement(trimmed, 'script_muti_get_var_store');
  if (storeStatement) return evaluateScriptAssignment(storeStatement, 'script_muti_get_var_store');
  const pageStatement = extractAssignmentStatement(trimmed, '__U');
  if (pageStatement) return { data: evaluateScriptAssignment(pageStatement, '__U') };
  logger.error('[nga-response-parse]', JSON.stringify({ responsePreview: trimmed.slice(0, 180) }));
  if (/^</.test(trimmed)) throw new Error('NGA 返回了无法识别的页面，请稍后重试');
  throw new Error('NGA 返回了无法识别的数据，请稍后重试');
}

function responseCharset(response) {
  const contentType = response.headers.get('content-type') || '';
  const match = contentType.match(/charset=([^;]+)/i);
  return match && match[1] ? match[1].trim().replace(/^['"]|['"]$/g, '') : 'utf-8';
}

function decodeResponse(buffer, charset) {
  try { return new TextDecoder(charset).decode(buffer); } catch { return new TextDecoder('utf-8').decode(buffer); }
}

function decodeNgaEditText(value) {
  return String(value == null ? '' : value)
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#92;/g, '\\')
    .replace(/&#36;/g, '$').replace(/&amp;/g, '&');
}

function createNgaClient({ origin = 'https://bbs.nga.cn', onPayload = () => {}, logger = console } = {}) {
  async function requestText(ngaSession, url, init = {}) {
    const response = await ngaSession.fetch(url, { method: init.method || 'GET', body: init.body, headers: init.headers, signal: init.signal });
    const text = decodeResponse(await response.arrayBuffer(), responseCharset(response));
    if (!response.ok && !init.allowHttpError) {
      logger.error('[nga-http]', JSON.stringify({ url, status: response.status, responsePreview: text.slice(0, 160) }));
      throw new Error('NGA 请求失败，请稍后重试（HTTP ' + response.status + '）');
    }
    return text;
  }

  async function requestJson(ngaSession, url, form, signal, formOptions) {
    const requestForm = url.includes('/post.php') ? { __inchst: 'UTF-8', ...form } : form;
    const text = await requestText(ngaSession, url, {
      method: 'POST', body: formBody(requestForm, formOptions), signal, allowHttpError: formOptions?.allowHttpError !== false,
      headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', origin, referer: origin + '/' }
    });
    const payload = parseNgaPayload(text, logger);
    onPayload(payload);
    return payload;
  }

  return { requestText, requestJson };
}

module.exports = { createNgaClient, decodeNgaEditText, escapeControlCharsInJsonStrings, formatNgaValue, isAuthenticationRejection, parseNgaPayload, parsePostUrl };
