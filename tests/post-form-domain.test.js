const assert = require('node:assert/strict');
const test = require('node:test');

const { formBody } = require('../src/post-form-domain');

test('form encoding preserves an explicitly allowed empty reply subject', () => {
  const encoded = formBody({
    action: 'modify',
    tid: 88,
    pid: 101,
    post_subject: '',
    post_content: '正文',
  }, { keepEmptyKeys: ['post_subject'] });
  const params = new URLSearchParams(encoded);
  assert.equal(params.get('post_subject'), '');
  assert.ok(encoded.includes('post_subject='));
  assert.equal(params.get('post_content'), '正文');
});

test('form encoding still omits ordinary empty, null, undefined and zero values', () => {
  const encoded = formBody({
    keep: 'value',
    empty: '',
    nil: null,
    missing: undefined,
    zero: 0,
  });
  assert.equal(encoded, 'keep=value');
});

