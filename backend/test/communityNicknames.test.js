const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const routes = require("../routes/communityRoutes");

test("only a matching community admin can edit nicknames and register a guest without a fixture", async t => {
  process.env.JWT_SECRET = "nickname-test-secret";
  const admin = new User({ name: "Captain", email: "captain@example.test" });
  const player = new User({ name: "Sidd", email: "sidd@example.test" });
  const otherAdmin = new User({ name: "Other captain", email: "other@example.test" });
  const first = new Community({ name: "First", inviteCode: "FIRST", admin: admin._id });
  const second = new Community({ name: "Second", inviteCode: "SECOND", admin: otherAdmin._id });
  const club = id => [first, second].find(item => item.id === String(id));
  const roster = new Map([[first.id, { role: "member", user: player }], [second.id, { role: "member", user: player, nickname: "Keeper" }]]);
  t.mock.method(User, "findById", async id => [admin, player, otherAdmin].find(user => user.id === id));
  t.mock.method(Community.db, "transaction", async action => action({}));
  t.mock.method(Community, "findOneAndUpdate", async ({ _id }) => club(_id));
  t.mock.method(Community, "findById", id => ({ populate: async () => club(id) }));
  t.mock.method(Membership, "exists", ({ community, user, role }) => ({
    session: async () => role === "admin" && String(club(community)?.admin) === String(user),
  }));
  t.mock.method(Membership, "findOne", async ({ community, user }) =>
    String(user) === player.id ? roster.get(community) : null);
  t.mock.method(Membership, "find", ({ community }) => ({
    populate: async () => [roster.get(String(community))],
  }));
  t.mock.method(Membership, "updateOne", async ({ community, user }, update) => {
    if (String(user) !== player.id || !roster.has(community)) return { matchedCount: 0 };
    const row = roster.get(community);
    if (update.$unset) delete row.nickname;
    else row.nickname = update.$set.nickname;
    return { matchedCount: 1 };
  });
  const events = [];
  const app = express();
  app.set("io", { to: room => ({ emit: event => events.push([room, event]) }) });
  app.use(express.json(), routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const request = (viewer, path, body, method) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method: method || (body === undefined ? "GET" : "PATCH"),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${jwt.sign({ userId: viewer.id }, process.env.JWT_SECRET)}` },
    body: JSON.stringify(body),
  });
  const endpoint = `/${first.id}/members/${player.id}/nickname`;
  assert.equal((await request(player, endpoint, { nickname: "Lion" })).status, 403);
  assert.equal((await request(otherAdmin, endpoint, { nickname: "Lion" })).status, 403);
  assert.equal((await request(admin, endpoint, { nickname: "FC Chutiya" })).status, 400);
  assert.equal((await request(admin, endpoint, { nickname: "a".repeat(33) })).status, 400);
  assert.equal((await request(admin, `/${first.id}/members/${otherAdmin.id}/nickname`, { nickname: "Lion" })).status, 404);
  const updated = await request(admin, endpoint, { nickname: "  Lion  " });
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), { nickname: "Lion" });
  assert.equal((await (await request(player, `/${first.id}`)).json()).members[0].nickname, "Lion");
  assert.equal((await (await request(player, `/${second.id}`)).json()).members[0].nickname, "Keeper");
  assert.equal((await request(admin, endpoint, { nickname: "  " })).status, 200);
  assert.equal((await (await request(player, `/${first.id}`)).json()).members[0].nickname, "");
  assert.deepEqual(events, Array.from({ length: 2 }, () => [`community:${first.id}`, "community:members-updated"]));

  let saved;
  t.mock.method(User.prototype, "save", async function ({ session }) {
    assert.ok(session);
    await this.validate();
    saved = this;
  });
  const join = t.mock.method(Membership, "create", async ([row], { session }) => {
    assert.ok(session);
    assert.equal(String(row.community), first.id);
    assert.equal(String(row.user), saved.id);
  });
  const add = (user, name) => request(user, "/" + first.id + "/guests", { name }, "POST");
  assert.equal((await add(otherAdmin, "Other")).status, 403);
  assert.equal((await add(player, "Other")).status, 403);
  for (const name of ["   ", {}, "x".repeat(81)]) assert.equal((await add(admin, name)).status, 400);
  const response = await add(admin, "  Aryan    Rai  ");
  assert.equal(response.status, 201);
  assert.equal(join.mock.callCount(), 1);
  const { guest } = await response.json();
  assert.equal(guest.id, saved.id);
  assert.equal(guest.name, "Aryan Rai");
  assert.equal(guest.isGuest, true);
  assert.equal(guest.guestCreatedBy, admin.id);
  assert.equal(guest.isAdmin, false);
  assert.equal(guest.email, undefined);
  assert.deepEqual(events.at(-1), ["community:" + first.id, "community:members-updated"]);
});
