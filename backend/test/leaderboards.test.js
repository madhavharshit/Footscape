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

test("public player profiles expose completed venue stats and omit private account and match details", async t => {
  const player = new User({ name: "Test Player", email: "private@example.test", username: "@private" });
  const opponent = new User({ name: "Opponent" });
  const other = new User({ name: "Unranked Player" });
  const played = {
    teams: { A: [player._id], B: [opponent._id] },
    stats: [{ player: player._id, goals: 2, assists: 1 }, { player: opponent._id, goals: 1 }],
  };
  const match = new VenueMatch({
    title: "Weekend Five-a-Side", city: "Delhi", venueName: "City Pitch", status: "completed",
    dateTime: new Date("2026-11-22T12:00:00Z"), result: played,
    address: "Internal location", bookings: [{ user: player._id, paymentId: "private-payment" }],
  }).toObject();
  const privateQuery = t.mock.method(Fixture, "find", () => { throw new Error("Public profile queried community fixtures"); });
  t.mock.method(User, "findOne", ({ _id, deletedAt }) => ({
    select: async projection => {
      assert.equal(projection, "name");
      assert.equal(deletedAt, null);
      return [player, other].find(account => account.id === String(_id));
    },
  }));
  t.mock.method(VenueMatch, "find", ({ status, $or }) => ({
    select: () => ({ sort: () => ({
      lean: async () => status === match.status && $or.some(predicate =>
        Object.entries(predicate).some(([field, id]) => match.result.teams[field.at(-1)].some(member => String(member) === String(id))))
        ? [match] : [],
    }) }),
  }));
  const app = express();
  app.use(leaderboards);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const request = id => fetch(`http://127.0.0.1:${server.address().port}/players/${id}`);
  const response = await request(player.id);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.player, { id: player.id, name: player.name, initials: "TP" });
  assert.equal(data.stats.appearances, 1);
  assert.equal(data.stats.goals, 2);
  assert.equal(data.stats.assists, 1);
  assert.equal(data.stats.wins, 1);
  assert.deepEqual(data.fixtures, [{
    id: String(match._id), title: match.title, dateTime: match.dateTime.toISOString(), venue: "City Pitch", city: "Delhi",
    result: { scoreA: 2, scoreB: 1 }, stats: { [player.id]: { goals: 2, assists: 1 } },
  }]);
  assert.equal((await request(other.id)).status, 404);
  assert.equal((await request("bad-id")).status, 404);
  assert.equal(privateQuery.mock.callCount(), 0);
});
