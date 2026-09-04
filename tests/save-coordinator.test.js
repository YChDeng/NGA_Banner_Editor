'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSaveCoordinator, retryDelay } = require('../src/save-coordinator');

test('one coordinator extends and waits for the shared cooldown', async () => {
  let now = 1000;
  const states = [];
  const waits = [];
  const coordinator = createSaveCoordinator({
    now: () => now,
    sleep: async (ms) => { waits.push(ms); now += ms; },
    onState: (state) => states.push(state.reason)
  });
  coordinator.start(2000, 'save');
  now += 500;
  coordinator.start(3000, 'upload');
  await coordinator.wait(7);
  assert.deepEqual(waits, [3000]);
  assert.deepEqual(states, ['save', 'upload', 'waiting', 'ready']);
  assert.equal(coordinator.isActive(), false);
});

test('NGA rate-limit delay includes a one-second safety margin', () => {
  assert.equal(retryDelay('39:你在2秒后方可发言'), 3000);
  assert.equal(retryDelay('56:版面错误'), 0);
});
