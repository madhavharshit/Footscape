const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Fixture = require("../models/Fixture");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const Notification = require("../models/Notification");
const fixtures = require("../routes/fixtureRoutes");
const { voteChoiceKey } = require("../utils/shareKey");

test("competing team selections respect each side’s capacity and promote the shared waitlist in order", async (t) => {
  process.env.JWT_SECRET = "fixture-test-key";
  const organizer = new User({ name: "Organizer" });
  const first = new User({ name: "First" });
  const second = new User({ name: "Second" });
  const third = new User({ name: "Third" });
  const outsider = new User({ name: "Outsider" });
  const accounts = [organizer, first, second, third, outsider];
  let snapshot = new Fixture({
    community: organizer._id, createdBy: organizer._id, title: "Friday football",
    dateTime: new Date(Date.now() + 3600000), capacity: 2, playersPerSide: 1, __v: 0,
  }).toObject();

  t.mock.method(User, "findById", async id => accounts.find(account => account.id === id));
  t.mock.method(Membership, "findOne", async ({ user }) => {
    if (String(user) === outsider.id) return null;
    return { role: String(user) === organizer.id ? "admin" : "member" };
  });
  t.mock.method(Fixture.db, "transaction", async action => action({ test: true }));
  t.mock.method(Membership, "updateOne", async ({ user, community }, _update, { session }) => {
    assert.ok(session);
    assert.equal(String(community), organizer.id);
    return { matchedCount: Number(accounts.some(account => account !== outsider && account.id === String(user))) };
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
  t.mock.method(Notification, "create", async (data, options) => {
    if (Array.isArray(data)) assert.ok(options.session);
    const message = new Notification(Array.isArray(data) ? data[0] : data);
    await message.validate();
    notices.push(message);
    return Array.isArray(data) ? [message] : message;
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

  const concurrent = await Promise.all([first, second].map(account => patch(account, "rsvp", { response: "A" })));
  assert.deepEqual(concurrent.map(result => result.status).sort(), [200, 409]);
  const confirmed = accounts.find(account => account.id === String(snapshot.teams.A[0]));
  const waiting = [first, second].find(account => account !== confirmed);
  assert.equal(snapshot.rsvp.length, 1);
  assert.equal(snapshot.waitlist.length, 0);
  assert.equal(notices.length, 0);
  await patch(waiting, "rsvp", { response: "waitlist" });
  await patch(third, "rsvp", { response: "waitlist" });
  await patch(waiting, "rsvp", { response: "waitlist" });
  assert.deepEqual(snapshot.waitlist.map(String), [waiting.id, third.id]);

  assert.equal((await patch(outsider, "rsvp", { response: "B" })).status, 403);
  assert.equal((await patch(waiting, "capacity", { capacity: 2 })).status, 403);
  assert.equal((await patch(organizer, "teams", { playerId: waiting.id, team: "A" })).status, 400);
  assert.equal((await patch(confirmed, "rsvp", { response: "waitlist" })).status, 409);
  const dropped = await patch(confirmed, "rsvp", { response: "clear" });
  assert.deepEqual(dropped.body.fixture.rsvpIds, [waiting.id]);
  assert.deepEqual(dropped.body.fixture.teams.A, [waiting.id]);
  assert.deepEqual(dropped.body.fixture.teams.B, []);
  assert.deepEqual(dropped.body.fixture.waitlistIds, [third.id]);
  assert.equal(String(notices[0].user), waiting.id);

  const switched = await patch(waiting, "rsvp", { response: "B" });
  assert.deepEqual(switched.body.fixture.teams.A, [third.id]);
  assert.deepEqual(switched.body.fixture.teams.B, [waiting.id]);
  assert.equal(String(notices[1].user), third.id);
  assert.equal((await patch(waiting, "rsvp", { response: "A" })).status, 409);
  assert.deepEqual(snapshot.teams.B.map(String), [waiting.id]);
  assert.equal((await patch(third, "rsvp", { response: "clear" })).status, 200);
  assert.ok(emitted.some(event => event.name === "fixture:updated"));

  const editTeam = (account, team, expectedTeam) => patch(organizer, "teams", { playerId: account.id, team, expectedTeam });
  assert.equal((await patch(third, "teams", { playerId: confirmed.id, team: "A" })).status, 403);
  assert.equal((await editTeam(outsider, "A")).status, 404);
  const assigned = await editTeam(confirmed, "A");
  assert.equal(assigned.status, 200);
  assert.deepEqual(assigned.body.fixture.teams.A, [confirmed.id]);
  assert.ok(assigned.body.fixture.rsvpIds.includes(confirmed.id));
  assert.equal((await editTeam(confirmed, "A")).status, 200);
  assert.equal((await editTeam(third, "A")).status, 400);
  assert.deepEqual(notices.filter(notice => notice.type === "fixture-assigned").map(notice => [String(notice.user), notice.title]),
    [[confirmed.id, "Added to Team A"]]);
  assert.ok(emitted.some(event => event.room === `user:${confirmed.id}` && event.payload.type === "fixture-assigned"));

  assert.equal((await editTeam(confirmed, null, "B")).status, 409);
  const removed = await editTeam(confirmed, null, "A");
  assert.deepEqual(removed.body.fixture.teams.A, []);
  assert.ok(!removed.body.fixture.rsvpIds.includes(confirmed.id));
  assert.ok(!removed.body.fixture.waitlistIds.includes(confirmed.id));

  assert.equal((await patch(third, "rsvp", { response: "waitlist" })).status, 200);
  const restored = await editTeam(waiting, null, "B");
  assert.deepEqual(restored.body.fixture.waitlistIds, [waiting.id]);
  assert.deepEqual(restored.body.fixture.teams.B, [third.id]);
  assert.ok(!restored.body.fixture.rsvpIds.includes(waiting.id));
  assert.equal((await editTeam(waiting, null, "B")).status, 200);
  assert.equal((await patch(waiting, "rsvp", { response: "clear" })).status, 200);
  assert.equal((await patch(third, "rsvp", { response: "clear" })).status, 200);

  snapshot.dateTime = new Date(Date.now() - 60000);
  assert.equal((await patch(third, "rsvp", { response: "A" })).status, 200);
  snapshot.startedAt = new Date();
  assert.equal((await patch(waiting, "rsvp", { response: "clear" })).status, 409);
});

test("legacy fixtures preserve existing confirmed players and default to unlimited", () => {
  const { changeRoster } = require("../utils/roster");
  const legacy = { rsvp: ["old-player"], teams: { A: ["old-player"], B: [] } };
  const { roster, promoted } = changeRoster(legacy, { player: "new-player", response: "going" });
  assert.equal(roster.capacity, null);
  assert.deepEqual(roster.rsvp, ["old-player", "new-player"]);
  assert.deepEqual(roster.teams.B, ["new-player"]);
  assert.deepEqual(roster.teams.A, ["old-player"]);
  assert.deepEqual(promoted, []);
});

test("hosts can reschedule, start, issue cards, finish or call off private fixtures", async (t) => {
  process.env.JWT_SECRET = "fixture-privacy-test-key";
  const organizer = new User({ name: "Organizer" });
  const player = new User({ name: "Player" });
  const supporter = new User({ name: "Supporter" });
  const community = new Community({ admin: organizer._id });
  const spectator = new User({ name: "Spectator" });
  const accounts = [organizer, player, supporter];
  let playerRole = "member";
  t.mock.method(User, "findById", id => {
    const account = [...accounts, spectator].find(item => item.id === id);
    return Object.assign(Promise.resolve(account), { select: async () => account });
  });
  t.mock.method(Community, "findOneAndUpdate", async () => community);
  t.mock.method(Fixture.db, "transaction", async callback => callback({ test: true }));
  t.mock.method(Membership, "findOne", ({ user }) => {
    const membership = String(user) === spectator.id ? null : { role: String(user) === organizer.id ? "admin" : String(user) === player.id ? playerRole : "member" };
    return Object.assign(Promise.resolve(membership), { session: async () => membership });
  });
  t.mock.method(Membership, "find", filter => ({
    select: async () => accounts.filter(account => account.id !== String(filter.user.$ne) &&
      (!filter.user.$in || filter.user.$in.map(String).includes(account.id))).map(account => ({ user: account._id })),
  }));
  const stored = new Map();
  const notices = [];
  const create = t.mock.method(Fixture, "create", async ([data]) => {
    const fixture = new Fixture({ ...data, __v: 0 });
    stored.set(fixture.id, fixture.toObject());
    return [fixture];
  });
  t.mock.method(Fixture, "findById", id => {
    const snapshot = stored.get(String(id));
    const fixture = snapshot ? Fixture.hydrate(snapshot) : null;
    if (fixture) t.mock.method(fixture, "save", async () => {
      fixture.__v += 1;
      stored.set(fixture.id, fixture.toObject());
      return fixture;
    });
    return Object.assign(Promise.resolve(fixture), { populate: async () => fixture, session: async () => fixture });
  });
  t.mock.method(Fixture, "findOneAndUpdate", async (filter, update) => {
    const snapshot = stored.get(String(filter._id));
    if (!snapshot || snapshot.status !== filter.status || ("__v" in filter && snapshot.__v !== filter.__v) ||
      ("startedAt" in filter && snapshot.startedAt !== filter.startedAt)) return null;
    const next = { ...snapshot, ...update.$set, __v: snapshot.__v + update.$inc.__v };
    stored.set(String(filter._id), next);
    return Fixture.hydrate(next);
  });
  t.mock.method(Notification, "create", async data => {
    const notice = new Notification(data);
    await notice.validate();
    notices.push(notice);
    return notice;
  });

  const app = express();
  const broadcasts = [];
  app.set("io", { to: room => ({ emit: (name, data) => broadcasts.push({ room, name, data }) }) });
  app.use(express.json(), fixtures);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (method, path, data, as = organizer) => fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${jwt.sign({ userId: as.id }, process.env.JWT_SECRET)}` },
    body: JSON.stringify(data),
  });
  const createPath = `/community/${community.id}`;
  const data = {
    title: "Private fixture", venue: "Club pitch", dateTime: new Date(Date.now() + 3600000).toISOString(),
    city: "Delhi", countsForGlobalLeaderboard: true, playersPerSide: 1,
  };
  assert.equal((await request("POST", createPath, { ...data, dateTime: new Date(Date.now() - 60000).toISOString() })).status, 400);
  assert.equal((await request("POST", createPath, { ...data, playersPerSide: 1.5 })).status, 400);
  assert.equal((await request("POST", createPath, { ...data, category: "invalid" })).status, 400);
  const response = await request("POST", createPath, data);
  assert.equal(response.status, 201);
  const [[saved]] = create.mock.calls[0].arguments;
  assert.equal(saved.venue, "Club pitch");
  assert.ok(!Object.hasOwn(saved, "city"));
  assert.ok(!Object.hasOwn(saved, "countsForGlobalLeaderboard"));
  const { fixture } = await response.json();
  assert.equal(fixture.category, "season");
  assert.equal(fixture.potm.closesAt, null);
  assert.equal(fixture.playersPerSide, 1);
  assert.equal(fixture.liveTracking, true);
  assert.equal(fixture.capacity, 2);
  assert.equal(fixture.startedAt, null);
  const path = `/${fixture.id}`;
  assert.equal((await request("PATCH", path + "/leaderboard", {})).status, 404);
  assert.equal((await request("PATCH", path + "/start", {}, player)).status, 403);
  assert.equal((await request("PATCH", path + "/cancel", {}, player)).status, 403);
  assert.equal((await request("PATCH", path, { venue: "Elsewhere" }, player)).status, 403);
  assert.equal((await request("PATCH", path + "/timer", { pause: false })).status, 409);
  assert.equal((await request("POST", path + "/cards", { playerId: player.id, card: "yellow" })).status, 409);
  assert.equal((await request("PATCH", path + "/end", {})).status, 409);

  for (const [index, account] of accounts.entries()) {
    assert.equal((await request("PATCH", path + "/rsvp", { response: ["A", "B", "waitlist"][index] }, account)).status, 200);
  }
  assert.equal((await request("PATCH", path + "/teams", { playerId: organizer.id, team: "A" })).status, 200);
  assert.equal((await request("PATCH", path + "/teams", { playerId: player.id, team: "A" })).status, 400);
  assert.equal((await request("PATCH", path + "/capacity", { capacity: 3 })).status, 409);
  const nextTime = new Date(Date.now() + 7200000).toISOString();
  const edit = await request("PATCH", path, { dateTime: nextTime, playersPerSide: 2, category: "friendly" });
  assert.equal(edit.status, 200);
  const { fixture: edited } = await edit.json();
  assert.equal(edited.dateTime, nextTime);
  assert.equal(edited.category, "friendly");
  assert.equal(edited.capacity, 4);
  assert.deepEqual(edited.rsvpIds, accounts.map(account => account.id));
  assert.deepEqual(edited.waitlistIds, []);
  assert.equal((await request("PATCH", path, { playersPerSide: 1 })).status, 400);
  const updates = notices.filter(item => item.type === "fixture-updated");
  assert.deepEqual(updates.map(item => String(item.user)).sort(), [player.id, supporter.id].sort());
  assert.ok(updates[0].message.includes("IST"));
  assert.ok(notices.some(item => item.type === "waitlist-promoted" && String(item.user) === supporter.id));

  const tactics = (data, as = organizer) => request("PATCH", path + "/lineup",
    { revision: stored.get(fixture.id).__v, ...data }, as);
  assert.equal((await tactics({ locked: true }, player)).status, 403);
  assert.equal((await tactics({ locked: true, revision: -1 })).status, 409);
  assert.equal((await tactics({ side: "A", captain: player.id })).status, 400);
  const captain = await tactics({ side: "A", captain: organizer.id });
  assert.equal((await captain.json()).fixture.captains.A, organizer.id);
  const switched = await tactics({ side: "A", player: organizer.id, slot: 1 });
  assert.equal((await switched.json()).fixture.positions[organizer.id], 1);
  const swap = { side: "A", targetSide: "B", player: organizer.id, slot: 0 };
  assert.equal((await tactics(swap, player)).status, 403);
  const beforeSwap = (await (await request("GET", path)).json()).fixture;
  const swapped = (await (await tactics(swap)).json()).fixture;
  assert.deepEqual(swapped.waitlistIds, beforeSwap.waitlistIds);
  assert.deepEqual(swapped.rsvpIds, beforeSwap.rsvpIds);
  assert.ok(swapped.teams.B.includes(organizer.id));
  assert.equal(swapped.positions[organizer.id], 0);
  assert.ok(!swapped.captains.A);
  assert.equal((await tactics({ ...swap, side: "B", targetSide: "A", slot: 1 })).status, 200);
  assert.equal((await tactics({ locked: true })).status, 200);
  assert.equal((await tactics(swap)).status, 409);
  assert.equal((await request("PATCH", path + "/rsvp", { response: "clear" })).status, 409);
  assert.equal((await tactics({ locked: false })).status, 200);
  const vote = (nominee, voter = organizer) => request("PATCH", path + "/potm", { playerId: nominee.id }, voter);
  assert.equal((await vote(player)).status, 409);
  const started = await request("PATCH", path + "/start", {});
  assert.equal(started.status, 200);
  const live = (await started.json()).fixture;
  assert.ok(Math.abs(Date.now() - Date.parse(live.startedAt)) < 5000);
  assert.equal(live.dateTime, nextTime);
  assert.equal((await (await request("PATCH", path + "/start", {})).json()).fixture.startedAt, live.startedAt);
  assert.equal((await request("PATCH", path + "/cancel", {})).status, 409);
  assert.equal((await request("PATCH", path, { venue: "Another pitch" })).status, 409);
  assert.equal((await request("PATCH", path + "/rsvp", { response: "out" }, player)).status, 409);
  const issueCard = (who, card, actor) => request("POST", path + "/cards", { playerId: who.id, card }, actor);
  const updateGoal = delta => request("PATCH", path + "/stats", { playerId: player.id, field: "goals", delta });
  const overturn = (event, actor) => request("POST", path + "/events/" + event.id + "/overturn", {}, actor);
  const goal = (await (await updateGoal(1)).json()).fixture.events.at(-1);
  assert.equal(goal.team, "B");
  assert.equal((await tactics(swap, player)).status, 403);
  assert.equal((await request("PATCH", path + "/teams", { playerId: player.id, team: null })).status, 409);
  const liveSwap = (await (await tactics(swap)).json()).fixture;
  assert.ok(liveSwap.teams.A.includes(player.id));
  assert.deepEqual(liveSwap.score, { a: 0, b: 1 });
  assert.equal((await tactics({ ...swap, side: "B", targetSide: "A", slot: 1 })).status, 200);
  const corrected = await (await updateGoal(-1)).json();
  assert.equal(corrected.fixture.stats[player.id].goals, 0);
  assert.equal(corrected.fixture.events[0].overturned, true);
  assert.equal(corrected.fixture.events.at(-1).type, "goal-disallowed");
  assert.equal(corrected.fixture.events.at(-1).reverses, goal.id);
  assert.match(corrected.update, /referee disallows the goal by Player/);
  assert.equal((await (await updateGoal(-1)).json()).fixture.events.length, 2);
  const olderGoal = (await (await updateGoal(1)).json()).fixture.events.at(-1);
  const newerGoal = (await (await updateGoal(1)).json()).fixture.events.at(-1);
  assert.equal((await overturn(olderGoal, player)).status, 403);
  const selectedCorrection = await (await overturn(olderGoal)).json();
  assert.equal(selectedCorrection.fixture.stats[player.id].goals, 1);
  assert.equal(selectedCorrection.fixture.events.find(event => event.id === newerGoal.id).overturned, false);
  const repeated = await (await overturn(olderGoal)).json();
  assert.equal(repeated.fixture.events.length, selectedCorrection.fixture.events.length);
  assert.equal(repeated.fixture.stats[player.id].goals, 1);
  assert.ok(broadcasts.some(item => item.room === `community:${community.id}` &&
    item.name === "fixture:updated" && item.data.events.at(-1)?.reverses === olderGoal.id));

  assert.equal((await issueCard(organizer, "yellow", player)).status, 403);
  assert.equal((await issueCard(new User(), "red")).status, 400);
  const firstBooking = await issueCard(player, "yellow");
  assert.equal(firstBooking.status, 201);
  const booking = (await firstBooking.json()).fixture.events.at(-1);
  assert.equal(booking.type, "yellow-card");
  const secondBooking = await issueCard(player, "yellow");
  assert.equal(secondBooking.status, 201);
  const dismissal = (await secondBooking.json()).fixture.events.at(-1);
  assert.equal(dismissal.type, "second-yellow");
  assert.equal(dismissal.playerId, player.id);
  assert.match(dismissal.message, /sent off/);
  assert.ok(dismissal.elapsedSeconds >= 0);
  assert.equal((await issueCard(player, "red")).status, 409);
  const revokedFirstBooking = await (await overturn(booking)).json();
  assert.equal(revokedFirstBooking.fixture.events.at(-1).type, "card-revoked");
  assert.equal(revokedFirstBooking.fixture.events.at(-1).reverses, booking.id);
  assert.match(revokedFirstBooking.update, /dismissal is lifted/);
  const newDismissal = (await (await issueCard(player, "yellow")).json()).fixture.events.at(-1);
  assert.equal(newDismissal.type, "second-yellow");
  const revokedDismissal = await (await overturn(newDismissal)).json();
  assert.match(revokedDismissal.update, /withdraws the second yellow card/);
  assert.match(revokedDismissal.update, /dismissal is lifted/);
  const directRed = await issueCard(organizer, "red");
  const straightRed = (await directRed.json()).fixture.events.at(-1);
  assert.equal(straightRed.type, "red-card");
  assert.match((await (await overturn(straightRed)).json()).update, /withdraws the straight red card/);
  assert.equal((await request("PATCH", path + "/timer", { pause: true })).status, 200);
  const finished = await request("PATCH", path + "/end", {});
  assert.equal(finished.status, 200);
  const final = (await finished.json()).fixture;
  assert.equal(final.result.scoreA + final.result.scoreB, 1);
  assert.equal(final.events.filter(event => event.type === "goal-disallowed").length, 2);
  assert.equal(final.events.filter(event => event.type === "card-revoked").length, 3);
  assert.equal((await overturn(newerGoal)).status, 409);
  assert.equal((await issueCard(supporter, "yellow")).status, 409);

  assert.equal(Date.parse(final.potm.closesAt) - Date.parse(final.endedAt), 86400000);
  assert.equal((await vote(organizer)).status, 400);
  assert.equal((await vote(new User())).status, 400);
  const ballot = (await (await vote(player)).json()).fixture;
  assert.equal(ballot.myVote, player.id);
  assert.deepEqual(ballot.potm.counts, { [player.id]: 1 });
  assert.ok(!Object.hasOwn(ballot, "ballots"));
  assert.deepEqual((await (await vote(player)).json()).fixture.potm.counts, { [player.id]: 1 });
  await Promise.all([vote(supporter), vote(organizer, player)]);
  const updated = (await (await request("GET", path)).json()).fixture;
  assert.deepEqual(updated.potm.counts, { [supporter.id]: 1, [organizer.id]: 1 });
  assert.equal(updated.myVote, supporter.id);
  assert.equal((await (await request("GET", path, undefined, supporter)).json()).fixture.myVote, null);
  assert.equal((await request("PATCH", path + "/category", { category: "friendly" }, player)).status, 403);
  assert.equal((await request("PATCH", path + "/category", { category: "bad" })).status, 400);
  const reclassified = await request("PATCH", path + "/category", { category: "season" });
  assert.equal((await reclassified.json()).fixture.category, "season");
  const friendly = (await (await request("PATCH", path + "/category", { category: "friendly" })).json()).fixture;
  assert.equal(friendly.category, "friendly");
  assert.deepEqual(friendly.potm.counts, updated.potm.counts);
  assert.ok(broadcasts.filter(item => item.name === "fixture:updated").every(item =>
    !Object.hasOwn(item.data, "ballots") && !Object.hasOwn(item.data, "myVote")));
  stored.get(fixture.id).endedAt = new Date(Date.now() - 86400001);
  assert.equal((await vote(player)).status, 409);

  await t.test("only current admins can make a final pick independent of the vote deadline", async () => {
    const choose = (id, nominee, actor, revision = stored.get(id).__v) =>
      request("PATCH", "/" + id + "/potm/final", { playerId: nominee.id, revision }, actor);
    assert.equal((await choose(fixture.id, organizer, player)).status, 403);
    assert.equal((await choose(fixture.id, new User(), organizer)).status, 400);
    assert.equal((await choose(fixture.id, player, organizer, -1)).status, 409);
    const response = await choose(fixture.id, player, organizer);
    assert.equal(response.status, 200);
    const { fixture: selected } = await response.json();
    assert.equal(selected.potm.winnerId, player.id);
    assert.ok(selected.potm.decidedAt);
    assert.equal(selected.potm.closesAt, null);
    assert.deepEqual(selected.potm.counts, updated.potm.counts);
    assert.equal((await choose(fixture.id, supporter, organizer)).status, 409);
    const other = new Fixture({ title: "Another match", community: community.id, createdBy: player.id,
      teams: { A: [organizer.id], B: [supporter.id] }, rsvp: [organizer.id, supporter.id],
      dateTime: new Date(), status: "scheduled", __v: 0 });
    stored.set(other.id, other.toObject());
    assert.equal((await choose(other.id, supporter, player)).status, 403);
    playerRole = "admin";
    assert.equal((await choose(other.id, supporter, player)).status, 409);
    Object.assign(stored.get(other.id), { status: "completed", endedAt: new Date() });
    const decisions = await Promise.all([choose(other.id, supporter, player), choose(other.id, organizer, organizer)]);
    playerRole = "member";
    assert.deepEqual(decisions.map(r => r.status).sort(), [200, 409]);
    assert.equal((await request("PATCH", "/" + other.id + "/potm", { playerId: supporter.id })).status, 409);
    const event = broadcasts.filter(e => e.name === "fixture:updated" && e.data.id === other.id).at(-1);
    assert.equal(event.data.potm.winnerId, String(stored.get(other.id).potmWinner));
    assert.ok(!Object.hasOwn(event.data, "myVote"));
  });

  await t.test("moderators run fixtures but cannot cancel, delete, correct results or retain access after demotion", async t => {
    playerRole = "moderator";
    t.after(() => { playerRole = "member"; });
    const match = (await (await request("POST", createPath, data, player)).json()).fixture;
    const route = "/" + match.id;
    const other = (await (await request("POST", createPath, data)).json()).fixture;
    assert.equal((await request("PATCH", "/" + other.id, { venue: "New pitch" }, player)).status, 200);
    assert.equal((await request("PATCH", "/" + other.id + "/start", {}, player)).status, 200);
    assert.equal((await request("PATCH", route + "/cancel", {}, player)).status, 403);
    t.mock.method(Membership, "findOneAndUpdate", async filter => {
      assert.equal(filter.role, "admin");
      return null;
    });
    assert.equal((await request("DELETE", route, undefined, player)).status, 403);
    assert.equal((await request("PATCH", path, { correctionRevision: stored.get(fixture.id).__v, venue: "New" }, player)).status, 403);
    playerRole = "member";
    assert.equal((await request("PATCH", route, { venue: "Forbidden" }, player)).status, 403);
    assert.equal((await request("POST", createPath, data, player)).status, 403);
  });

  const scheduled = (await (await request("POST", createPath, data)).json()).fixture;
  const cancelled = await request("PATCH", `/${scheduled.id}/cancel`, {});
  assert.equal(cancelled.status, 200);
  assert.equal((await cancelled.json()).fixture.status, "cancelled");
  assert.equal((await request("PATCH", `/${scheduled.id}/cancel`, {})).status, 200);
  assert.equal((await request("PATCH", `/${scheduled.id}/start`, {})).status, 409);
  assert.deepEqual(notices.filter(item => item.type === "fixture-cancelled").map(item => String(item.user)).sort(),
    [player.id, supporter.id].sort());

  const casual = (await (await request("POST", createPath, { ...data, liveTracking: false })).json()).fixture;
  const casualPath = `/${casual.id}`;
  assert.equal(casual.liveTracking, false);
  assert.equal((await request("PATCH", casualPath, { liveTracking: "false" })).status, 400);
  const liveEdit = (await (await request("PATCH", casualPath, { liveTracking: true })).json()).fixture;
  assert.equal(liveEdit.liveTracking, true);
  const casualEdit = (await (await request("PATCH", casualPath, { liveTracking: false })).json()).fixture;
  assert.equal(casualEdit.liveTracking, false);
  assert.equal((await request("PATCH", casualPath + "/start", {})).status, 409);
  assert.equal((await request("PATCH", casualPath + "/timer", { pause: true })).status, 409);
  assert.equal((await request("PATCH", casualPath + "/stats", { playerId: player.id, field: "goals", delta: 1 })).status, 409);
  assert.equal((await request("PATCH", casualPath + "/end", {})).status, 409);
  assert.equal((await request("PATCH", casualPath + "/result", {})).status, 409);
  await request("PATCH", casualPath + "/rsvp", { response: "A" });
  await request("PATCH", casualPath + "/rsvp", { response: "B" }, player);
  const ready = stored.get(casual.id);
  ready.dateTime = new Date(Date.now() - 7200000);
  const report = {
    revision: ready.__v,
    stats: [{ playerId: organizer.id, goals: 3, assists: 1 }, { playerId: player.id, goals: 1, assists: 0 }],
  };
  assert.equal((await request("PATCH", casualPath + "/result", report, player)).status, 403);
  assert.equal((await request("PATCH", casualPath + "/result", { ...report, revision: report.revision - 1 })).status, 409);
  assert.equal((await request("PATCH", casualPath + "/result", { ...report, stats: [report.stats[0], report.stats[0]] })).status, 400);
  assert.equal((await request("PATCH", casualPath + "/result", { ...report, stats: [report.stats[0], { ...report.stats[1], goals: -1 }] })).status, 400);
  const savedResult = await request("PATCH", casualPath + "/result", report);
  assert.equal(savedResult.status, 200);
  const { fixture: completed } = await savedResult.json();
  assert.equal(completed.status, "completed");
  assert.equal(completed.startedAt, null);
  await t.test("members who did not play and authenticated link visitors can vote without private access", async () => {
    const url = casualPath + "/potm";
    const vote = (choiceKey, viewer = spectator) => request("PATCH", url, { choiceKey }, viewer);
    const first = voteChoiceKey(casual.id, player.id);
    assert.equal((await request("PATCH", url, { playerId: player.id }, supporter)).status, 200);
    assert.equal((await request("PATCH", url, { playerId: player.id }, spectator)).status, 403);
    assert.equal((await fetch(base + url, { method: "PATCH" })).status, 401);
    assert.equal((await vote(voteChoiceKey(fixture.id, player.id))).status, 403);
    assert.equal((await vote(first, player)).status, 400);
    assert.deepEqual(await (await vote(first)).json(), { choiceKey: first });
    assert.deepEqual(await (await vote(first)).json(), { choiceKey: first });
    const changed = voteChoiceKey(casual.id, organizer.id);
    assert.deepEqual(await (await vote(changed)).json(), { choiceKey: changed });
    const { fixture: result } = await (await request("GET", casualPath)).json();
    assert.deepEqual(result.potm.counts, { [player.id]: 1, [organizer.id]: 1 });
    assert.equal((await request("PATCH", url + "/final", { playerId: player.id, revision: result.revision }, spectator)).status, 403);
  });
  assert.equal((await request("PATCH", casualPath + "/potm", { playerId: player.id })).status, 200);
  assert.deepEqual(completed.events, []);
  assert.deepEqual(completed.stats[organizer.id], { goals: 3, assists: 1 });
  assert.deepEqual(completed.result, { scoreA: 3, scoreB: 1, outcome: "team-a" });
  assert.ok(broadcasts.some(event => event.name === "fixture:updated" && event.data.id === casual.id && event.data.status === "completed"));
  assert.equal((await request("PATCH", casualPath + "/result", report)).status, 409);

  const untimed = (await (await request("POST", createPath, { ...data, playersPerSide: 2, liveTracking: false })).json()).fixture;
  const url = "/" + untimed.id;
  await request("PATCH", url + "/rsvp", { response: "A" });
  await request("PATCH", url + "/rsvp", { response: "B" }, player);
  stored.get(untimed.id).dateTime = new Date(Date.now() - 120000);
  const add = { playerId: player.id, field: "goals", delta: 1 };
  assert.equal((await request("PATCH", url + "/stats", add, player)).status, 403);
  const recorded = (await (await request("PATCH", url + "/stats", add)).json()).fixture;
  assert.ok(recorded.startedAt);
  assert.equal(recorded.status, "scheduled");
  assert.deepEqual(recorded.score, { a: 0, b: 1 });
  assert.equal((await request("PATCH", url + "/timer", { pause: true })).status, 409);
  assert.equal((await request("PATCH", url + "/cancel", {})).status, 409);
  assert.equal((await request("PATCH", url + "/result", report)).status, 409);
  const teamChange = { playerId: player.id, team: "A" };
  assert.equal((await request("PATCH", url + "/teams", teamChange, player)).status, 403);
  assert.equal((await request("PATCH", url + "/teams", teamChange)).status, 200);
  assert.equal((await request("PATCH", url + "/stats", add)).status, 200);
  assert.equal((await request("PATCH", url + "/stats", { ...add, delta: -1 })).status, 200);
  assert.equal((await request("PATCH", url + "/stats", { ...add, field: "assists" })).status, 200);
  assert.equal((await request("POST", url + "/cards", { playerId: player.id, card: "yellow" })).status, 201);
  assert.equal((await request("PATCH", url + "/teams", { ...teamChange, team: "B" })).status, 200);
  const ended = (await (await request("PATCH", url + "/end", {})).json()).fixture;
  assert.deepEqual(ended.result, { scoreA: 0, scoreB: 1, outcome: "team-b" });
  const updatesAtEnd = notices.filter(item => item.type === "fixture-completed" && String(item.fixture) === ended.id);
  assert.deepEqual(updatesAtEnd.map(item => String(item.user)).sort(),
    [...ended.teams.A, ...ended.teams.B].filter(id => id !== organizer.id).sort());
  assert.match(updatesAtEnd[0].message, /Team A 0 – 1 Team B/);
  assert.deepEqual(ended.stats[player.id], { goals: 1, assists: 1 });
  assert.equal(ended.events.at(-1).type, "yellow-card");
  assert.ok(ended.events.every(e => !e.elapsedSeconds));
  assert.equal((await request("PATCH", url + "/teams", teamChange)).status, 409);

  let guest;
  t.mock.method(User.prototype, "save", async function () { await this.validate(); guest = this; });
  t.mock.method(Membership, "create", async ([row]) => assert.equal(String(row.user), guest.id));
  const guestPath = (await (await request("POST", createPath, data)).json()).fixture.id;
  const guestData = { name: " Aryan   Chopra ", team: "B" };
  assert.equal((await request("POST", "/" + guestPath + "/guests", guestData, player)).status, 403);
  const added = await request("POST", "/" + guestPath + "/guests", guestData);
  assert.equal(added.status, 201);
  assert.equal(guest.name, "Aryan Chopra");
  assert.equal(String(guest.guestCommunity), community.id);
  assert.deepEqual((await added.json()).fixture.teams.B, [guest.id]);
  assert.equal((await request("POST", "/" + guestPath + "/guests", guestData)).status, 409);

  await t.test("admin corrections keep full time, ballots, assignment and scoring consistent", async () => {
    const old = stored.get(untimed.id);
    old.createdBy = player._id; // A former host who is not an admin.
    old.waitlist = [supporter._id];
    old.ballots = [{ voter: player._id, nominee: organizer._id }, { voter: spectator._id, nominee: player._id }];
    const rev = () => stored.get(untimed.id).__v;
    const correct = (route, data, method = "PATCH", as = organizer) =>
      request(method, url + route, { correctionRevision: rev(), ...data }, as);
    const noticeCount = notices.length;
    assert.equal((await correct("/teams", teamChange, "PATCH", player)).status, 403);
    assert.equal((await correct("/stats", add, "PATCH", player)).status, 403);
    assert.equal((await correct("/cards", { playerId: organizer.id, card: "red" }, "POST", player)).status, 403);
    assert.equal((await correct("/lineup", { revision: rev(), side: "A", captain: organizer.id }, "PATCH", player)).status, 403);
    assert.equal((await correct("/stats", { ...add, correctionRevision: rev() - 1 })).status, 409);
    assert.equal((await correct("/end", {})).status, 409);
    assert.equal((await correct("/timer", { pause: true })).status, 409);
    assert.equal((await correct("", { liveTracking: true })).status, 409);
    assert.equal((await correct("", { venue: "New park", playersPerSide: 3 })).status, 200);
    assert.equal((await correct("/teams", teamChange)).status, 200);
    const afterGoal = (await (await correct("/stats", add)).json()).fixture;
    assert.deepEqual(afterGoal.result, { scoreA: 1, scoreB: 1, outcome: "draw" });
    assert.equal(afterGoal.status, "completed");
    assert.equal(afterGoal.events.at(-1).postMatch, true);
    assert.equal(afterGoal.endedAt, ended.endedAt);
    assert.equal(afterGoal.potm.closesAt, ended.potm.closesAt);
    assert.equal(afterGoal.startedAt, ended.startedAt);
    assert.deepEqual(afterGoal.waitlistIds, [supporter.id]);
    assert.equal((await correct("/teams", { playerId: player.id, team: null })).status, 409);
    const reverse = await correct("/events/" + afterGoal.events.at(-1).id + "/overturn", {}, "POST");
    assert.deepEqual((await reverse.json()).fixture.result, ended.result);
    assert.equal((await correct("/cards", { playerId: player.id, card: "yellow" }, "POST")).status, 201);
    assert.equal((await correct("/events", { message: "Corrected" }, "POST")).status, 201);
    assert.equal((await correct("/lineup", { revision: rev(), side: "A", player: player.id, targetSide: "B", slot: 0 })).status, 200);
    assert.equal((await request("PATCH", url + "/potm/final", { playerId: organizer.id, revision: rev() }, player)).status, 403);
    assert.equal((await request("PATCH", url + "/potm/final", { playerId: organizer.id, revision: rev() }, organizer)).status, 200);
    const removed = (await (await correct("/teams", { playerId: organizer.id, team: null })).json()).fixture;
    assert.equal(removed.potm.winnerId, null);
    assert.ok(removed.potm.decidedAt);
    assert.equal(removed.potm.closesAt, null);
    assert.deepEqual(removed.potm.counts, { [player.id]: 1 });
    assert.deepEqual(removed.waitlistIds, [supporter.id]);
    assert.deepEqual(removed.teams.A, []);
    t.mock.method(Membership, "updateOne", async () => ({ matchedCount: 1 }));
    assert.equal((await correct("/teams", { playerId: supporter.id, team: "A" })).status, 200);
    const historical = await correct("/guests", guestData, "POST");
    assert.equal(historical.status, 201);
    assert.deepEqual((await historical.json()).fixture.teams.B, [player.id, guest.id]);
    assert.equal(notices.length, noticeCount);
    const original = stored.get(casual.id);
    original.lineupLocked = true;
    const legacy = await request("PATCH", casualPath + "/stats", { ...add, correctionRevision: original.__v });
    const result = (await legacy.json()).fixture;
    assert.equal(result.startedAt, null);
    assert.deepEqual(result.result, { scoreA: 3, scoreB: 2, outcome: "team-a" });
  });

  await t.test("extra time, alternating penalties, undo and a full sudden-death pair decide a tied match", async () => {
    const match = new Fixture({
      title: "Cup final", community: community._id, createdBy: organizer._id, __v: 0,
      dateTime: new Date(), startedAt: new Date(), teams: { A: [organizer._id, supporter._id], B: [player._id] },
      events: [{ type: "red-card", player: supporter._id, message: "Sent off", elapsedSeconds: 0 }],
      stats: [{ player: organizer._id, goals: 2 }, { player: player._id, goals: 2 }],
    });
    await match.validate();
    stored.set(match.id, match.toObject());
    const path = "/" + match.id;
    const revision = () => stored.get(match.id).__v;
    const act = (action, params, as) => request("PATCH", path + "/decider", { revision: revision(), action, ...params }, as);
    const kick = (account, scored) => act("kick", { playerId: account.id, scored });
    const publish = () => request("PATCH", path + "/end", { publishShootout: true, revision: revision() });
    assert.equal((await act("penalties")).status, 409);
    assert.equal((await act("extra-time", {}, player)).status, 403);
    assert.equal((await act("extra-time")).status, 200);
    assert.equal((await kick(organizer, true)).status, 409);
    assert.equal((await request("PATCH", path + "/stats", add)).status, 200);
    assert.equal((await act("penalties")).status, 409);
    assert.equal((await request("PATCH", path + "/stats", { ...add, delta: -1 })).status, 200);
    assert.equal((await act("penalties")).status, 200);
    assert.equal((await act("resume")).status, 200);
    const start = (await (await act("penalties")).json()).fixture;
    assert.equal(start.timer.paused, true);
    assert.equal(start.shootout.nextTeam, null);
    assert.equal((await request("PATCH", path + "/stats", add)).status, 409);
    assert.equal((await request("PATCH", path + "/timer", { pause: false })).status, 409);
    assert.equal((await request("PATCH", path + "/teams", teamChange)).status, 409);
    assert.equal((await kick(supporter, true)).status, 400);
    assert.equal((await kick(player, "hit")).status, 400);
    assert.equal((await kick(player, true)).status, 200);
    assert.equal((await act("kick", { playerId: organizer.id, scored: true, revision: start.revision })).status, 409);
    assert.equal((await kick(player, false)).status, 409);
    assert.equal((await act("resume")).status, 409);
    assert.equal((await act("undo")).status, 200);
    for (let round = 0; round < 5; round++) {
      assert.equal((await kick(player, true)).status, 200);
      assert.equal((await publish()).status, 409);
      assert.equal((await kick(organizer, true)).status, 200);
    }
    assert.equal((await publish()).status, 409);
    for (const scored of [false, true]) {
      await kick(player, scored);
      await kick(organizer, scored);
      assert.equal((await publish()).status, 409);
    }
    await kick(player, true);
    assert.equal((await publish()).status, 409);
    const decision = (await (await kick(organizer, false)).json()).fixture;
    assert.equal(decision.shootout.winner, "B");
    assert.equal(decision.potm.closesAt, null);
    assert.equal((await kick(player, true)).status, 409);
    assert.equal((await act("undo")).status, 200);
    assert.equal((await kick(organizer, false)).status, 200);
    const finished = (await (await publish()).json()).fixture;
    assert.deepEqual(finished.result, { scoreA: 2, scoreB: 2, outcome: "team-b" });
    assert.deepEqual(finished.shootout.score, { A: 6, B: 7 });
    assert.equal(finished.shootout.kicks.length, 16);
    assert.equal(finished.stats[player.id].goals, 2);
    const { calculatePlayerStatistics } = require("../utils/playerStatistics");
    const totals = calculatePlayerStatistics([Fixture.hydrate(stored.get(match.id))], player.id);
    assert.equal(totals.penaltyGoals, 7);
    assert.equal(totals.goals, 9);
    assert.equal(totals.goalsPerMatch, 9);
    assert.ok(finished.potm.closesAt);
    assert.equal((await act("undo")).status, 409);
    assert.equal((await publish()).status, 409);
    const { publicMatch } = require("../utils/publicMatch");
    const view = publicMatch({ ...stored.get(match.id), teams: { A: [organizer, supporter], B: [player] } });
    assert.equal(view.shootout.kicks[0].playerId, view.teams.B[0]);
    assert.ok(!JSON.stringify(view.shootout).includes(player.id));
  });

  await t.test("a 2–3 deficit after the first side's fifth kick ends the match without kick ten", async () => {
    const match = new Fixture({
      title: "Cup tie", community: community._id, createdBy: organizer._id, __v: 0, liveTracking: false,
      dateTime: new Date(Date.now() - 10000), teams: { A: [organizer._id], B: [player._id] },
    });
    stored.set(match.id, match.toObject());
    const act = async (action, data = {}) => {
      const response = await request("PATCH", "/" + match.id + "/decider", { revision: stored.get(match.id).__v, action, ...data });
      assert.equal(response.status, 200);
      return (await response.json()).fixture;
    };
    assert.ok((await act("extra-time")).startedAt);
    await act("penalties");
    for (const [a, b] of [[true, true], [true, true], [false, false], [false, true]]) {
      assert.equal((await act("kick", { playerId: organizer.id, scored: a })).shootout.winner, null);
      assert.equal((await act("kick", { playerId: player.id, scored: b })).shootout.winner, null);
    }
    const last = await act("kick", { playerId: organizer.id, scored: false });
    assert.equal(last.shootout.winner, "B");
    assert.equal(last.shootout.nextTeam, null);
    assert.deepEqual(last.shootout.score, { A: 2, B: 3 });
    const path = "/" + match.id;
    assert.equal((await request("PATCH", path + "/decider", {
      revision: last.revision, action: "kick", playerId: player.id, scored: true,
    })).status, 409);
    assert.equal((await act("undo")).shootout.nextTeam, "A");
    const restored = await act("kick", { playerId: organizer.id, scored: false });
    const published = await request("PATCH", path + "/end", { revision: restored.revision, publishShootout: true });
    const final = (await published.json()).fixture;
    assert.equal(final.result.outcome, "team-b");
    assert.equal(final.shootout.kicks.length, 9);
  });

  await t.test("taker rotation survives misses, undo and sudden death on unequal teams", async () => {
    const match = new Fixture({
      title: "Final", community: community._id, createdBy: organizer._id, __v: 0,
      dateTime: new Date(), startedAt: new Date(), teams: { A: [organizer._id], B: [player._id, supporter._id] },
    });
    stored.set(match.id, match.toObject());
    const act = async (action, account, status = 200) => {
      const response = await request("PATCH", "/" + match.id + "/decider", {
        revision: stored.get(match.id).__v, action, playerId: account?.id, scored: false,
      });
      assert.equal(response.status, status);
    };
    await act("extra-time");
    await act("penalties");
    for (const taker of [player, supporter, supporter, player, player]) {
      await act("kick", taker);
      await act("kick", organizer);
      if (stored.get(match.id).shootout.kicks.length === 2) await act("kick", player, 409);
    }
    await act("kick", player, 409);
    await act("kick", supporter);
    await act("undo");
    await act("kick", player, 409);
    await act("kick", supporter);
    await act("kick", organizer);
    await act("kick", supporter);
    await act("kick", organizer);
    await act("kick", supporter, 409);
    await act("kick", player);
  });

  t.mock.method(Membership, "findOneAndUpdate", async ({ user }) => String(user) === organizer.id ? {} : null);
  t.mock.method(Fixture, "deleteOne", async ({ _id }) => stored.delete(String(_id)));
  const cleanup = t.mock.method(Notification, "deleteMany", async () => {});
  assert.equal((await request("DELETE", url, {}, player)).status, 403);
  assert.ok(stored.has(untimed.id));
  assert.equal((await request("DELETE", url, {})).status, 200);
  assert.ok(!stored.has(untimed.id));
  assert.equal(cleanup.mock.callCount(), 1);
  assert.equal(broadcasts.at(-1).name, "fixture:deleted");
});
