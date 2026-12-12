'use strict';

const { formatNgaValue } = require('./nga-client');

function postPublicationResult(response) {
  const message = response?.data?.__MESSAGE || response?.__MESSAGE;
  const error = response?.error;
  const errorText = error == null ? '' : formatNgaValue(error).trim();
  // NGA's PHP arrays can arrive as numeric-keyed objects, especially when indexes are sparse.
  const indexedMessage = message && typeof message === 'object' &&
    Object.prototype.hasOwnProperty.call(message, '1');
  const status = indexedMessage ? message[0] : undefined;
  const hasFailureCode = status != null && status !== '' && status !== false && Number(status) !== 0;
  // NGA also places completion notices in `error`. Accept only a whole completion notice,
  // never a substring inside a permission error or a rate-limit response.
  const completed = (value) => typeof value === 'string' &&
    /^\s*(?:(?:0\s*)?:\s*)?(?:发[帖贴](?:完毕|成功)|修改成功|保存成功)\s*(?:\.{3}|…|[。！!])?\s*$/.test(value);
  const explicitSuccess = completed(errorText) || (indexedMessage && completed(message[1]));
  const zeroCode = indexedMessage &&
    (status == null || status === '' || status === false || Number(status) === 0);
  const hasError = Boolean(errorText) && !completed(errorText);
  const ok = Boolean(!hasError && !hasFailureCode && (zeroCode || explicitSuccess));
  const failure = hasError ? errorText : hasFailureCode ? String(status) + ':' + String(message[1] || '发布失败') : 'NGA 未确认是否发布成功，请核实后再操作';
  return {
    ok,
    message: ok ? String(indexedMessage && message[1] || '发布成功') : failure,
    code: ok ? 0 : Number(failure.match(/^\s*(\d+)\s*:/)?.[1] || 0),
    redirectUrl: indexedMessage && message[6] ? String(message[6]) : undefined,
    diagnostic: {
      errorType: Array.isArray(error) ? 'array' : typeof error,
      errorText: errorText.slice(0, 240),
      messageType: Array.isArray(message) ? 'array' : typeof message,
      status: status == null ? null : String(status).slice(0, 80),
      notice: indexedMessage ? String(message[1] ?? '').slice(0, 240) : ''
    }
  };
}

module.exports = { postPublicationResult };
