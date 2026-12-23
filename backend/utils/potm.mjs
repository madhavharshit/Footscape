export function potmWinners(match, now) {
  if (match.status !== 'completed' || !match.potm) return [];
  const ids = [...new Set([...match.teams.A, ...match.teams.B])];
  if (match.potm.winnerId) return ids.includes(match.potm.winnerId) ? [match.potm.winnerId] : [];
  if (match.potm.decidedAt || !(new Date(match.potm.closesAt ?? NaN).getTime() <= now)) return [];
  const counts = match.potm.counts;
  const high = Math.max(0, ...ids.map(id => counts[id] || 0));
  return high ? ids.filter(id => counts[id] === high) : [];
}

// Preserve shared POTM results. If both teams win, a final pick is needed.
export function mvpSide(match, now) {
  const winners = potmWinners(match, now);
  if (!winners.length) return null;
  return ['A','B'].find(side => !winners.some(id => match.teams[side].includes(id))) ?? null;
}

export function teamMvp(match, now) {
  const side = mvpSide(match, now);
  const poll = match.mvp;
  if (!side || !poll) return null;
  const ids = match.teams[side];
  if (poll.winnerId && ids.includes(poll.winnerId)) return poll.winnerId;
  if (!(Date.parse(poll.closesAt) <= now)) return null;
  const high = Math.max(0, ...ids.map(id => poll.counts[id] || 0));
  const leaders = ids.filter(id => poll.counts[id] === high);
  return high && leaders.length === 1 ? leaders[0] : null;
}
