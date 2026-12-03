const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const Notification = require("../models/Notification");
const communityRoutes = require("../routes/communityRoutes");
const adminRoutes = require("../routes/adminRoutes");
const { validateCommunityName } = require("../utils/communityName");

test("community name moderation handles obfuscation and allows ordinary club names", () => {
  for (const name of ["FC F*ck You", "ＦＵＣＫ FC", "FC Chutiya", "FC Idiots"]) {
    assert.match(validateCommunityName(name).error, /respectful/);
  }
  for (const name of ["Arsenal Supporters", "Scunthorpe United", "Pass Masters", "फुटबॉल क्लब"]) {
    assert.deepEqual(validateCommunityName(name), { name });
  }
  assert.deepEqual(validateCommunityName("  Delhi   FC "), { name: "Delhi FC" });
  for (const name of [undefined, 123, " ", "\u200B", "⚽", "a".repeat(101)]) {
    assert.ok(validateCommunityName(name).error);
  }
});

test("both community creation and admin renaming reject an abusive name before saving", async (t) => {
  process.env.JWT_SECRET = "moderation-test-key";
  const admin = new User({ name: "Test Admin", email: "admin@example.test", globalRole: "admin" });
  t.mock.method(User, "findById", async () => admin);
  t.mock.method(Membership, "create", async () => undefined);
  t.mock.method(Community.db, "transaction", async callback => callback({ test: true }));
  t.mock.method(Notification, "create", async data => new Notification(data));
  const creations = [];
  const updates = [];
  t.mock.method(Community, "create", async ([data]) => {
    const saved = new Community(data);
    await saved.validate();
    creations.push(saved);
    return [saved];
  });
  t.mock.method(Community, "findByIdAndUpdate", (id, data) => ({
    async populate() {
      updates.push({ id, ...data });
      return { _id: id, ...data, inviteCode: "TEST-1234", admin };
    },
  }));
  const app = express();
  app.use(express.json());
  app.use("/communities", communityRoutes);
  app.use("/admin", adminRoutes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const token = jwt.sign({ userId: admin.id }, process.env.JWT_SECRET);

  const write = (method, path, name) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name }),
  });
  const renamePath = `/admin/communities/${admin.id}`;
  for (const [method, path] of [["POST", "/communities"], ["PATCH", renamePath]]) {
    const response = await write(method, path, "FC F*ck You");
    assert.equal(response.status, 400);
    assert.match((await response.json()).message, /respectful/);
  }
  assert.equal(creations.length, 0);
  assert.equal(updates.length, 0);
  assert.equal((await write("POST", "/communities", "Delhi United")).status, 201);
  assert.equal((await write("PATCH", renamePath, "Delhi City")).status, 200);
  assert.equal(creations[0].name, "Delhi United");
  assert.equal(updates[0].name, "Delhi City");
});
