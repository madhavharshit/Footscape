const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Fixture = require("../models/Fixture");
const Membership = require("../models/Membership");
const Notification = require("../models/Notification");
const fixtures = require("../routes/fixtureRoutes");

test("RSVP requests keep the last spot atomic and promote the first waiting player", async (t) => {
  process.env.JWT_SECRET = "fixture-test-key";
  const organizer = new User({ name: "Organizer" });
  const first = new User({ name: "First" });
  const second = new User({ name: "Second" });
  const third = new User({ name: "Third" });
  const outsider = new User({ name: "Outsider" });
  const accounts = [organizer, first, second, third, outsider];
  let snapshot = new Fixture({
    community: organizer._id, createdBy: organizer._id, title: "Friday football",
    dateTime: new Date(Date.now() + 3600000), capacity: 1, __v: 0,
  }).toObject();

  t.mock.method(User, "findById", async id => accounts.find(account => account.id === id));
  t.mock.method(Membership, "findOne", async ({ user }) => {
    if (String(user) === outsider.id) return null;
    return { role: String(user) === organizer.id ? "admin" : "member" };
  });
  t.mock.method(Fixture, "findById", async () => Fixture.hydrate(snapshot));
  t.mock.method(Fixture, "findOneAndUpdate", async (filter, update) => {
    assert.ok(filter.status);
    if (filter.__v !== snapshot.__v || filter.status !== snapshot.status ||
      (filter.dateTime && snapshot.dateTime <= filter.dateTime.$gt)) return null;
    snapshot = Fixture.hydrate({ ...snapshot, ...update.$set, __v: snapshot.__v + update.$inc.__v }).toObject();
    return Fixture.hydrate(snapshot);
  });
  const notices = [];
  t.mock.method(Notification, "create", async data => {
    const message = new Notification(data);
    await message.validate();
    notices.push(message);
    return message;
  });
  const emitted = [];
  const app = express();
  app.set("io", { to: room => ({ emit: (name, payload) => emitted.push({ room, name, payload }) }) });
  app.use(express.json(), fixtures);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");

  async function patch(account, path, body) {
    const token = jwt.sign({ userId: account.id }, process.env.JWT_SECRET);
    const response = await fetch(`http://127.0.0.1:${server.address().port}/${snapshot._id}/${path}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  const concurrent = await Promise.all([first, second].map(account => patch(account, "rsvp", { response: "going" })));
  assert.deepEqual(concurrent.map(result => result.status), [200, 200]);
  const confirmed = accounts.find(account => account.id === String(snapshot.rsvp[0]));
  const waiting = accounts.find(account => account.id === String(snapshot.waitlist[0]));
  assert.ok(confirmed && waiting);
  assert.equal(snapshot.rsvp.length, 1);
  assert.equal(snapshot.waitlist.length, 1);
  assert.equal(notices.length, 0);
  await patch(third, "rsvp", { response: "going" });
  await patch(waiting, "rsvp", { response: "going" });
  assert.deepEqual(snapshot.waitlist.map(String), [waiting.id, third.id]);

  assert.equal((await patch(outsider, "rsvp", { response: "going" })).status, 403);
  assert.equal((await patch(waiting, "capacity", { capacity: 2 })).status, 403);
  assert.equal((await patch(organizer, "teams", { playerId: waiting.id, team: "A" })).status, 400);
  assert.equal((await patch(organizer, "teams", { playerId: confirmed.id, team: "A" })).status, 200);
  const dropped = await patch(confirmed, "rsvp", { response: "maybe" });
  assert.deepEqual(dropped.body.fixture.rsvpIds, [waiting.id]);
  assert.deepEqual(dropped.body.fixture.maybeIds, [confirmed.id]);
  assert.deepEqual(dropped.body.fixture.teams.A, []);
  assert.deepEqual(dropped.body.fixture.waitlistIds, [third.id]);
  assert.equal(String(notices[0].user), waiting.id);

  const expanded = await patch(organizer, "capacity", { capacity: 2 });
  assert.deepEqual(expanded.body.fixture.rsvpIds, [waiting.id, third.id]);
  assert.equal(String(notices[1].user), third.id);
  assert.equal((await patch(organizer, "capacity", { capacity: 1 })).status, 400);
  assert.equal((await patch(third, "rsvp", { response: "out" })).body.fixture.declinedIds[0], third.id);
  assert.deepEqual((await patch(third, "rsvp", { response: "clear" })).body.fixture.declinedIds, []);
  assert.ok(emitted.some(event => event.name === "fixture:updated"));

  snapshot.dateTime = new Date(Date.now() - 60000);
  assert.equal((await patch(waiting, "rsvp", { response: "out" })).status, 409);
});

test("legacy fixtures preserve existing confirmed players and default to unlimited", () => {
  const { changeRoster } = require("../utils/roster");
  const legacy = { rsvp: ["old-player"], teams: { A: ["old-player"], B: [] } };
  const { roster, promoted } = changeRoster(legacy, { player: "new-player", response: "going" });
  assert.equal(roster.capacity, null);
  assert.deepEqual(roster.rsvp, ["old-player", "new-player"]);
  assert.deepEqual(roster.teams.A, ["old-player"]);
  assert.deepEqual(promoted, []);
});
