const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const Fixture = require("../models/Fixture");
const VenueMatch = require("../models/VenueMatch");
const User = require("../models/User");
const leaderboards = require("../routes/leaderboardRoutes");
test("global standings read completed venue results only and filter by the venue city", async (t) => {
  const player = new User({ name: "Test Player", email: "private@example.test", username: "@private" });
  const played = { teams: { A: [player._id, player._id], B: [] }, stats: [{ player: player._id, goals: 2, assists: 1 }] };
  const matches = [
    new VenueMatch({ result: played, city: "Delhi", status: "completed" }).toObject(),
    new VenueMatch({ result: played, city: "Patiala", status: "completed" }).toObject(),
    new VenueMatch({ city: "Delhi", status: "completed", bookings: [{ user: player._id, status: "confirmed" }] }).toObject(),
    new VenueMatch({ result: played, city: "Delhi", status: "open" }).toObject(),
  ];
  const communityQuery = t.mock.method(Fixture, "find", () => { throw new Error("Global standings queried private fixtures"); });
  t.mock.method(VenueMatch, "find", ({ status, city, result }) => {
    assert.equal(status, "completed");
    assert.deepEqual(result, { $ne: null });
    return { select: () => ({ lean: async () => matches.filter(match => match.status === status && match.result && (!city || match.city === city)) }) };
  });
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
  assert.equal(communityQuery.mock.callCount(), 0);
});
