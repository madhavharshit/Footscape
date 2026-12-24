// Read both stored fixtures and the serialized fixtures used by the client.
export function penaltyGoals(fixture, playerId) {
  let goals = 0;
  for (const kick of fixture.shootout?.kicks ?? []) {
    if (!kick.scored) continue;
    const id = kick.playerId ?? String(kick.player?._id ?? kick.player);
    if (id === playerId) goals++;
  }
  return goals;
}
