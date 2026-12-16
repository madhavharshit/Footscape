const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const Fixture = require("../models/Fixture");
const AuthOtp = require("../models/AuthOtp");
const Notification = require("../models/Notification");
const adminRoutes = require("../routes/adminRoutes");

test("admin actions protect admins and leads, update membership, revoke accounts and notify affected users", async (t) => {
  process.env.JWT_SECRET = "admin-test-key";
  const makeUser = (name, globalRole = "member") => new User({ name, email: `${name}@example.test`, username: `@${name}`, globalRole });
  const admin = makeUser("organizer", "admin");
  const master = makeUser("owner", "master_admin");
  const peer = makeUser("otheradmin", "admin");
  const lead = makeUser("lead");
  const player = makeUser("player");
  const accounts = [admin, master, peer, lead, player];
  const community = new Community({ name: "City FC", admin: lead._id, inviteCode: "CITY-1234" });
  const members = new Map([[lead.id, new Membership({ community: community.id, user: lead.id, role: "admin" })]]);
  const users = id => accounts.find(user => user.id === String(id));
  const withSession = value => Object.assign(Promise.resolve(value), { session: async () => value });
  const notifications = [];
  const events = [];
  const fixtures = [new Fixture({ community: community.id }), new Fixture()];
  let communityExists = true;

  t.mock.method(User.db, "transaction", async callback => callback({ test: true }));
  t.mock.method(User, "findById", id => withSession(users(id)));
  t.mock.method(User, "findOneAndUpdate", async (query, update) => {
    const user = query._id ? users(query._id) : accounts.find(item => query.$or.some(filter =>
      item.email === filter.email || item.username === filter.username));
    if (!user || user.deletedAt) return null;
    if (update.$set) Object.assign(user, update.$set);
    return user;
  });
  t.mock.method(User, "updateOne", async (filter, update) => {
    const user = users(filter._id);
    Object.assign(user, update.$set);
    user.sessionVersion += update.$inc.sessionVersion;
  });
  t.mock.method(Community, "findById", () => Object.assign(withSession(communityExists ? community : null), {
    populate: async () => communityExists ? { ...community.toObject(), admin: users(community.admin) } : null,
  }));
  t.mock.method(Community, "findOneAndUpdate", async () => communityExists ? community : null);
  t.mock.method(Community, "find", filter => ({
    select: () => withSession(communityExists && String(community.admin) === filter.admin ? [community] : []),
  }));
  t.mock.method(Community, "findOneAndDelete", async () => {
    if (!communityExists) return null;
    communityExists = false;
    return community;
  });
  t.mock.method(community, "save", async () => community);
  t.mock.method(Membership, "find", filter => ({
    populate: async () => [...members.values()].map(row => ({ ...row.toObject(), user: users(row.user) })),
    select: () => withSession([...members.values()].filter(row => filter.community
      ? String(row.community) === String(filter.community) : String(row.user) === filter.user)),
  }));
  t.mock.method(Membership, "findOne", filter => withSession(members.get(filter.user)));
  t.mock.method(Membership, "updateOne", async (filter, update) => {
    const row = filter._id ? [...members.values()].find(member => member.id === filter._id) : members.get(filter.user);
    if (row) {
      if (update.$set) row.role = update.$set.role;
      return { upsertedCount: 0 };
    }
    members.set(filter.user, new Membership({ ...filter, ...update.$setOnInsert }));
    return { upsertedCount: 1 };
  });
  t.mock.method(Membership, "findOneAndDelete", filter => ({
    populate: async () => {
      if (!members.delete(filter.user)) return null;
      return { user: users(filter.user) };
    },
  }));
  t.mock.method(Membership, "deleteMany", async filter => {
    for (const [userId, member] of members) {
      if (userId === filter.user || String(member.community) === String(filter.community)) members.delete(userId);
    }
  });
  t.mock.method(Fixture, "find", () => withSession([]));
  t.mock.method(Fixture, "deleteMany", async filter => {
    for (let i = fixtures.length - 1; i >= 0; i -= 1) {
      if (String(fixtures[i].community) === String(filter.community)) fixtures.splice(i, 1);
    }
  });
  const deleteGuests = t.mock.method(User, "deleteMany", async filter => {
    assert.deepEqual(Object.keys(filter), ["guestCommunity"]);
    assert.equal(String(filter.guestCommunity), community.id);
  });
  t.mock.method(AuthOtp, "deleteMany", async () => {});
  t.mock.method(Notification, "deleteMany", async filter => {
    for (let i = notifications.length - 1; i >= 0; i -= 1) {
      if (String(notifications[i].community) === String(filter.community)) notifications.splice(i, 1);
    }
  });
  t.mock.method(Notification, "create", async data => {
    const saved = new Notification(data);
    await saved.validate();
    notifications.push(saved);
    return saved;
  });

  const app = express();
  app.set("io", {
    to: room => ({ emit: (event, data) => events.push({ room, event, data }) }),
    in: room => ({
      socketsJoin: () => {},
      socketsLeave: data => events.push({ room, event: "leave", data }),
      disconnectSockets: () => events.push({ room, event: "disconnect" }),
    }),
  });
  app.use(express.json(), adminRoutes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");

  const token = account => jwt.sign({ userId: account.id, sessionVersion: account.sessionVersion }, process.env.JWT_SECRET);
  const request = async (account, method, path, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { Authorization: `Bearer ${typeof account === "string" ? account : token(account)}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  const detail = `/communities/${community.id}`;
  const person = `/users/${player.id}`;
  const playerToken = token(player);
  assert.equal((await request(player, "GET", detail)).status, 403);
  assert.equal((await request(admin, "PATCH", `/users/${peer.id}/role`, { role: "member" })).status, 403);
  assert.equal((await request(admin, "DELETE", `/users/${admin.id}`)).status, 400);
  const blocked = await request(admin, "DELETE", `/users/${lead.id}`);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, "COMMUNITY_LEAD");
  assert.deepEqual(blocked.body.details.communities, [{ id: community.id, name: community.name }]);
  assert.equal((await request(admin, "DELETE", `${detail}/members/${lead.id}`)).status, 400);
  assert.equal((await request(admin, "DELETE", `${detail}/members/${lead.id.toUpperCase()}`)).status, 400);

  assert.equal((await request(admin, "POST", `${detail}/members`, { identifier: player.email })).status, 201);
  assert.equal((await request(admin, "POST", `${detail}/members`, { identifier: player.email })).status, 409);
  const roster = await request(admin, "GET", detail);
  assert.equal(roster.body.canDeleteCommunity, false);
  assert.equal((await request(master, "GET", detail)).body.canDeleteCommunity, true);
  assert.deepEqual(roster.body.members.map(member => [member.name, member.isLead]), [["lead", true], ["player", false]]);
  assert.ok(notifications.some(item => String(item.user) === player.id && item.title === "Added to a community"));

  assert.equal((await request(admin, "PATCH", detail + "/lead", { userId: player.id })).status, 200);
  assert.equal(members.get(player.id).role, "admin");
  assert.equal(members.get(lead.id).role, "member");
  assert.equal((await request(admin, "DELETE", `${detail}/members/${lead.id}`)).status, 200);
  assert.ok(!members.has(lead.id));
  assert.ok(events.some(item => item.room === `user:${lead.id}` && item.event === "leave"));

  const role = await request(admin, "PATCH", person + "/role", { role: "partner" });
  assert.equal(role.body.user.globalRole, "partner");
  assert.ok(events.some(item => item.room === `user:${player.id}` && item.event === "account:role-updated"));
  assert.equal((await request(admin, "POST", `${detail}/members`, { identifier: lead.username })).status, 201);
  assert.equal((await request(admin, "PATCH", detail + "/lead", { userId: lead.id })).status, 200);
  assert.equal((await request(admin, "DELETE", person)).status, 200);
  assert.ok(player.deletedAt);
  assert.equal(player.name, "Former player");
  assert.ok(!members.has(player.id));
  assert.equal((await request(playerToken, "GET", detail)).status, 401);
  assert.ok(events.some(item => item.room === `user:${player.id}` && item.event === "disconnect"));
  assert.ok(events.some(item => item.room === "admin:workspace" && item.event === "admin:changed"));
  assert.ok(notifications.some(item => String(item.user) === admin.id && item.title === "User account deleted"));

  assert.equal((await request(admin, "POST", `${detail}/members`, { identifier: peer.email })).status, 201);
  const leadToken = token(lead);
  const peerToken = token(peer);
  assert.equal((await request(admin, "DELETE", detail)).status, 403);
  assert.equal((await request(master, "GET", detail)).body.members.length, 2);
  assert.equal((await request(master, "DELETE", detail)).status, 200);
  assert.equal((await request(master, "DELETE", detail)).status, 404);
  assert.equal(deleteGuests.mock.callCount(), 1);
  assert.equal((await request(master, "GET", detail)).status, 404);
  assert.equal(members.size, 0);
  assert.equal(fixtures.length, 1);
  assert.ok(!notifications.some(item => String(item.community) === community.id));
  assert.ok(notifications.some(item => String(item.user) === lead.id && item.title === "Community deleted"));
  assert.ok(notifications.some(item => String(item.user) === peer.id && item.title === "Community deleted"));
  assert.equal((await request(leadToken, "GET", detail)).status, 403);
  assert.equal((await request(peerToken, "GET", detail)).status, 404);
  assert.equal(lead.name, "lead");
  assert.equal(peer.globalRole, "admin");
  assert.ok(events.some(item => item.room === `community:${community.id}` && item.event === "leave"));
  assert.ok(events.some(item => item.event === "account:communities-updated" && item.data.deleted &&
    item.room.includes(`user:${lead.id}`) && item.room.includes(`user:${peer.id}`)));
});
