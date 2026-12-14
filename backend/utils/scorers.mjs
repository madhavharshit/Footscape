export function lineupName(name) {
  return name?.trim().split(/\s+/, 1)[0].toUpperCase() || 'PLAYER';
}

export function matchLabels(match, people) {
  const ids = new Set(match.bookings?.map(b => b.userId) ??
    [...match.teams.A, ...match.teams.B, ...(match.waitlistIds || [])]);
  const names = new Map(people.map(p => [p.id, p.name]));
  match.bookings?.forEach(b => names.set(b.userId, b.name));
  const labels = new Map();
  const used = new Set();
  // Keep the same label across position and team changes. Single names get priority.
  const surname = id => names.get(id)?.trim().split(/\s+/).slice(1).at(-1);
  for (const id of [...ids].sort((a,b) => Number(!!surname(a)) - Number(!!surname(b)) || a.localeCompare(b))) {
    const first = lineupName(names.get(id) || 'Former player');
    const initial = surname(id)?.[0]?.toUpperCase();
    let label = first;
    if (used.has(first)) {
      const base = initial ? first + '.' + initial : first;
      label = base;
      for (let n = 2; used.has(label); n++) label = base + '.' + n;
    }
    labels.set(id, label);
    used.add(label);
  }
  return labels;
}

// Stats give the current goal total. Events preserve the side at the time of a
// goal, including for a player who later changed teams. Older results have no events.
export function posterScorers(match, players = []) {
  const labels = matchLabels(match, players);
  const goals = { A: new Map(), B: new Map() };
  const remaining = new Map(Object.entries(match.stats || {}).map(([id, stats]) => [id, stats.goals]));
  function credit(side, id, count) {
    const team = goals[side];
    team.set(id, (team.get(id) || 0) + count);
    remaining.set(id, remaining.get(id) - count);
  }
  for (const { type, overturned, team, playerId } of match.events || []) {
    if (type === 'goal' && !overturned && (team === 'A' || team === 'B') && remaining.get(playerId) > 0) {
      credit(team, playerId, 1);
    }
  }
  return ['A', 'B'].map(side => {
    for (const id of match.teams[side]) {
      if (remaining.get(id) > 0) credit(side, id, remaining.get(id));
    }
    return Array.from(goals[side], ([id, count]) => ({ name: labels.get(id) || 'Former player', count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  });
}
