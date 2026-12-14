const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const VenueMatch = require("../models/VenueMatch");
const routes = require("../routes/venueRoutes");

test("public moves respect booking ownership, holds, sides, revisions and kickoff", async t => {
  process.env.JWT_SECRET = "test-position";
  const [host, a, b, paying] = Array.from({ length: 4 }, () => new User());
  const match = new VenueMatch({
    createdBy: host._id, dateTime: new Date(Date.now()+60000), sideCapacity: 5, __v: 1,
    bookings: [
      { user: a._id, status: "confirmed", side: "A", paymentId: "paid" },
      { user: b._id, status: "confirmed", side: "A", slot: 1 },
      { user: paying._id, status: "pending", side: "A", slot: 3, expiresAt: new Date(Date.now()+60000) },
    ],
  });
  t.mock.method(User, "findById", async id => [host,a,b,paying].find(u => u.id === id));
  t.mock.method(VenueMatch, "findById", async () => match);
  t.mock.method(match, "save", async () => { match.__v++; });
  t.mock.method(match, "populate", async () => match);
  const app = express();
  app.use(express.json(), routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server,"listening");
  async function patch(person, fields) {
    const token = jwt.sign({userId:person.id}, process.env.JWT_SECRET);
    const res = await fetch(`http://127.0.0.1:${server.address().port}/matches/${match.id}/position`, {
      method:"PATCH", headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
      body: JSON.stringify({revision:match.__v,...fields}),
    });
    return res.status;
  }
  assert.equal(await patch(paying,{slot:4}),403);
  assert.equal(await patch(a,{slot:1}),409);
  assert.equal(await patch(a,{slot:3}),409);
  assert.equal(await patch(a,{slot:2}),200);
  assert.equal(await patch(a,{slot:4,revision:1}),409);
  const move = {player:a.id,side:"A",targetSide:"A",slot:1};
  assert.equal(await patch(b,move),403);
  assert.equal(await patch(host,{...move,targetSide:"B"}),409);
  assert.equal(await patch(host,{...move,slot:3}),409);
  assert.equal(await patch(host,move),200);
  assert.deepEqual(match.bookings.map(b=>b.slot),[1,2,3]);
  assert.equal(match.bookings[0].paymentId,"paid");
  match.dateTime = new Date(0);
  assert.equal(await patch(host,move),409);
});
