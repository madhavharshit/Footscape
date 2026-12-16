const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const User = require("../models/User");
const Fixture = require("../models/Fixture");
const Notification = require("../models/Notification");
const router = require("../routes/communityRoutes");
const { communityRole, assignableRoles } = require("../utils/communityRoles.mjs");

test("ownership is derived, never assignable as a membership role", async () => {
  const user = new User()._id;
  const community = new Community()._id;
  assert.equal(communityRole(user, String(user), "admin"), "host");
  assert.deepEqual(assignableRoles("admin", "host"), []);
  assert.deepEqual(assignableRoles("admin", "member"), ["member", "moderator"]);
  assert.deepEqual(assignableRoles("moderator", "member"), []);
  await new Membership({ user, community, role: "moderator" }).validate();
  await assert.rejects(new Membership({ user, community, role: "host" }).validate(), /role/);
});

test("authenticated community management checks the current role, target and community on every request", async t => {
  process.env.JWT_SECRET = "role-test";
  const accounts = ["owner", "admin", "mod", "player", "guest", "outsider"].map(name => new User({ name }));
  const [owner, admin, mod, player, guest, outsider] = accounts;
  const club = new Community({ name: "First", admin: owner.id, inviteCode: "F-1234" });
  const other = new Community({ name: "Second", admin: outsider.id });
  guest.guestCommunity = club.id;
  const roles = new Map([[owner.id, "admin"], [admin.id, "admin"], [mod.id, "moderator"],
    [player.id, "member"], [guest.id, "member"]]);
  const events = [];
  const session = {};
  t.mock.method(User, "findById", async id => accounts.find(account => account.id === id));
  t.mock.method(User, "exists", filter => ({ session: async () => {
    assert.equal(filter.guestCommunity, null);
    return String(filter._id) !== guest.id;
  } }));
  t.mock.method(Community.db, "transaction", async callback => callback(session));
  t.mock.method(Community, "findOneAndUpdate", async filter => filter._id === club.id ? club : other);
  t.mock.method(club, "save", async () => club);
  t.mock.method(Membership, "findOne", async ({ community, user }, _, options) => {
    assert.equal(options.session, session);
    const id = String(user).toLowerCase();
    if (community === other.id) return id === outsider.id ? { role: "admin", user } : null;
    if (community !== club.id || !roles.has(id)) return null;
    const row = new Membership({ user, community, role: roles.get(id) });
    row.save = async () => { await row.validate(); roles.set(id, row.role); };
    row.deleteOne = async () => roles.delete(id);
    return row;
  });
  const cleanup = t.mock.method(Fixture, "find", () => ({ session: async () => [] }));
  t.mock.method(Notification, "create", async data => new Notification(data));
  const app = express();
  app.set("io", {
    in: room => ({ socketsLeave: group => events.push([room, "leave", group]) }),
    to: room => ({ emit: (event, data) => events.push([room, event, data]) }),
  });
  app.use(express.json(), router);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const request = async (actor, path, body, community = club) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/${community.id}${path}`, {
      method: body ? "PATCH" : "DELETE",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${jwt.sign({ userId: actor.id }, process.env.JWT_SECRET)}` },
      body: JSON.stringify(body),
    });
    return response.status;
  };
  const change = (actor, target, role, community) => request(actor, `/members/${target.id}/role`, { role }, community);
  const remove = (actor, target) => request(actor, "/members/" + target.id);
  const nickname = (actor, target) => request(actor, `/members/${target.id}/nickname`, { nickname: "Keeper" });

  for (const actor of [owner, admin, mod, player, outsider]) {
    assert.equal(await change(actor, owner, "member"), 403);
    assert.equal(await remove(actor, owner), 403);
  }
  assert.equal(await request(admin, "/members/" + owner.id.toUpperCase()), 403);
  assert.equal(await change(owner, guest, "admin"), 400);
  assert.equal(await change(owner, player, "host"), 400);
  assert.equal(await change(owner, outsider, "admin"), 404);
  assert.equal(await change(owner, player, "admin", other), 403);
  assert.equal(await change(player, player, "admin"), 403);
  assert.equal(await change(admin, mod, "admin"), 403);
  assert.equal(await change(admin, admin, "member"), 403);
  assert.equal(await nickname(admin, owner), 403);
  assert.equal(await change(mod, player, "moderator"), 403);
  assert.equal(await nickname(mod, admin), 403);
  assert.equal(await remove(mod, admin), 403);
  assert.equal(await request(mod, "", { name: "Forbidden" }), 403);
  assert.equal(events.length, 0);

  assert.equal(await request(admin, "", { name: "United", admin: player.id }), 200);
  assert.equal(club.name, "United");
  assert.equal(String(club.admin), owner.id);
  assert.equal(await change(owner, player, "admin"), 200);
  assert.equal(roles.get(player.id), "admin");
  assert.equal(await remove(admin, player), 403);
  assert.equal(await change(admin, player, "member"), 403);
  assert.equal(await change(owner, player, "moderator"), 200);
  assert.equal(await remove(mod, player), 403);
  assert.equal(await change(admin, player, "member"), 200);
  assert.equal(await change(admin, player, "moderator"), 200);
  assert.equal(await change(owner, player, "member"), 200);
  assert.equal(await nickname(mod, player), 200);
  assert.equal(await remove(mod, player), 200);
  assert.equal(roles.has(player.id), false);
  assert.equal(cleanup.mock.callCount(), 1);
  assert.ok(events.some(([room, event]) => room === "user:" + player.id && event === "leave"));
  assert.ok(events.some(([room, event]) => room === "community:" + club.id && event === "community:members-updated"));
});
