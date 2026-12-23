// Keep each side's rotation independent, including across the sudden-death boundary.
export function availableTakers(players, previousTakers) {
  const counts = new Map(players.map(id => [id, 0]));
  for (const id of previousTakers) {
    if (counts.has(id)) counts.set(id, counts.get(id) + 1);
  }
  const fewest = Math.min(...counts.values());
  return players.filter(id => counts.get(id) === fewest);
}
