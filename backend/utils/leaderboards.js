const cities = require("../config/cities.json");

function parseLeaderboardSettings({ city = "", countsForGlobalLeaderboard = false }) {
  if (typeof city !== "string" || (city !== "" && !cities.includes(city))) {
    return { error: "Choose a supported city for this fixture." };
  }
  if (typeof countsForGlobalLeaderboard !== "boolean" || (countsForGlobalLeaderboard && !city)) {
    return { error: "Choose a city before including the fixture in the public leaderboard." };
  }
  return { city, countsForGlobalLeaderboard };
}

function countPlayerTotals(fixtures) {
  const totals = new Map();
  for (const fixture of fixtures) {
    const stats = new Map(fixture.stats.map(stat => [String(stat.player), stat]));
    const playerIds = new Set([...fixture.teams.A, ...fixture.teams.B].map(String));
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

module.exports = { cities, parseLeaderboardSettings, countPlayerTotals };
