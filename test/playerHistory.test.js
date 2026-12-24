import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localPlayerHistory, recentForm } from '../src/utils/playerHistory.js';
import { summarizeSeason } from '../src/utils/communitySeason.js';
import { matchResult } from '../src/utils/matchRecap.js';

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
    penaltyGoals: 0, assists: 1, goalContributions: 3, goalsPerMatch: 0.5, winRate: 50 });
  assert.deepEqual(recentForm(history.fixtures, 'p', getScore).map(r => r.result), ['Win', 'Win', 'Loss', 'Draw']);
  assert.equal(localPlayerHistory(fixtures, 'new', getScore).stats.winRate, 0);
});

test('shootout hits count for players but leave the match score and season match goals intact', () => {
  const match = {
    ...game(1, 1, 1), teams: { A: ['a'], B: ['b'] }, stats: { a: { goals: 1 }, b: { goals: 1 } },
    shootout: { winner: 'B', score: { A: 4, B: 5 }, kicks: Array.from({ length: 10 }, (_, i) =>
      ({ playerId: i % 2 ? 'b' : 'a', scored: i !== 8 })) },
  };
  const history = localPlayerHistory([match], 'b', getScore);
  assert.equal(history.stats.wins, 1);
  assert.equal(history.stats.goals, 6);
  assert.equal(history.stats.penaltyGoals, 5);
  assert.equal(history.stats.goalContributions, 6);
  assert.equal(history.stats.goalsPerMatch, 6);
  assert.equal(localPlayerHistory([match], 'a', getScore).stats.losses, 1);
  assert.match(recentForm([match], 'b', getScore)[0].label, /Win .*Pens 4–5/);
  assert.equal(matchResult(match, match.score), 'Team B wins on penalties · 4–5');
  const season = summarizeSeason([match, game(2, 0, 0)], [], getScore);
  assert.equal(season.draws, 1);
  assert.equal(season.players.find(player => player.id === 'a').goals, 5);
  assert.equal(season.goals, 2);
});

test('form shows the last five matches in time order without reordering the profile', () => {
  const fixtures = [6, 5, 4, 3, 2, 1].map(n => game(n, 0, 1, 'B'));
  const form = recentForm(fixtures, 'p', getScore);
  assert.deepEqual(form.map(r => r.id), [2, 3, 4, 5, 6]);
  assert.equal(fixtures[0].id, 6);
  assert.match(form[4].label, /Game 6 · Win/);
});
