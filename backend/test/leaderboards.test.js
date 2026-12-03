const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const Fixture = require("../models/Fixture");
const User = require("../models/User");
const leaderboards = require("../routes/leaderboardRoutes");
const { cities, parseLeaderboardSettings } = require("../utils/leaderboards");

test("public ranking settings require a supported city and explicit publication", () => {
  assert.deepEqual(cities, ["Chandigarh", "Delhi", "Gurugram", "Noida", "Patiala"]);
  assert.deepEqual(parseLeaderboardSettings({}), { city: "", countsForGlobalLeaderboard: false });
  assert.ok(parseLeaderboardSettings({ countsForGlobalLeaderboard: true }).error);
  assert.ok(parseLeaderboardSettings({ city: "Unknown" }).error);
  assert.ok(parseLeaderboardSettings({ city: "Delhi", countsForGlobalLeaderboard: "true" }).error);
  assert.deepEqual(parseLeaderboardSettings({ city: "Delhi", countsForGlobalLeaderboard: true }),
    { city: "Delhi", countsForGlobalLeaderboard: true });
});

test("global standings expose only public completed results and filter by the fixture city", async (t) => {
  const player = new User({ name: "Test Player", email: "private@example.test", username: "@private" });
  const played = { teams: { A: [player._id, player._id], B: [] }, stats: [{ player: player._id, goals: 2, assists: 1 }] };
  const fixtures = [
    { ...played, city: "Delhi", status: "completed", countsForGlobalLeaderboard: true },
    { ...played, city: "Patiala", status: "completed", countsForGlobalLeaderboard: true },
    { ...played, city: "Delhi", status: "completed", countsForGlobalLeaderboard: false },
    { ...played, city: "Delhi", status: "scheduled", countsForGlobalLeaderboard: true },
  ];
  t.mock.method(Fixture, "find", filter => ({
    select: () => ({ lean: async () => fixtures.filter(fixture =>
      Object.entries(filter).every(([key, value]) => fixture[key] === value)) }),
  }));
  t.mock.method(User, "find", filter => ({
    select: async () => filter._id.$in.includes(player.id) ? [player] : [],
  }));

  const app = express();
  app.use(leaderboards);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const request = query => fetch(`http://127.0.0.1:${server.address().port}/global${query}`);

  const global = await request("");
  assert.equal(global.status, 200);
  assert.deepEqual(await global.json(), {
    matches: 2, players: [{ id: player.id, appearances: 2, goals: 4, assists: 2, name: "Test Player", initials: "TP" }],
  });
  const delhi = await request("?city=Delhi");
  assert.deepEqual(await delhi.json(), {
    matches: 1, players: [{ id: player.id, appearances: 1, goals: 2, assists: 1, name: "Test Player", initials: "TP" }],
  });
  assert.deepEqual(await (await request("?city=Chandigarh")).json(), { matches: 0, players: [] });
  assert.equal((await request("?city=Unknown")).status, 400);
  assert.equal((await request("?city=Delhi&city=Noida")).status, 400);
});
