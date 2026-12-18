import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForServer } from '../src/services/wake.js';

test('retries network failures and 503s using only health reads', async t => {
  const replies = [new TypeError('offline'), new Response(null, { status: 503 }), Response.json({ status: 'ok' })];
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    return reply;
  });
  await waitForServer('/health', new AbortController().signal);
  assert.deepEqual(fetch.mock.calls.map(({ arguments: [url, options] }) => [url, options.method]), Array(3).fill(['/health', undefined]));
});

test('stops after the retry budget and respects cancellation', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  const controller = new AbortController();
  await assert.rejects(waitForServer('/health', controller.signal, 1), /unavailable/);
  controller.abort();
  await assert.rejects(waitForServer('/health', controller.signal), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 1);
});
