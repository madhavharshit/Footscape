import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correctionQueue, fixtureChanges } from '../src/utils/fixtureEdits.js';

const initial = { title: 'Morning', date: '2026-03-11', time: '09:30', venue: 'Park', duration: '60',
  liveTracking: false, category: 'season', playersPerSide: '7', revision: 9 };
const end = '2026-03-12T00:00:00Z';

test('corrections save minimal edits and serialize rapid changes with the acknowledged revision', async () => {
  const requests = [];
  const messages = [];
  let resolve;
  const queue = correctionQueue(initial, end, data => {
    requests.push(data);
    if (requests.length === 1) return new Promise(done => { resolve = done; });
    return { revision: 14 };
  }, status => messages.push(status));
  const updated = { ...initial, category: 'friendly' };
  queue.update(updated, 0);
  queue.update({ ...updated, title: 'Mon' }, 450);
  queue.update({ ...updated, title: 'Monday', duration: '90' }, 0);
  assert.deepEqual(requests, [{ category: 'friendly', correctionRevision: 9 }]);
  resolve({ revision: 13 });
  assert.equal(await queue.flush(), true);
  assert.deepEqual(requests[1], { title: 'Monday', duration: 90, correctionRevision: 13 });
  assert.equal(messages.at(-1), 'Saved');
  await queue.flush();
  assert.equal(requests.length, 2);
});

test('invalid edits and failed saves never advance the revision or report success', async () => {
  const requests = [];
  const messages = [];
  const queue = correctionQueue(initial, end, data => {
    requests.push(data);
    if (requests.length === 1) throw new Error('Conflict');
    return { revision: 10 };
  }, (...message) => messages.push(message));
  for (const patch of [{ title: '' }, { date: '2026-04-01' }, { playersPerSide: '0' }]) {
    queue.update({ ...initial, ...patch }, 450);
    assert.equal(await queue.flush(), false);
    assert.equal(messages.at(-1)[0], 'Unsaved');
  }
  assert.deepEqual(requests, []);
  queue.update({ ...initial, venue: 'Stadium' }, 450);
  assert.equal(await queue.flush(), false);
  assert.deepEqual(messages.at(-1), ['Unsaved', 'Conflict']);
  assert.equal(await queue.flush(), true);
  assert.deepEqual(requests, Array(2).fill({ venue: 'Stadium', correctionRevision: 9 }));
  queue.update({ ...initial, title: 'Ignore' }, 450);
  queue.discard();
  await queue.flush();
  assert.equal(requests.length, 2);
});

test('new fixtures use numeric sizes and durations, never the retired description field', () => {
  const data = fixtureChanges({ ...initial, date: '2099-01-01', description: 'private' }, null);
  assert.equal(data.playersPerSide, 7);
  assert.equal(data.duration, 60);
  assert.equal(data.liveTracking, false);
  assert.ok(!Object.hasOwn(data, 'description'));
  assert.deepEqual(fixtureChanges(initial, initial, end), {});
});
