'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

test('renderer event bus returns an explicit disposer', async () => {
  const { appEvents } = await import('../src/app-events.js');
  const seen = [];
  const dispose = appEvents.on('test-message', (detail) => seen.push(detail));
  appEvents.emit('test-message', { value: 1 });
  dispose();
  appEvents.emit('test-message', { value: 2 });
  assert.deepEqual(seen, [{ value: 1 }]);
});
