'use strict';

const { decodeNgaEditText, formatNgaValue } = require('./nga-client');
const COLORS = ['', 'red', 'blue', 'green', 'orange', 'silver'];

function topicCategories(response) {
  if (response?.error) throw new Error(formatNgaValue(response.error));
  let rows = response?.data;
  if (!rows || typeof rows !== 'object') throw new Error('NGA 未返回主题分类列表');
  if (rows.__MESSAGE) throw new Error(formatNgaValue(rows.__MESSAGE));
  if (rows[0] && typeof rows[0][0] === 'object') rows = rows[0];
  const result = [], seen = new Set();
  for (const row of Object.values(rows)) {
    if (!row || typeof row[0] !== 'string') continue;
    const label = decodeNgaEditText(row[0]).trim();
    if (!label || seen.has(label)) continue;
    seen.add(label);
    result.push({ label, official: Boolean(row[1]) });
  }
  return result;
}

function topicColorResult(response) {
  const success = (text) => /^(?:0\s*:\s*)?(?:(?:操作|设置|修改)成功|成功)[。！!]?$/.test(text.trim());
  const error = response?.error == null ? '' : formatNgaValue(response.error);
  const message = response?.data?.__MESSAGE || response?.__MESSAGE;
  if (error) return { ok: success(error), confirmed: success(error), message: error };
  if (message && typeof message === 'object' && (Object.hasOwn(message, '0') || Object.hasOwn(message, '1'))) {
    const code = message[0], notice = String(message[1] || '');
    const zero = Object.hasOwn(message, '0') && code != null && (code === '' || code === false || Number(code) === 0);
    const ok = zero || success(String(code)) || (code == null && success(notice));
    if (ok) return { ok: true, confirmed: true, message: notice || String(code || '') };
    if ((code != null && code !== '' && code !== false) || /权限|失败|错误|请等待|未登录|没有登录|不能|禁止/.test(notice)) {
      return { ok: false, confirmed: false, message: notice || String(code) };
    }
  }
  const notice = response?.data?.[0];
  if (typeof notice === 'string' && success(notice)) return { ok: true, confirmed: true, message: notice };
  // The transport has completed with a parsed 2xx response. No explicit rejection is
  // not a verified style update: report submission only, rather than inventing a failure.
  return { ok: true, confirmed: false, message: '已提交标题样式修改' };
}

function topicColorParams(settings) {
  if (!settings || !COLORS.includes(settings.color) ||
      ['bold', 'italic', 'strike'].some((key) => typeof settings[key] !== 'boolean')) {
    throw new Error('标题颜色或字体设置无效');
  }
  const tokens = [settings.bold && 'B', settings.italic && 'I', settings.strike && 'U', settings.color].filter(Boolean);
  const featured = { keep: 16, add: 1, remove: 2 };
  const recommended = { keep: 32, add: 4, remove: 8 };
  if (!Object.hasOwn(featured, settings.featured) || !Object.hasOwn(recommended, settings.recommended)) throw new Error('请选择精华设置和推荐值设置');
  return { font: tokens.length ? ',' + tokens.join(',') : '', opt: featured[settings.featured] | recommended[settings.recommended] };
}

function topicColorSettings(topic = {}) {
  const misc = String(topic.topic_misc || '');
  let bits = 0;
  if (/~1?$/.test(misc)) {
    const [color, bold, italic] = misc.split('~');
    return { color: COLORS.includes(color) ? color : '', bold: Boolean(bold), italic: Boolean(italic), strike: false };
  }
  if (misc) {
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(misc)) throw new Error('无法读取现有标题字体设置');
    const bytes = Buffer.from(misc, 'base64');
    for (let offset = 0; offset < bytes.length && bytes[offset]; offset += 5) {
      if (offset + 5 > bytes.length) throw new Error('标题字体设置数据不完整');
      if (bytes[offset] === 1) bits = bytes.readUInt32BE(offset + 1);
    }
  }
  return { color: COLORS.slice(1).find((_color, index) => bits & (1 << index)) || '', bold: Boolean(bits & 32), italic: Boolean(bits & 64), strike: Boolean(bits & 128) };
}

module.exports = { topicCategories, topicColorParams, topicColorSettings, topicColorResult };
