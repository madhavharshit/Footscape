import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rankPlayers, seasonYear, summarizeSeason } from '../src/utils/communitySeason.js';

test('season totals count assigned players once and share ranks for ties', () => {
  const fixtures = [
    { dateTime: '2026-12-31T18:29:59Z', teams: { A: ['a', 'b'], B: ['c'] }, stats: { a: { goals: 1 }, b: { goals: 1 }, c: { assists: 1 }, bench: { goals: 5 } }, score: { a: 2, b: 1 } },
    { dateTime: '2026-12-31T18:30:00Z', teams: { A: ['a', 'a'], B: ['c'] }, stats: {}, score: { a: 0, b: 0 } },
  ];
  const people = [{ id: 'a', name: 'Asha' }, { id: 'b', name: 'Bela' }, { id: 'c', name: 'Charu' }];
  assert.deepEqual(fixtures.map(fixture => seasonYear(fixture.dateTime)), [2026, 2027]);
  const season = summarizeSeason(fixtures, people, fixture => fixture.score);
  assert.equal(season.goals, 3);
  assert.equal(season.draws, 1);
  assert.deepEqual(rankPlayers(season.players, 'goals').map(({ id, rank, appearances }) => [id, rank, appearances]),
    [['a', 1, 2], ['b', 1, 1], ['c', 3, 2]]);
  assert.equal(rankPlayers(season.players, 'assists')[0].id, 'c');
});
