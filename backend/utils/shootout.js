// The first taker sets the order. Even a decisive lead waits for five full pairs.
function shootoutState(kicks) {
  const score = { A: 0, B: 0 };
  for (const kick of kicks) {
    if (kick.scored) score[kick.team]++;
  }
  const completePair = kicks.length % 2 === 0;
  const decided = completePair && kicks.length >= 10 && score.A !== score.B;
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
