import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchRecap, matchClock } from '../src/utils/matchRecap.js';

const getPlayer = id => ({ a: { name: 'Asha', initials: 'A' }, b: { name: 'Bela', initials: 'B' } })[id];

test('recap uses recorded contributions and sorts timed goals and updates in match order', () => {
  const fixture = {
    status: 'completed',
    teams: { A: ['a', 'c'], B: ['b', 'a'] },
    stats: { a: { goals: 2, assists: 1 }, b: { goals: 1, assists: 2 }, bench: { goals: 5 } },
    events: [
      { id: 'later', type: 'goal', playerId: 'b', elapsedSeconds: 125 },
      { id: 'first', type: 'custom', elapsedSeconds: 30 },
      { id: 'equal', type: 'goal', playerId: 'a', elapsedSeconds: 125 },
    ],
  };
  const recap = matchRecap(fixture, getPlayer);
  assert.deepEqual(recap.awards.map(player => player.name), ['Asha', 'Bela']);
  assert.deepEqual(recap.performances.map(player => [player.id, player.team]), [['a', 'A'], ['b', 'B'], ['c', 'A']]);
  assert.deepEqual(recap.events.map(event => [event.id, event.team, event.scorer]),
    [['first', undefined, undefined], ['later', 'B', 'Bela'], ['equal', 'A', 'Asha']]);
  assert.equal(recap.performances.at(-1).name, 'Former player');
  assert.equal(fixture.events[0].id, 'later');
});

test('recap does not award a player before completion or when no contributions were recorded', () => {
  const fixture = { status: 'scheduled', teams: { A: ['a'], B: [] }, stats: { a: { goals: 1 } } };
  assert.deepEqual(matchRecap(fixture, getPlayer).awards, []);
  assert.deepEqual(matchRecap({ ...fixture, status: 'completed', stats: {} }, getPlayer).awards, []);
  assert.deepEqual(matchRecap(fixture, getPlayer).events, []);
  assert.equal(matchClock(65), '1:05');
  assert.equal(matchClock(4050), '67:30');
  assert.equal(matchClock(undefined), '—');
});
