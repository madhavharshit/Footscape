import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchRecap, matchClock, playerCards, activePlayerCards } from '../src/utils/matchRecap.js';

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

test('the highest combined goals and assists wins even when another player scores more goals', () => {
  const fixture = {
    status: 'completed', teams: { A: ['a'], B: ['b'] },
    stats: { a: { goals: 3, assists: 0 }, b: { goals: 1, assists: 3 } },
  };
  assert.deepEqual(matchRecap(fixture, getPlayer).awards.map(player => player.id), ['b']);
  fixture.stats.b.assists -= 1;
  assert.deepEqual(matchRecap(fixture, getPlayer).awards.map(player => player.id), ['a', 'b']);
});

test('a revoked booking or red card changes the current discipline without removing its timeline event', () => {
  const booking = { type: 'yellow-card', playerId: 'a', id: 'first' };
  const second = { type: 'second-yellow', playerId: 'a', id: 'second' };
  assert.equal(playerCards([booking, second]).get('a'), 'second-yellow');
  assert.equal(playerCards([{ ...booking, overturned: true }, second, { type: 'card-revoked', playerId: 'a' }]).get('a'), 'yellow-card');
  assert.equal(playerCards([booking, { ...second, overturned: true }]).get('a'), 'yellow-card');
  const straightRed = { type: 'red-card', playerId: 'a' };
  assert.equal(playerCards([booking, straightRed]).get('a'), 'yellow-and-red');
  assert.equal(playerCards([booking, { ...straightRed, overturned: true }]).get('a'), 'yellow-card');
  assert.equal(playerCards([{ ...straightRed, overturned: true }]).has('a'), false);
});

test('the scoring button undoes only the latest active card for its player, including in untimed games', () => {
  const events = [
    { id: 'first', type: 'yellow-card', playerId: 'a' },
    { id: 'second', type: 'second-yellow', playerId: 'a' },
    { id: 'goal', type: 'goal', playerId: 'a' },
    { id: 'other', type: 'red-card', playerId: 'b' },
  ];
  const card = id => activePlayerCards(events).get(id);
  assert.deepEqual(card('a'), { type: 'second-yellow', lastId: 'second' });
  events[1].overturned = true;
  events.push({ type: 'card-revoked', playerId: 'a', id: 'decision' });
  assert.deepEqual(card('a'), { type: 'yellow-card', lastId: 'first' });
  events[0].overturned = true;
  assert.equal(card('a'), undefined);
  assert.deepEqual(card('b'), { type: 'red-card', lastId: 'other' });
});
