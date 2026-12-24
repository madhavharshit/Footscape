import { penaltyGoals } from '../../backend/utils/penaltyGoals.mjs';

function resultForPlayer(fixture, playerId, score) {
  if (fixture.shootout?.winner) return fixture.teams[fixture.shootout.winner].includes(playerId) ? 'Win' : 'Loss';
  const margin = fixture.teams.A.includes(playerId) ? score.a - score.b : score.b - score.a;
  return margin > 0 ? 'Win' : margin < 0 ? 'Loss' : 'Draw';
}

export function localPlayerHistory(fixtures, playerId, getScore) {
  const matches = fixtures.filter(f => f.status === 'completed' &&
    (f.teams.A.includes(playerId) || f.teams.B.includes(playerId)))
    .sort((a, b) => Date.parse(b.dateTime) - Date.parse(a.dateTime));
  const appearances = matches.length;
  const stats = { appearances, wins: 0, draws: 0, losses: 0, goals: 0, penaltyGoals: 0, assists: 0 };
  for (const match of matches) {
    const player = match.stats[playerId];
    stats.goals += player?.goals ?? 0;
    stats.penaltyGoals += penaltyGoals(match, playerId);
    stats.assists += player?.assists ?? 0;
    const result = resultForPlayer(match, playerId, getScore(match));
    if (result === 'Win') stats.wins += 1;
    else if (result === 'Draw') stats.draws += 1;
    else stats.losses += 1;
  }
  stats.goals += stats.penaltyGoals;
  stats.goalContributions = stats.goals + stats.assists;
  stats.goalsPerMatch = appearances ? Math.round(stats.goals / appearances * 100) / 100 : 0;
  stats.winRate = appearances ? Math.round(stats.wins / appearances * 1000) / 10 : 0;
  return { fixtures: matches, stats };
}

// Both profile sources return the newest fixture first. Form reads left to right.
export function recentForm(fixtures, playerId, getScore) {
  return fixtures.slice(0, 5).reverse().map(match => {
    const score = getScore(match);
    const result = resultForPlayer(match, playerId, score);
    const label = match.title + ' · ' + result + ' · Team A ' + score.a + '–' + score.b + ' Team B'
      + (match.shootout ? ' · Pens ' + match.shootout.score.A + '–' + match.shootout.score.B : '');
    return { id: match.id, label, result };
  });
}
