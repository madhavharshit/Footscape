// Probe only the read-only health endpoint. Never replay a submitted form.
export async function waitForServer(url, signal, attempts = 7) {
  for (let i = 0; i < attempts; i++) {
    signal.throwIfAborted();
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal.addEventListener('abort', cancel);
    const timeout = setTimeout(cancel, 9000);
    try {
      const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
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
        const timer = setTimeout(finish, Math.min(16000, 2000 * 2 ** i));
        signal.addEventListener('abort', finish);
      });
    }
  }
  throw new Error('Footscape is still unavailable. Check your connection and try again.');
}
