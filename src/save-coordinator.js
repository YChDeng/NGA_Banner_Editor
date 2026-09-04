'use strict';

function retryDelay(errorText) {
  if (!/^39:/.test(String(errorText))) return 0;
  const match = String(errorText).match(/(\d+)\s*秒/);
  const seconds = match ? Number.parseInt(match[1], 10) : 1;
  return (Number.isFinite(seconds) && seconds >= 0 ? seconds + 1 : 2) * 1000;
}

function createSaveCoordinator({ defaultDurationMs = 3000, now = Date.now, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), onState = () => {}, onWait = () => {} } = {}) {
  let cooldownUntil = 0;

  function state(reason = '') {
    return { until: cooldownUntil, remainingMs: Math.max(0, cooldownUntil - now()), reason };
  }

  function start(durationMs, reason = '') {
    const duration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : defaultDurationMs;
    cooldownUntil = Math.max(cooldownUntil, now() + duration);
    const next = state(reason);
    onState(next);
    return next;
  }

  async function wait(trace) {
    const remainingMs = state().remainingMs;
    if (!remainingMs) return;
    onWait({ trace, remainingMs });
    onState(state('waiting'));
    await sleep(remainingMs);
    onState(state('ready'));
  }

  return { state, start, wait, isActive: () => state().remainingMs > 0 };
}

module.exports = { createSaveCoordinator, retryDelay };
