import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localPlayerHistory, recentForm } from '../src/utils/playerHistory.js';

const getScore = fixture => fixture.score;
function game(id, a, b, side = 'A') {
  return {
    id, title: 'Game ' + id, dateTime: '2026-11-0' + id, status: 'completed',
    teams: { A: [], B: [], [side]: ['p'] }, score: { a, b }, stats: {},
  };
}

test('profile history counts completed appearances, including friendlies, from the player’s side', () => {
  const fixtures = [
    { ...game(1, 3, 1), stats: { p: { goals: 2, assists: 1 } } },
    { ...game(2, 0, 1, 'B'), category: 'friendly' },
    game(4, 1, 1), game(3, 2, 0, 'B'),
    { ...game(5, 4, 0), status: 'scheduled', startedAt: '2026-11-05', stats: { p: { goals: 4 } } },
    { ...game(6, 1, 0), teams: { A: ['other'], B: [] } },
  ];
  const history = localPlayerHistory(fixtures, 'p', getScore);
  assert.deepEqual(history.stats, { appearances: 4, wins: 2, draws: 1, losses: 1, goals: 2,
    assists: 1, goalContributions: 3, goalsPerMatch: 0.5, winRate: 50 });
  assert.deepEqual(recentForm(history.fixtures, 'p', getScore).map(r => r.result), ['Win', 'Win', 'Loss', 'Draw']);
  assert.equal(localPlayerHistory(fixtures, 'new', getScore).stats.winRate, 0);
});

test('form shows the last five matches in time order without reordering the profile', () => {
  const fixtures = [6, 5, 4, 3, 2, 1].map(n => game(n, 0, 1, 'B'));
  const form = recentForm(fixtures, 'p', getScore);
  assert.deepEqual(form.map(r => r.id), [2, 3, 4, 5, 6]);
  assert.equal(fixtures[0].id, 6);
  assert.match(form[4].label, /Game 6 · Win/);
});
