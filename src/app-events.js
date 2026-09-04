const listeners = new Map();

export const appEvents = Object.freeze({
  on(type, listener) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(listener);
    return () => listeners.get(type)?.delete(listener);
  },
  emit(type, detail) {
    for (const listener of listeners.get(type) || []) {
      try { listener(detail); }
      catch (error) { queueMicrotask(() => { throw error; }); }
    }
  }
});
