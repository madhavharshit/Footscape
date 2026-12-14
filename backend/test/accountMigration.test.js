const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { once } = require("node:events");
const { migratePlayer, migrateRoster, MigrationConflict } = require("../utils/migratePlayer");
const Fixture = require("../models/Fixture");
const User = require("../models/User");
const Membership = require("../models/Membership");
const Notification = require("../models/Notification");
const MergeRequest = require("../models/MergeRequest");
const mail = require("../utils/email");
const { serializeFixture } = require("../utils/fixture");

test("a shared match combines contributions once, keeps the retained vote and removes self-votes", async () => {
  const [old, current, other, community] = Array.from({ length:4 }, () => new User().id);
  const match = new Fixture({
    community, createdBy: old, dateTime: new Date(), title: "Friendly",
    teams: { A: [old, current], B: [other] }, rsvp: [old,current,other], waitlist: [old],
    positions: { [old]:1, [current]:0 }, captains: { A: old },
    stats: [{ player: old, goals: 1 }, { player: current, assists: 2 }],
    events: [{ player: old, type: "goal", team: "A", message: "Goal", elapsedSeconds: 4 }],
    potmWinner: old, potmDecidedAt: new Date(),
    ballots: [{ voter: old, nominee: current }, { voter: current, nominee: other }, { voter: other, nominee: old }],
  });
  migrateRoster(match, old, current);
  await match.validate();
  const result = serializeFixture(match);
  assert.deepEqual(result.teams.A, [current]);
  assert.equal(result.createdBy, current);
  assert.deepEqual(result.waitlistIds, []);
  assert.deepEqual(result.rsvpIds, [current, other]);
  assert.deepEqual(result.positions, { [current]:0 });
  assert.equal(result.captains.A, current);
  assert.deepEqual(result.stats[current], { goals: 1, assists: 2 });
  assert.equal(result.potm.winnerId, current);
  assert.deepEqual(result.potm.counts, { [other]:1, [current]:1 });
  assert.equal(result.events[0].playerId, current);
  assert.throws(() => migrateRoster(match, current, other), MigrationConflict);
});

test("guest assignment is scoped to the guest community and retains the registered member", async t => {
  const community = new User().id;
  const guest = new User({ guestCommunity: community });
  const member = new User();
  const row = new Membership({ user: guest.id, community, nickname: "Ace" });
  const kept = new Membership({ user: member.id, community });
  const query = value => ({ session: async () => value });
  const fixture = new Fixture({ createdBy: member.id, community, dateTime: new Date(), title: "Cup", teams: { A: [guest.id] }, rsvp:[guest.id] });
  t.mock.method(Membership, "find", () => query([row]));
  t.mock.method(Membership, "findOne", () => query(kept));
  t.mock.method(kept, "save", async () => {});
  t.mock.method(row, "deleteOne", async () => {});
  t.mock.method(Fixture, "find", filter => {
    assert.equal(String(filter.community), community);
    return query([fixture]);
  });
  t.mock.method(fixture, "save", async () => fixture.validate());
  t.mock.method(Notification, "deleteMany", async () => {});
  t.mock.method(User, "updateOne", async filter => ({ matchedCount: Number(filter._id === member.id) }));
  t.mock.method(User, "deleteOne", async filter => ({ deletedCount: Number(filter._id === guest.id) }));
  const result = await migratePlayer(guest, member, {});
  assert.deepEqual(result.communities, [community]);
  assert.equal(String(fixture.teams.A[0]), member.id);
  assert.equal(kept.nickname, "Ace");
});

test("two mailbox codes and an explicit, one-time confirmation are required for account migration", async t => {
  process.env.JWT_SECRET = "test-only-key";
  const source = new User({ email: "old@example.com" });
  const target = new User({ email: "new@example.com" });
  const inbox = {};
  let saved, migrations = 0;
  t.mock.method(mail, "emailConfigured", () => true);
  t.mock.method(mail, "sendAuthOtp", async ({ to, code }) => { inbox[to] = code; });
  t.mock.method(User, "findOne", filter => {
    const user = filter.email === source.email ? source : target;
    return Object.assign(Promise.resolve(user), { session: async () => user });
  });
  t.mock.method(User.db, "transaction", async fn => fn({}));
  t.mock.method(MergeRequest, "exists", async () => false);
  t.mock.method(MergeRequest, "deleteMany", async () => {});
  t.mock.method(MergeRequest.prototype, "save", async function () { await this.validate(); saved = this; });
  t.mock.method(MergeRequest, "findOneAndUpdate", async (filter, update) => {
    if (!saved || saved.codes !== filter.codes || String(saved.target) !== filter.target || saved.attempts >= filter.attempts.$lt) return null;
    Object.assign(saved, update.$set);
    saved.codes = undefined;
    return saved;
  });
  t.mock.method(MergeRequest, "updateOne", async () => { saved.attempts++; return { matchedCount: 1 }; });
  t.mock.method(MergeRequest, "findOneAndDelete", async filter => {
    if (!saved || filter.proof !== saved.proof || filter.target !== target.id || filter._id !== saved.id) return null;
    const result = saved;
    saved = null;
    return result;
  });
  const migration = require("../utils/migratePlayer");
  t.mock.method(migration, "migratePlayer", async (a, b) => {
    assert.equal(a.id, source.id);
    assert.equal(b.id, target.id);
    migrations++;
    return { fixtures: [] };
  });
  const app = express();
  app.use(express.json(), (req,res,next) => { req.user = target; next(); }, require("../routes/accountRoutes"));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const post = (step, body) => fetch("http://127.0.0.1:" + server.address().port + "/merge/" + step, {
    method: "POST", headers: { "Content-Type":"application/json" }, body: JSON.stringify(body),
  });
  assert.equal((await post("request", { email: target.email })).status, 400);
  const { id } = await (await post("request", { email: source.email })).json();
  const codes = { id, oldCode: inbox[source.email], newCode: inbox[target.email] };
  assert.ok(id && codes.oldCode && codes.newCode);
  assert.equal((await post("verify", { ...codes, oldCode: "000000" })).status, 400);
  assert.equal(saved.attempts, 1);
  const { proof } = await (await post("verify", codes)).json();
  assert.ok(proof);
  assert.equal((await post("confirm", { id, proof })).status, 400);
  assert.equal((await post("confirm", { id, proof: "wrong", confirm: true })).status, 409);
  assert.equal(migrations, 0);
  const confirm = () => post("confirm", { id, proof, confirm: true });
  assert.equal((await confirm()).status, 200);
  assert.equal((await confirm()).status, 409);
  assert.equal(migrations, 1);
});

test("registered migration transfers community ownership, bookings, venue stats and notifications before deleting the old login", async t => {
  const VenueMatch = require("../models/VenueMatch");
  const Venue = require("../models/Venue");
  const Community = require("../models/Community");
  const AuthOtp = require("../models/AuthOtp");
  const old = new User({ email: "before@example.com" });
  const kept = new User({ email: "after@example.com" });
  const membership = new Membership({ user: old.id, community: new User().id, role: "admin" });
  const match = new VenueMatch({ createdBy: old.id, bookings: [{ user:old.id, status:"confirmed", side:"A", amount:90, paymentId:"existing" }],
    result: { teams: { A:[old.id], B:[] }, stats:[{ player:old.id, goals:2 }] } });
  const session = {};
  const query = value => ({ session: async () => value });
  t.mock.method(Membership, "find", () => query([membership]));
  t.mock.method(Membership, "findOne", () => query(null));
  t.mock.method(membership, "save", async () => {});
  t.mock.method(Fixture, "find", () => query([]));
  t.mock.method(VenueMatch, "find", () => query([match]));
  t.mock.method(match, "save", async () => {});
  for (const [model, field] of [[User,"guestCreatedBy"], [Venue,"createdBy"], [Community,"admin"], [Notification,"user"]]) {
    t.mock.method(model, "updateMany", async (filter, update, options) => {
      assert.equal(filter[field], old.id);
      assert.equal(update.$set[field], kept.id);
      assert.equal(options.session, session);
    });
  }
  for (const model of [AuthOtp, MergeRequest]) t.mock.method(model, "deleteMany", async () => {});
  t.mock.method(User, "updateOne", async () => ({ matchedCount:1 }));
  t.mock.method(User, "deleteOne", async filter => {
    assert.equal(filter._id, old.id);
    assert.equal(Notification.updateMany.mock.callCount(), 1);
    return { deletedCount:1 };
  });
  await migratePlayer(old, kept, session);
  assert.equal(String(membership.user), kept.id);
  assert.equal(membership.role, "admin");
  assert.equal(String(match.createdBy), kept.id);
  assert.equal(String(match.bookings[0].user), kept.id);
  assert.equal(match.bookings[0].paymentId, "existing");
  assert.equal(String(match.result.teams.A[0]), kept.id);
  assert.equal(String(match.result.stats[0].player), kept.id);
  assert.equal(match.result.stats[0].goals, 2);
});
