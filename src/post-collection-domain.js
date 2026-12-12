'use strict';

function collectionFromData(data = {}, fallback = {}) {
  let value = data.__T?.stid ?? data.__ST?.tid ?? data.stid;
  // NGA topic_misc: one-byte record kind, four-byte big-endian value. Kind 2 = STID.
  const misc = data.__T?.topic_misc;
  if (value == null && typeof misc === 'string' && misc && !/~1?$/.test(misc)) {
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(misc)) throw new Error('无法解析帖子的集合信息');
    const bytes = Buffer.from(misc, 'base64');
    for (let offset = 0; offset < bytes.length && bytes[offset]; offset += 5) {
      if (offset + 5 > bytes.length) throw new Error('帖子的集合信息不完整');
      if (bytes[offset] === 2) { value = bytes.readUInt32BE(offset + 1); break; }
    }
    if (value == null) value = 0;
  }
  if (value == null && fallback.raw) return collectionFromData(fallback.raw, { stid: fallback.stid, collectionSubject: fallback.collectionSubject });
  const stid = Number(value ?? fallback.stid ?? 0);
  if (!Number.isSafeInteger(stid) || stid < 0) throw new Error('帖子所属集合 ID 无效');
  return { stid, subject: stid ? String(data.__ST?.subject || (stid === Number(fallback.stid) ? fallback.collectionSubject : '') || '') : '' };
}

module.exports = { collectionFromData };
