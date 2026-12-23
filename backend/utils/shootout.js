function shootoutState(kicks) {
  const score = { A: 0, B: 0 };
  const remaining = { A: 5, B: 5 };
  for (const kick of kicks) {
    remaining[kick.team]--;
    if (kick.scored) score[kick.team]++;
  }
  // During sudden death the second side always gets its reply.
  const decided = kicks.length <= 10
    ? score.A > score.B + remaining.B || score.B > score.A + remaining.A
    : kicks.length % 2 === 0 && score.A !== score.B;
  const winner = decided ? (score.A > score.B ? "A" : "B") : null;
  const last = kicks.at(-1);
  const nextTeam = !last || winner ? null : (last.team === "A" ? "B" : "A");
  return { score, winner, nextTeam };
}

function serializeShootout(shootout, playerId) {
  if (!shootout) return undefined;
  return {
    ...shootoutState(shootout.kicks),
    kicks: shootout.kicks.map(({ player, team, scored }) => ({ playerId: playerId(player), team, scored })),
  };
}

module.exports = { shootoutState, serializeShootout };
