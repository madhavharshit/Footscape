// Probe only the read-only health endpoint. Never replay a submitted form.
export async function waitForServer(url, signal, attempts = 7) {
  for (let i = 0; i < attempts; i++) {
    signal.throwIfAborted();
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal.addEventListener('abort', cancel);
    const timeout = setTimeout(cancel, 9000);
    try {
      const response = await fetch(url, { signal: controller.signal, cache: 'no-store', referrerPolicy: 'no-referrer' });
      if (response.ok && (await response.json()).status === 'ok') return;
      if ([400, 401, 403, 404].includes(response.status)) break;
    } catch {
      signal.throwIfAborted();
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
    }
    if (i + 1 < attempts) {
      await new Promise(resolve => {
        const finish = () => {
          clearTimeout(timer);
          signal.removeEventListener('abort', finish);
          resolve();
        };
        const timer = setTimeout(finish, Math.min(10000, 2000 * 2 ** i));
        signal.addEventListener('abort', finish);
      });
    }
  }
  throw new Error('Footscape is still unavailable. Check your connection and try again.');
}

// A page load, tab resume and concurrent API calls share one recovery attempt.
export function createConnection(url) {
  let pending;
  let lastReady = 0;
  let state = 'checking';
  const listeners = new Set();
  function publish(next) {
    state = next;
    listeners.forEach(listener => listener());
  }
  function ready() {
    lastReady = Date.now();
    publish('ready');
  }
  function check() {
    if (pending) return pending;
    if (state === 'ready' && Date.now() - lastReady < 10 * 60000) return Promise.resolve();
    pending = waitForServer(url, new AbortController().signal)
      .then(ready, error => {
        publish('failed');
        throw error;
      })
      .finally(() => { pending = null; });
    publish('checking');
    return pending;
  }
  return {
    check,
    ready,
    invalidate() { lastReady = 0; },
    snapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
