const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const User = require("../models/User");
const AuthOtp = require("../models/AuthOtp");

async function setup(t) {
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
    (!query.user || (query.user.$ne === null ? challenge.user : String(query.user) === String(challenge.user))) &&
    (!query.email || challenge.email === query.email) &&
    (query.sessionVersion === undefined || query.sessionVersion === challenge.sessionVersion) &&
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
  t.mock.method(User, "exists", async query => query._id
    ? users.some(user => user.id === String(query._id) && user.passwordHash)
    : userByCredentials(query));
  t.mock.method(User, "findOne", query => {
    const user = userByCredentials(query);
    return query.email ? Promise.resolve(user) : { select: () => user };
  });
  t.mock.method(User, "create", async data => {
    const conflict = ["email", "username"].find(field => users.some(user => user[field] === data[field]));
    if (conflict) throw Object.assign(new Error("Duplicate account"), { code: 11000, keyPattern: { [conflict]: 1 } });
    const user = new User(data);
    users.push(user);
    return user;
  });
  t.mock.method(User, "findById", id => {
    const user = users.find(user => user.id === String(id));
    return Object.assign(Promise.resolve(user), { select: () => user });
  });
  t.mock.method(User, "updateOne", async (query, mutation) => {
    const user = users.find(account => account.id === String(query._id));
    if (!user || user.sessionVersion !== (query.sessionVersion ?? 0)) return { modifiedCount: 0 };
    user.passwordHash = mutation.$set.passwordHash;
    user.sessionVersion += mutation.$inc.sessionVersion;
    return { modifiedCount: 1 };
  });

  // Each test has its own in-memory request limits.
  delete require.cache[require.resolve("../routes/authRoutes")];
  const authRoutes = require("../routes/authRoutes");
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
  return { request, inbox, codeFromInbox, users, challenges };
}

test("signup and password reset require single-use email codes", async (t) => {
  const { request, inbox, codeFromInbox, users } = await setup(t);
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
  assert.ok(users[0].emailVerifiedAt instanceof Date);
  const duplicate = await request("/signup/request", { ...original, email: "  PLAYER@example.test  " });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.field, "email");
  assert.match(duplicate.body.message, /account with this email already exists/i);
  assert.deepEqual((await request("/signup/request", { ...original, email: "player@bad_domain.test" })).body,
    { field: "email", message: "Enter a valid email address." });
  assert.equal((await request("/signup/request", { ...original, name: " " })).body.field, "name");
  assert.equal((await request("/signup/request", { ...original, password: "short" })).body.field, "password");
  assert.equal((await request("/login", { email: "player@", password: original.password })).body.field, "email");
  assert.equal((await request("/login", { email: original.email })).body.field, "password");
  assert.equal((await request("/login", { ...original, email: "player" })).status, 200);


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

  const second = await request("/signup/request", { ...original, email: "player@another.test" });
  assert.equal(second.status, 202);
  const secondSignup = await request("/verify-otp", { verificationId: second.body.verificationId, code: codeFromInbox() });
  assert.equal(secondSignup.status, 201);
  assert.match(secondSignup.body.user.username, /^@player-[a-f0-9]{10}$/);
  assert.notEqual(secondSignup.body.user.id, users[0].id);
});

async function profile(t, googleOnly = false) {
  const context = await setup(t);
  const { users } = context;
  const jwt = require("jsonwebtoken");
  const bcrypt = require("bcryptjs");
  const user = new User({
    name: "Player", username: "@player", email: "player@example.test",
    ...(googleOnly ? { googleSubject: "google-id" } : { passwordHash: await bcrypt.hash("old-password", 4) }),
  });
  const other = new User({ name: "Other", email: "other@example.test", username: "@other", googleSubject: "other-id" });
  users.push(user, other);
  const token = account => jwt.sign({ userId: account.id, sessionVersion: account.sessionVersion }, process.env.JWT_SECRET);
  const fields = { newPassword: "fresh passphrase", confirmPassword: "fresh passphrase" };
  if (!googleOnly) fields.currentPassword = "old-password";
  return { ...context, user, token: token(user), otherToken: token(other), fields };
}

const statusPath = "/password/status";
const changePath = "/password/change/request";
const confirmPath = "/password/change/confirm";

test("profile security requires authentication, the current password and valid matching replacements", async t => {
  const { request, fields, inbox, token } = await profile(t);
  for (const path of [statusPath, changePath, confirmPath]) {
    assert.equal((await request(path, path === statusPath ? null : fields)).status, 401);
  }
  assert.deepEqual((await request(statusPath, null, token)).body, { hasPassword: true });
  for (const [field, value] of [
    ["currentPassword", undefined], ["currentPassword", "wrong"], ["confirmPassword", "mismatch"],
    ["newPassword", "short"], ["newPassword", "x".repeat(15)], ["newPassword", "🔵⚽".repeat(20)],
  ]) {
    const result = await request(changePath, { ...fields, [field]: value }, token);
    assert.equal(result.status, 400);
    assert.equal(result.body.field, field);
  }
  assert.equal(inbox.length, 0);
});

test("the emailed code authorizes only its owner, purpose and pending password, exactly once", async t => {
  const { request, user, token, otherToken, fields, inbox, challenges, codeFromInbox } = await profile(t);
  const original = user.passwordHash;
  const result = await request(changePath, { ...fields, email: "someone@example.test" }, token);
  assert.equal(result.status, 202);
  assert.deepEqual(Object.keys(result.body).sort(), ["email", "verificationId"]);
  assert.equal(inbox[0].to[0].email, user.email);
  assert.equal((await request(changePath, fields, token)).status, 429);
  const proof = { verificationId: result.body.verificationId, code: codeFromInbox(), password: "unexpected-password" };
  assert.equal((await request(confirmPath, proof, otherToken)).status, 400);
  assert.equal((await request("/password/reset/confirm", proof)).status, 400);
  assert.equal((await request("/verify-otp", proof)).status, 400);
  assert.equal([...challenges.values()][0].attempts, 0);
  assert.equal(user.passwordHash, original);
  const confirmations = await Promise.all([request(confirmPath, proof, token), request(confirmPath, proof, token)]);
  const success = confirmations.find(r => r.status === 200);
  assert.equal(confirmations.filter(r => r.status === 200).length, 1);
  assert.equal((await request("/me", null, token)).status, 401);
  assert.equal((await request("/me", null, success.body.token)).status, 200);
  assert.equal((await request(confirmPath, proof, success.body.token)).status, 400);
  assert.equal((await request("/login", { email: user.email, password: fields.currentPassword })).status, 401);
  assert.equal((await request("/login", { email: user.email, password: fields.newPassword })).status, 200);
});

test("Google-only accounts can set their first password after verification", async t => {
  const { request, fields, token, codeFromInbox, user } = await profile(t, true);
  assert.deepEqual((await request(statusPath, null, token)).body, { hasPassword: false });
  const { body } = await request(changePath, fields, token);
  assert.equal(user.passwordHash, undefined);
  const result = await request(confirmPath, { verificationId: body.verificationId, code: codeFromInbox() }, token);
  assert.equal(result.status, 200);
  assert.equal(user.googleSubject, "google-id");
  assert.deepEqual((await request(statusPath, null, result.body.token)).body, { hasPassword: true });
  assert.equal((await request(changePath, fields, result.body.token)).body.field, "currentPassword");
});

test("expired and exhausted profile codes never apply the pending password", async t => {
  const { request, fields, token, codeFromInbox, user, challenges } = await profile(t);
  const original = user.passwordHash;
  const { body } = await request(changePath, fields, token);
  const proof = { verificationId: body.verificationId, code: codeFromInbox() };
  const challenge = [...challenges.values()][0];
  challenge.expiresAt = new Date(0);
  assert.equal((await request(confirmPath, proof, token)).status, 400);
  challenge.updatedAt = new Date(0);
  const next = await request(changePath, fields, token);
  assert.equal((await request(confirmPath, proof, token)).status, 400);
  const verificationId = next.body.verificationId;
  const code = codeFromInbox();
  for (let i = 1; i <= 5; i++) {
    const wrong = await request(confirmPath, { verificationId, code: code === "111111" ? "222222" : "111111" }, token);
    assert.equal(wrong.status, i === 5 ? 400 : 401);
  }
  assert.equal((await request(confirmPath, { verificationId, code }, token)).status, 400);
  assert.equal(user.passwordHash, original);
});
