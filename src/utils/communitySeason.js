const yearFormat = new Intl.DateTimeFormat('en-IN', { year: 'numeric', timeZone: 'Asia/Kolkata' });
export const seasonYear = date => Number(yearFormat.format(new Date(date)));

export function summarizeSeason(fixtures, players, getScore) {
  const names = new Map(players.map(player => [player.id, player]));
  const totals = new Map();
  let goals = 0;
  let draws = 0;

  for (const fixture of fixtures) {
    const score = getScore(fixture);
    goals += score.a + score.b;
    if (score.a === score.b) draws += 1;

    for (const id of new Set([...fixture.teams.A, ...fixture.teams.B])) {
      if (!totals.has(id)) totals.set(id, { id, name: names.get(id)?.name || 'Former player', initials: names.get(id)?.initials || '?', ...(names.get(id)?.nickname && { nickname: names.get(id).nickname }), appearances: 0, goals: 0, assists: 0 });
      const player = totals.get(id);
      player.appearances += 1;
      player.goals += fixture.stats[id]?.goals ?? 0;
      player.assists += fixture.stats[id]?.assists ?? 0;
    }
  }
  return { goals, draws, players: [...totals.values()] };
}

export function rankPlayers(players, metric) {
  const sorted = players.filter(player => player[metric] > 0).sort((a, b) => b[metric] - a[metric] || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  let rank = 0;
  return sorted.map((player, index) => {
    if (index === 0 || player[metric] !== sorted[index - 1][metric]) rank = index + 1;
    return { ...player, rank };
  });
}

export function seasonFixtures(fixtures, year) {
  return fixtures.filter(match => match.status === 'completed' && match.category !== 'friendly'
    && (year === 'all' || seasonYear(match.dateTime) === Number(year)));
}

export function potmWinners(match, now) {
  if (match.status !== 'completed' || !match.potm) return [];
  const ids = [...new Set([...match.teams.A, ...match.teams.B])];
  if (match.potm.winnerId) return ids.includes(match.potm.winnerId) ? [match.potm.winnerId] : [];
  if (match.potm.decidedAt || !(Date.parse(match.potm.closesAt) <= now)) return [];
  const counts = match.potm.counts;
  const high = Math.max(0, ...ids.map(id => counts[id] || 0));
  return high ? ids.filter(id => counts[id] === high) : [];
}

export function seasonAwards(results, players, now) {
  const wins = new Map();
  for (const match of results) {
    for (const id of potmWinners(match, now)) wins.set(id, (wins.get(id) || 0) + 1);
  }
  const totals = players.map(player => ({ ...player, wins: wins.get(player.id) || 0 }));
  return [
    ['Golden Boot', 'goals', 'goal'],
    ['Playmaker', 'assists', 'assist'],
    ['Ever-present', 'appearances', 'appearance'],
    ['Players’ choice', 'wins', 'POTM win'],
  ].map(([title, metric, unit]) => {
    const best = Math.max(0, ...totals.map(player => player[metric]));
    const leaders = best ? totals.filter(player => player[metric] === best).sort((a,b) => a.name.localeCompare(b.name)) : [];
    return { title, metric, leaders, value: best + ' ' + unit + (best === 1 ? '' : 's') };
  });
}
