export const cardLabels = {
  'yellow-card': 'Yellow card',
  'second-yellow': 'Second yellow · Red card',
  'red-card': 'Red card',
};

export function playerCards(events = []) {
  const players = new Map();
  for (const { type, playerId } of events) {
    if (!Object.hasOwn(cardLabels, type)) continue;
    players.set(playerId, type === 'red-card' && players.get(playerId) === 'yellow-card' ? 'yellow-and-red' : type);
  }
  return players;
}

export function matchRecap(fixture, getPlayer) {
  const players = new Map();
  for (const team of ['A', 'B']) {
    for (const id of fixture.teams[team]) {
      if (players.has(id)) continue;
      const player = getPlayer(id);
      const { goals = 0, assists = 0 } = fixture.stats[id] || {};
      players.set(id, { id, team, name: player?.name || 'Former player', initials: player?.initials || '?', goals, assists });
    }
  }
  const contributions = player => player.goals + player.assists;
  const performances = [...players.values()].sort((a, b) =>
    contributions(b) - contributions(a) || b.goals - a.goals || a.name.localeCompare(b.name));
  const best = performances.length ? contributions(performances[0]) : 0;
  const awards = fixture.status === 'completed' && best
    ? performances.filter(player => contributions(player) === best)
    : [];

  const events = [...(fixture.events || [])]
    .sort((a, b) => a.elapsedSeconds - b.elapsedSeconds)
    .map(event => ({ ...event, team: players.get(event.playerId)?.team, scorer: getPlayer(event.playerId)?.name }));
  return { performances, awards, events };
}

export function matchClock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const elapsed = Math.floor(seconds);
  return `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
}
