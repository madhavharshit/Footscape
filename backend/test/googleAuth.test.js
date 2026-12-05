const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const { OAuth2Client } = require("google-auth-library");
const GoogleChallenge = require("../models/GoogleChallenge");
const User = require("../models/User");
const routes = require("../routes/authRoutes");

test("Google creates verified Workspace accounts and binds each session to a single-use challenge", async t => {
  process.env.JWT_SECRET = "google-test-secret";
  delete process.env.GOOGLE_CLIENT_ID;
  const users = [new User({ name: "Existing", email: "existing@thapar.edu", username: "@existing", passwordHash: "legacy" })];
  const challenges = new Map();
  t.mock.method(GoogleChallenge, "create", async record => challenges.set(record._id, record));
  t.mock.method(GoogleChallenge, "findOneAndDelete", async ({ _id, expiresAt }) => {
    const record = challenges.get(_id);
    if (!record || record.expiresAt <= expiresAt.$gt) return null;
    challenges.delete(_id);
    return record;
  });
  t.mock.method(User, "findOne", ({ googleSubject }) => {
    const account = users.find(user => user.googleSubject && user.googleSubject === googleSubject);
    return Object.assign(Promise.resolve(account || null), { select: async () => null });
  });
  t.mock.method(User, "findById", async id => users.find(user => user.id === id) ?? null);
  t.mock.method(User, "exists", async ({ email }) => users.some(user => user.email === email));
  t.mock.method(User, "create", async data => {
    const user = new User(data);
    await user.validate();
    users.push(user);
    return user;
  });
  let payload;
  t.mock.method(OAuth2Client.prototype, "verifyIdToken", async ({ idToken, audience }) => {
    assert.equal(audience, process.env.GOOGLE_CLIENT_ID);
    if (idToken !== "signed-by-google") throw new Error("Bad signature");
    return { getPayload: () => payload };
  });

  const app = express();
  app.use(express.json(), routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const post = (path, body) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  assert.equal((await post("/google/challenge")).status, 204);
  process.env.GOOGLE_CLIENT_ID = "client.apps.googleusercontent.com";

  const challenge = async changes => {
    const response = await post("/google/challenge");
    const settings = await response.json();
    assert.equal(settings.clientId, process.env.GOOGLE_CLIENT_ID);
    assert.equal(settings.expiresInMs, 10 * 60 * 1000);
    payload = { sub: "thapar-student-1", email: "student@thapar.edu", email_verified: true, hd: "thapar.edu",
      name: "Thapar Student", nonce: settings.nonce, ...changes };
    return { credential: "signed-by-google", nonce: settings.nonce };
  };
  const first = await challenge();
  assert.equal((await post("/google", { ...first, credential: "invalid" })).status, 401);
  assert.equal((await post("/google", { ...first, nonce: "b".repeat(43) })).status, 401);
  const created = await post("/google", first);
  assert.equal(created.status, 201);
  const account = await created.json();
  assert.equal(account.isNewUser, true);
  assert.equal(account.user.email, "student@thapar.edu");
  assert.equal(account.user.googleSubject, undefined);
  assert.ok(users.at(-1).emailVerifiedAt);
  assert.ok(!users.at(-1).passwordHash);
  assert.equal((await post("/google", first)).status, 401);
  const expired = await challenge();
  [...challenges.values()].at(-1).expiresAt = new Date(0);
  assert.equal((await post("/google", expired)).status, 401);
  const returning = await post("/google", await challenge());
  assert.equal(returning.status, 200);
  const session = await returning.json();
  assert.equal(session.isNewUser, false);
  assert.equal(session.user.id, account.user.id);
  assert.equal(users.length, 2);
  const me = await fetch(`http://127.0.0.1:${server.address().port}/me`, {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.id, account.user.id);
  assert.equal((await post("/google", await challenge({ sub: "different-person" }))).status, 409);
  assert.equal((await post("/google", await challenge({ sub: "existing", email: "existing@thapar.edu" }))).status, 409);
  assert.equal((await post("/google", await challenge({ hd: undefined }))).status, 403);
  assert.equal((await post("/google", await challenge({ hd: "another.edu" }))).status, 403);
  assert.equal((await post("/google", await challenge({ email_verified: false }))).status, 403);
  assert.equal((await post("/google", await challenge({ email: "different@thapar.edu" }))).status, 403);
});
