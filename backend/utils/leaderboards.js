function countPlayerTotals(results) {
  const totals = new Map();
  for (const result of results) {
    const stats = new Map((result.stats ?? []).map(stat => [String(stat.player), stat]));
    const playerIds = new Set([...(result.teams?.A ?? []), ...(result.teams?.B ?? [])].map(String));
    for (const id of playerIds) {
      const player = totals.get(id) ?? { id, appearances: 0, goals: 0, assists: 0 };
      player.appearances += 1;
      player.goals += stats.get(id)?.goals ?? 0;
      player.assists += stats.get(id)?.assists ?? 0;
      totals.set(id, player);
    }
  }
  return [...totals.values()];
}

module.exports = { countPlayerTotals };
