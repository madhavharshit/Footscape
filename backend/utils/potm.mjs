export function potmWinners(match, now) {
  if (match.status !== 'completed' || !match.potm) return [];
  const ids = [...new Set([...match.teams.A, ...match.teams.B])];
  if (match.potm.winnerId) return ids.includes(match.potm.winnerId) ? [match.potm.winnerId] : [];
  if (match.potm.decidedAt || !(new Date(match.potm.closesAt ?? NaN).getTime() <= now)) return [];
  const counts = match.potm.counts;
  const high = Math.max(0, ...ids.map(id => counts[id] || 0));
  return high ? ids.filter(id => counts[id] === high) : [];
}
