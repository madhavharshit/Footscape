const { test } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const authenticate = require("../middleware/authenticate");

test("database errors preserve sessions, invalid credentials still return 401", async t => {
  process.env.JWT_SECRET = "test-only";
  const token = jwt.sign({ userId: "test" }, process.env.JWT_SECRET);
  t.mock.method(User, "findById", async () => { throw new Error("unavailable"); });
  const res = { status: code => ({ json: () => code }) };
  const check = value => authenticate({ headers: { authorization: "Bearer " + value } }, res, assert.fail);
  assert.equal(await check(token), 503);
  assert.equal(await check("invalid"), 401);
});
