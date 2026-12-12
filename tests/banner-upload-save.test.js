'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('banner slot upload saves the published baseline with attachments, not the local editor draft', async () => {
  const source = fs.readFileSync('src/main.js', 'utf8');
  const code = source.slice(source.indexOf('async function uploadAttachments('), source.indexOf('async function deleteAttachment('));
  const calls = [];
  const scope = {
    mainPostContext: { tid: 123, pid: 0, content: '已发布正文', subject: '已发布标题', attachments: [] },
    imagePostContext: null, saveTraceSequence: 0,
    broadcastImageOperation: () => {}, saveLog: () => {},
    uploadAttachmentFile: async (_file, context, options) => {
      calls.push({ kind: 'upload', options });
      return { identity: 'image', url: './uploaded.webp', context: { ...context, attachmentsValue: 'new-token', attachments: ['image'] } };
    },
    saveContext: async (context, content) => {
      calls.push({ kind: 'save', context, content });
      return { context, result: { ok: true } };
    },
    confirmUploadedAttachments: async () => ['image'],
    syncMainIfSamePost: () => { throw new Error('Banner uploads must not replace renderer drafts'); }
  };
  vm.createContext(scope);
  vm.runInContext(code, scope);
  const result = await scope.uploadAttachments([{ name: 'image.webp' }], { contextKey: 'main', appendToBody: false });
  assert.equal(calls[0].options.appendToBody, false);
  assert.equal(calls[1].kind, 'save');
  assert.equal(calls[1].content, '已发布正文');
  assert.equal(calls[1].context.subject, '已发布标题');
  assert.equal(calls[1].context.attachmentsValue, 'new-token');
  assert.equal(scope.mainPostContext.content, '已发布正文');
  assert.equal(result.uploaded[0].url, './uploaded.webp');
});
