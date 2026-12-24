const assert = require("node:assert/strict");
const { test } = require("node:test");
const User = require("../models/User");
const Fixture = require("../models/Fixture");
const { calculatePlayerStatistics, scoreForFixture } = require("../utils/playerStatistics");

test("counts completed fixtures with populated players and raw player IDs", () => {
  const player = new User({ name: "Player" });
  const teammate = new User({ name: "Teammate" });
  const opponent = new User({ name: "Opponent" });

  const populated = new Fixture({
    status: "completed",
    teams: { A: [player, teammate], B: [opponent] },
    stats: [
      { player, goals: 2, assists: 1 },
      { player: teammate, goals: 1 },
      { player: opponent, goals: 1 },
    ],
  });
  const raw = new Fixture({
    status: "completed",
    teams: { A: [opponent._id], B: [player._id] },
    stats: [{ player: player._id, goals: 1 }],
    result: { scoreA: 1, scoreB: 1, outcome: "draw" },
  });
  const scheduled = new Fixture({
    teams: { A: [player._id] },
  });

  assert.equal(populated.teams.A[0], player);
  assert.equal(populated.stats[0].player, player);
  assert.deepEqual(scoreForFixture(populated), { a: 3, b: 1 });
  assert.deepEqual(calculatePlayerStatistics([populated, raw, scheduled], player.id), {
    appearances: 2,
    wins: 1,
    draws: 1,
    losses: 0,
    goals: 3,
    penaltyGoals: 0,
    assists: 1,
    goalContributions: 4,
    goalsPerMatch: 1.5,
    winRate: 50,
  });
});
