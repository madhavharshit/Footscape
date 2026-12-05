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
  const sorted = [...players].sort((a, b) => b[metric] - a[metric] || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  let rank = 0;
  return sorted.map((player, index) => {
    if (index === 0 || player[metric] !== sorted[index - 1][metric]) rank = index + 1;
    return { ...player, rank };
  });
}
