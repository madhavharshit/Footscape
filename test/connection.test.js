import test from 'node:test';
import assert from 'node:assert/strict';
import { apiRequest, connection } from '../src/services/api.js';
import { createConnection } from '../src/services/wake.js';

test('parallel callers share one readiness check, including after idle', async t => {
  const server = createConnection('/health');
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ status: 'ok' }));
  await Promise.all([server.check(), server.check()]);
  await server.check();
  assert.equal(fetch.mock.callCount(), 1);
  const later = Date.now() + 16 * 60000;
  t.mock.method(Date, 'now', () => later);
  await Promise.all([server.check(), server.check()]);
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(server.snapshot(), 'ready');
});

test('temporary outage retries a read but never duplicates a write', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(options.method || 'GET');
    if (url.endsWith('/health')) return Response.json({ status: 'ok' });
    if (options.method === 'POST') throw new TypeError('connection lost');
    if (calls.length === 2) return new Response(null, { status: 503 });
    return Response.json({ score: 2 });
  });
  assert.deepEqual(await apiRequest('/match', { anonymous: true }), { score: 2 });
  assert.equal(calls.length, 4);
  await assert.rejects(apiRequest('/match', { anonymous: true, method: 'POST' }), /interrupted/);
  await connection.check();
  assert.deepEqual(calls.slice(4), ['POST', 'GET']);
});

test('an unavailable service can recover on the next attempt', async t => {
  const server = createConnection('/health');
  const probe = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  await assert.rejects(server.check(), /unavailable/);
  assert.equal(server.snapshot(), 'failed');
  probe.mock.mockImplementation(async () => Response.json({ status: 'ok' }));
  await server.check();
  assert.equal(server.snapshot(), 'ready');
});
