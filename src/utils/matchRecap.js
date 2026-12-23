export function matchResult({ shootout }, score) {
  if (shootout?.winner) {
    const { winner, score: pens } = shootout;
    return `Team ${winner} wins on penalties · ${pens.A}–${pens.B}`;
  }
  return score.a === score.b ? 'Draw' : `Team ${score.a > score.b ? 'A' : 'B'} wins`;
}

export const cardLabels = {
  'yellow-card': 'Yellow card',
  'second-yellow': 'Second yellow · Red card',
  'red-card': 'Red card',
};
export const refereeLabels = {
  'goal-disallowed': 'Disallowed goal',
  'card-revoked': 'Card revoked',
};

export function activePlayerCards(events = []) {
  const players = new Map();
  for (const { id, type, playerId, overturned } of events) {
    if (overturned || !Object.hasOwn(cardLabels, type)) continue;
    const cards = players.get(playerId) ?? { yellows: 0, red: false };
    if (type === 'red-card') cards.red = true;
    else cards.yellows += 1;
    cards.lastId = id;
    players.set(playerId, cards);
  }
  return new Map([...players].map(([id, cards]) => {
    const type = cards.red ? cards.yellows ? 'yellow-and-red' : 'red-card' : cards.yellows >= 2 ? 'second-yellow' : 'yellow-card';
    return [id, { type, lastId: cards.lastId }];
  }));
}

export function playerCards(events) {
  return new Map([...activePlayerCards(events)].map(([id, card]) => [id, card.type]));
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
    .map(event => ({ ...event, team: event.team || players.get(event.playerId)?.team, scorer: getPlayer(event.playerId)?.name }));
  return { performances, awards, events };
}

export function matchClock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const elapsed = Math.floor(seconds);
  return `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
}
