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
  const peer = makeUser("otheradmin", "admin");
  const lead = makeUser("lead");
  const player = makeUser("player");
  const accounts = [admin, peer, lead, player];
  const community = new Community({ name: "City FC", admin: lead._id, inviteCode: "CITY-1234" });
  const members = new Map([[lead.id, new Membership({ community: community.id, user: lead.id, role: "admin" })]]);
  const users = id => accounts.find(user => user.id === String(id));
  const withSession = value => Object.assign(Promise.resolve(value), { session: async () => value });
  const notifications = [];
  const events = [];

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
  t.mock.method(Community, "findById", () => Object.assign(withSession(community), {
    populate: async () => ({ ...community.toObject(), admin: users(community.admin) }),
  }));
  t.mock.method(Community, "exists", filter => withSession(String(community.admin) === filter.admin));
  t.mock.method(community, "save", async () => community);
  t.mock.method(Membership, "find", filter => ({
    populate: async () => [...members.values()].map(row => ({ ...row.toObject(), user: users(row.user) })),
    select: () => withSession([...members.values()].filter(row => String(row.user) === filter.user)),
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
  t.mock.method(Membership, "deleteMany", async filter => members.delete(filter.user));
  t.mock.method(Fixture, "find", () => withSession([]));
  t.mock.method(AuthOtp, "deleteMany", async () => {});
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
  assert.equal((await request(admin, "DELETE", `/users/${lead.id}`)).status, 409);
  assert.equal((await request(admin, "DELETE", `${detail}/members/${lead.id}`)).status, 400);

  assert.equal((await request(admin, "POST", `${detail}/members`, { identifier: player.email })).status, 201);
  assert.equal((await request(admin, "POST", `${detail}/members`, { identifier: player.email })).status, 409);
  const roster = await request(admin, "GET", detail);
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
});
