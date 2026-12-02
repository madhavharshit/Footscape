const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const User = require("../models/User");
const AuthOtp = require("../models/AuthOtp");
const authRoutes = require("../routes/authRoutes");

test("signup and password reset require single-use email codes", async (t) => {
  process.env.JWT_SECRET = "local-test-key";
  process.env.BREVO_API_KEY = "local-test-provider-key";
  process.env.BREVO_SENDER_EMAIL = "footscape@example.test";
  const inbox = [];
  const realFetch = global.fetch;
  t.mock.method(global, "fetch", (url, options) => {
    if (url !== "https://api.brevo.com/v3/smtp/email") return realFetch(url, options);
    inbox.push(JSON.parse(options.body));
    return Promise.resolve(new Response(null, { status: 201 }));
  });

  const challenges = new Map();
  const users = [];
  const activeChallenge = (query) => [...challenges.values()].find((challenge) =>
    challenge.verificationId === query.verificationId &&
    query.purpose.$in.includes(challenge.purpose) &&
    challenge.attempts < query.attempts.$lt &&
    challenge.expiresAt > query.expiresAt.$gt &&
    (!query.user || challenge.user) &&
    (!query.codeHash || challenge.codeHash === query.codeHash));
  const userByCredentials = (query) => users.find(user =>
    query.email ? query.email === user.email : query.$or.some(match =>
      user.email === match.email || user.username === match.username));

  t.mock.method(AuthOtp, "updateOne", async (query, update) => {
    const previous = challenges.get(query._id);
    if (previous?.updatedAt > query.updatedAt.$lte) throw Object.assign(new Error("Duplicate ID"), { code: 11000 });
    challenges.set(query._id, { ...update.$set, key: query._id, updatedAt: new Date() });
  });
  t.mock.method(AuthOtp, "findOneAndDelete", query => ({
    select() {
      const challenge = activeChallenge(query);
      if (challenge) challenges.delete(challenge.key);
      return challenge;
    },
  }));
  t.mock.method(AuthOtp, "findOneAndUpdate", async (query, update) => {
    const challenge = activeChallenge(query);
    if (challenge) challenge.attempts += update.$inc.attempts;
    return challenge;
  });
  t.mock.method(User, "exists", async query => userByCredentials(query));
  t.mock.method(User, "findOne", query => {
    const user = userByCredentials(query);
    return query.email ? Promise.resolve(user) : { select: () => user };
  });
  t.mock.method(User, "create", async data => {
    const user = new User(data);
    users.push(user);
    return user;
  });
  t.mock.method(User, "findById", async id => users.find(user => user.id === String(id)));
  t.mock.method(User, "updateOne", async (query, mutation) => {
    const user = users.find(account => account.id === String(query._id));
    if (!user || user.sessionVersion !== (query.sessionVersion ?? 0)) return { modifiedCount: 0 };
    user.passwordHash = mutation.$set.passwordHash;
    user.sessionVersion += mutation.$inc.sessionVersion;
    return { modifiedCount: 1 };
  });

  const app = express();
  app.use(express.json(), authRoutes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");

  const request = async (path, body, token) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  const codeFromInbox = () => inbox.at(-1).textContent.match(/\b\d{6}\b/)[0];
  const original = { name: "Test Player", email: "player@example.test", password: "starting-password" };
  const signup = await request("/signup", original);
  assert.equal(signup.status, 202);
  assert.equal(signup.body.token, undefined);
  assert.equal(users.length, 0);
  assert.equal((await request("/signup/request", original)).status, 429);

  const verify = { verificationId: signup.body.verificationId, code: codeFromInbox() };
  const incorrect = verify.code === "000000" ? "000001" : "000000";
  assert.equal((await request("/verify-otp", { ...verify, code: incorrect })).status, 401);
  const signups = await Promise.all([request("/verify-otp", verify), request("/verify-otp", verify)]);
  assert.deepEqual(signups.map(result => result.status).sort(), [201, 400]);
  const { token } = signups.find(result => result.status === 201).body;
  assert.equal((await request("/me", null, token)).status, 200);

  const unknown = await request("/password/reset/request", { email: "unknown@example.test" });
  assert.equal(unknown.status, 202);
  assert.deepEqual(Object.keys(unknown.body), Object.keys(signup.body));
  assert.equal(inbox.length, 1);

  const reset = await request("/password/reset/request", { email: original.email });
  assert.equal(reset.status, 202);
  assert.equal(inbox.length, 2);
  const password = "replacement-password";
  const confirm = { verificationId: reset.body.verificationId, code: codeFromInbox(), password };
  assert.equal((await request("/verify-otp", confirm)).status, 400);
  assert.equal((await request("/password/reset/confirm", confirm)).status, 200);
  assert.equal((await request("/password/reset/confirm", confirm)).status, 400);
  assert.equal((await request("/me", null, token)).status, 401);
  assert.equal((await request("/login", original)).status, 401);
  assert.equal((await request("/login", { ...original, password })).status, 200);
});
