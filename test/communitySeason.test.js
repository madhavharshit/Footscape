import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seasonFixtures, potmWinners, seasonAwards, rankPlayers, seasonYear, summarizeSeason } from '../src/utils/communitySeason.js';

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
    [['a', 1, 2], ['b', 1, 1]]);
  assert.deepEqual(rankPlayers(season.players, 'assists').map(p => p.id), ['c']);
  assert.equal(rankPlayers(season.players, 'appearances').length, 3);
  assert.deepEqual(rankPlayers([{ goals: 0 }, { goals: 0 }], 'goals'), []);
});

test('only completed season matches count, with legacy defaults and India kickoff boundaries', () => {
  const match = { status: 'completed', dateTime: '2026-12-31T18:29:59Z' };
  const next = { ...match, category: 'season', dateTime: '2026-12-31T18:30:00Z' };
  const all = [match, next, { ...match, category: 'friendly' }, { ...match, status: 'abandoned' },
    { ...match, status: 'cancelled' }, { ...match, status: 'scheduled' }];
  assert.deepEqual(seasonFixtures(all, '2026'), [match]);
  assert.deepEqual(seasonFixtures(all, 2027), [next]);
  assert.deepEqual(seasonFixtures(all, 'all'), [match, next]);
});

test('awards respect ties, roster, voting deadline and zero totals', () => {
  const closesAt = '2026-10-12T12:00:00Z';
  const now = Date.parse(closesAt);
  const game = { status: 'completed', teams: { A: ['a'], B: ['b'] }, stats: { b: { goals: 1 } },
    potm: { closesAt, counts: { a: 1, b: 1, outsider: 9 } } };
  assert.deepEqual(potmWinners(game, now - 1), []);
  assert.deepEqual(potmWinners(game, now), ['a', 'b']);
  assert.deepEqual(potmWinners({ ...game, potm: { closesAt, counts: {} } }, now), []);
  assert.deepEqual(potmWinners({ ...game, potm: undefined }, now), []);
  const { players } = summarizeSeason([game], [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], () => ({ a: 0, b: 1 }));
  const leaders = at => seasonAwards([game], players, at).map(item => item.leaders.map(p => p.id));
  assert.deepEqual(leaders(now), [['b'], [], ['a', 'b'], ['a', 'b']]);
  assert.deepEqual(leaders(now - 1)[3], []);
});

test('the official player of the match wins immediately, regardless of vote counts', () => {
  const game = { status: 'completed', teams: { A: ['a'], B: ['b'] }, stats: {},
    potm: { decidedAt: '2026-10-12T12:00:00Z', winnerId: 'b', closesAt: null, counts: { a: 4 } } };
  const now = Date.parse(game.potm.decidedAt);
  assert.deepEqual(potmWinners(game, now), ['b']);
  const players = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  assert.deepEqual(seasonAwards([game], players, now).at(-1).leaders.map(p => p.id), ['b']);
  game.potm.winnerId = null;
  assert.deepEqual(potmWinners(game, now), []);
});
