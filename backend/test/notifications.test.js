const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Notification = require("../models/Notification");
const notifications = require("../routes/notificationRoutes");

test("clearing notifications keeps the three newest for the signed-in user, including timestamp ties", async t => {
  process.env.JWT_SECRET = "notification-test-key";
  const viewer = new User({ name: "Viewer" });
  const other = new User({ name: "Other" });
  const messages = [0, 1, 2, 2, 3].map(offset => new Notification({
    user: viewer._id, title: "Match update", createdAt: new Date(1000 + offset), readAt: offset === 3 ? new Date() : null,
  }));
  const otherNotice = new Notification({ user: other._id, createdAt: new Date(1000) });
  const records = [...messages, otherNotice];
  const retained = [messages[4].id, messages[3].id, messages[2].id];
  const inbox = filter => records.filter(item => String(item.user) === String(filter.user) && !item.dismissedAt)
    .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
  const newestFirst = { createdAt: -1, _id: -1 };
  t.mock.method(User, "findById", async id => id === viewer.id ? viewer : other);
  t.mock.method(Notification, "find", filter => ({
    sort: order => {
      assert.deepEqual(order, newestFirst);
      assert.equal(filter.dismissedAt, null);
      return { limit: async limit => inbox(filter).slice(0, limit) };
    },
  }));
  t.mock.method(Notification, "findOne", filter => ({
    sort: order => {
      assert.deepEqual(order, newestFirst);
      assert.equal(filter.dismissedAt, null);
      return { skip: count => ({ select: async () => inbox(filter)[count] }) };
    },
  }));
  t.mock.method(Notification, "updateMany", async (filter, update) => {
    assert.equal(filter.dismissedAt, null);
    const [older, tied] = filter.$or;
    for (const item of inbox(filter)) {
      if (item.createdAt < older.createdAt.$lt || (+item.createdAt === +tied.createdAt && item.id < String(tied._id.$lt))) {
        item.dismissedAt = update.dismissedAt;
      }
    }
  });
  const events = [];
  const app = express();
  app.set("io", { to: room => ({ emit: (name, data) => events.push({ room, name, data }) }) });
  app.use(notifications);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const request = (path, method = "GET", user = viewer) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method, headers: { Authorization: `Bearer ${jwt.sign({ userId: user.id }, process.env.JWT_SECRET)}` },
  });

  const response = await request("/clear-older", "PATCH");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).keepFrom.id, messages[2].id);
  assert.equal(events[0].room, `user:${viewer.id}`);
  assert.equal(events[0].name, "notifications:cleared");
  const visible = (await (await request("/")).json()).notifications;
  assert.deepEqual(visible.map(item => item.id), retained);
  assert.deepEqual(visible.map(item => item.read), [true, false, false]);
  assert.ok(messages[0].dismissedAt && messages[1].dismissedAt);
  assert.equal(otherNotice.dismissedAt, null);
  assert.deepEqual(await (await request("/clear-older", "PATCH", other)).json(), { keepFrom: null });
});

test("read receipts and bulk read refreshes only reach the signed-in user's devices", async t => {
  process.env.JWT_SECRET = "notification-test-key";
  const user = new User({ name: "Player" });
  const item = new Notification({ user: user._id, title: "Full time", type: "fixture-completed", message: "Turf match", createdAt: new Date() });
  t.mock.method(User, "findById", async () => user);
  t.mock.method(Notification, "findOneAndUpdate", async (filter, update) => {
    assert.equal(String(filter.user), user.id);
    assert.equal(filter.dismissedAt, null);
    if (filter._id !== item.id) return null;
    item.readAt = update.readAt;
    return item;
  });
  t.mock.method(Notification, "updateMany", async filter => {
    assert.equal(String(filter.user), user.id);
    assert.equal(filter.readAt, null);
    assert.equal(filter.dismissedAt, null);
  });
  const events = [];
  const app = express();
  app.set("io", { to: room => ({ emit: (name, data) => events.push({ room, name, data }) }) });
  app.use(notifications);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const patch = path => fetch(`http://127.0.0.1:${server.address().port}/${path}`, {
    method: "PATCH", headers: { Authorization: `Bearer ${jwt.sign({ userId: user.id }, process.env.JWT_SECRET)}` },
  });
  assert.equal((await patch("a".repeat(24) + "/read")).status, 404);
  assert.equal(events.length, 0);
  assert.equal((await patch(item.id + "/read")).status, 200);
  assert.equal((await patch("read-all")).status, 200);
  assert.deepEqual(events.map(e => e.name), ["notification:read", "notifications:read-all"]);
  assert.ok(events.every(e => e.room === "user:" + user.id));
  assert.equal(events[0].data.read, true);
  assert.equal(events[0].data.id, item.id);
});
