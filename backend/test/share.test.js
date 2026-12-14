const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const { loadImage } = require("@napi-rs/canvas");
const express = require("express");
const Community = require("../models/Community");
const Fixture = require("../models/Fixture");
const Membership = require("../models/Membership");
const VenueMatch = require("../models/VenueMatch");
const { fixtureShareKey } = require("../utils/shareKey");
const routes = require("../routes/shareRoutes");

test("social links expose scoped, escaped HTML and real JPEG previews before scripts run", async t => {
  process.env.SHARE_SECRET = "share-test";
  process.env.SHARE_SITE_URL = "https://example.com";
  const id = "a".repeat(24);
  const club = { name: 'United <script> & "City"' };
  const match = { title: "Sunday Cup", dateTime: new Date("2026-12-13T03:00:00Z"), city: "Delhi", venue: "Turf",
    status: "completed", community: club, description: "private", result: { scoreA: 2, scoreB: 0 },
    teams: { A: [{ _id: "one", name: "Rajat Private" }], B: [] },
    stats: [{ player: "one", goals: 2 }], events: [{ type: "custom", message: "private" }] };
  const query = value => ({ select() { return this; }, populate() { return this; }, lean: async () => value });
  t.mock.method(Community, "findOne", filter => query(filter.inviteCode === "UTD-1234" ? club : null));
  t.mock.method(Membership, "countDocuments", async () => 23);
  t.mock.method(Fixture, "countDocuments", async () => 17);
  const lookup = t.mock.method(Fixture, "findById", () => query(match));
  t.mock.method(VenueMatch, "findById", () => query({ ...match, venueName: "Central Park", status: "open", format: "5v5" }));
  const app = express();
  app.use("/share", routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const get = url => fetch(base + "/share/" + url, { headers: { "User-Agent": "WhatsApp/2" } });
  const recap = fixtureShareKey(id, "recap");
  const fixture = fixtureShareKey(id, "fixture");
  assert.equal((await get("invite/" + id + "/UTD-0000/1")).status, 404);
  assert.equal((await get("recap/" + id + "/" + fixture + "/1")).status, 404);
  assert.equal((await get("fixture/" + id + "/bad/1")).status, 404);
  assert.equal(lookup.mock.callCount(), 0);
  for (const [path, label, target] of [
    ["invite/" + id + "/UTD-1234/23", "23 members", "/join/" + id + "/UTD-1234"],
    ["recap/" + id + "/" + recap + "/4", "Team A 2 – 0 Team B", "/fixtures/" + id + "/summary"],
    ["game/" + id + "/public/1", "Central Park", "/venues/matches/" + id],
    ["install/android/guide/1", "Android", "/install#android"],
    ["fixture/" + id + "/" + fixture + "/1", "Turf", "/fixtures/" + id],
  ]) {
    if (path.startsWith("fixture")) { match.status = "scheduled"; match.result = null; }
    const response = await get(path);
    const versioned = path.replace(/\/(\d+)$/, "/v2-$1");
    const slash = await get(versioned + "/");
    assert.equal(slash.status, 200);
    assert.ok((await slash.text()).includes("https://example.com/share/" + versioned + "/card.jpg"));
    const thumbnail = await get(versioned + "/card.jpg/");
    assert.equal(thumbnail.headers.get("content-type"), "image/jpeg");
    await thumbnail.arrayBuffer();
    assert.equal(response.status, 200);
    const body = await response.text();
    assert.ok(body.includes(label));
    assert.match(body, /property="og:title"/);
    assert.match(body, /name="twitter:card" content="summary_large_image"/);
    assert.doesNotMatch(body, /United <script>|private|Rajat|ballot|JWT_SECRET/i);
    assert.ok(body.includes('location.replace("https://example.com' + target + '")'));
    const imageUrl = body.match(/property="og:image" content="([^"]+)"/)[1];
    assert.equal(imageUrl, "https://example.com/share/" + path + "/card.jpg");
    const image = await get(path + "/card.jpg");
    assert.equal(image.headers.get("content-type"), "image/jpeg");
    const jpeg = Buffer.from(await image.arrayBuffer());
    assert.ok(jpeg.length < 300000);
    const decoded = await loadImage(jpeg);
    assert.deepEqual([decoded.width, decoded.height], [1200, 630]);
  }
});
