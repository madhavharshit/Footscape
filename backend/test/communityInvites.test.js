const assert = require("node:assert/strict");
const { test } = require("node:test");
const { once } = require("node:events");
const express = require("express");
const jwt = require("jsonwebtoken");
const { Types } = require("mongoose");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const User = require("../models/User");
const routes = require("../routes/communityRoutes");

test("invite links preview only the matching community and require authentication to join", async t => {
  process.env.JWT_SECRET = "invite-test-secret";
  const user = new User({ name: "Player", email: "player@example.test" });
  const community = new Community({ name: "City FC", inviteCode: "CIT-1234", admin: user._id });
  const match = filter => filter.inviteCode === community.inviteCode &&
    (filter._id === undefined || filter._id === community.id) ? community : null;
  t.mock.method(Community, "findOne", filter => ({
    select(fields) {
      assert.equal(fields, "name");
      return { lean: async () => match(filter) };
    },
  }));
  t.mock.method(Community, "findOneAndUpdate", async filter => match(filter));
  t.mock.method(Community.db, "transaction", async callback => callback({}));
  t.mock.method(User, "findById", async id => id === user.id ? user : null);
  const join = t.mock.method(Membership, "findOneAndUpdate", async () => ({ role: "member" }));

  const app = express();
  app.use(express.json(), routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET);
  const post = (path, body, auth = false) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(auth && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
  const invite = { communityId: community.id, inviteCode: " cit-1234 " };
  const wrongCommunity = { ...invite, communityId: new Types.ObjectId().toString() };
  const preview = await post("/invite-preview", invite);
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get("cache-control"), "no-store");
  assert.deepEqual(await preview.json(), { name: "City FC" });
  assert.equal((await post("/invite-preview", wrongCommunity)).status, 404);
  assert.equal((await post("/join", invite)).status, 401);
  assert.equal((await post("/join", wrongCommunity, true)).status, 404);
  assert.equal(join.mock.callCount(), 0);
  assert.equal((await post("/join", invite, true)).status, 200);
  assert.equal((await post("/join", { inviteCode: invite.inviteCode }, true)).status, 200);
  assert.equal((await post("/join", { inviteCode: "cit1234" }, true)).status, 200);
  assert.equal((await post("/join", { inviteCode: " CIT 1234 " }, true)).status, 200);
  assert.equal((await post("/join", { inviteCode: "CIT123" }, true)).status, 404);
  assert.equal(join.mock.callCount(), 4);
});
