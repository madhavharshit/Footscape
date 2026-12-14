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
  const view = (kind, key) => get(kind + "/" + id + "/" + key + "/data");
  assert.equal((await view("fixture", recap)).status, 404);
  assert.equal((await view("recap", "bad")).status, 404);
  assert.equal((await view("invite", "UTD-1234")).status, 404);
  assert.equal(lookup.mock.callCount(), 0);
  Object.assign(match, { positions: { one: 2 }, captains: { A: "one" }, potmWinner: "one",
    ballots: [{ voter: "private" }], waitlist: ["private"], createdBy: "private" });
  for (const [kind, key] of [["recap", recap], ["fixture", fixture]]) {
    const response = await view(kind, key);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const data = await response.json();
    assert.deepEqual(data.score, { a: 2, b: 0 });
    assert.equal(data.winner, "RAJAT");
    assert.equal(data.positions[data.captains.A], 2);
    assert.equal(data.stats[data.teams.A[0]].goals, 2);
    assert.deepEqual(data.events, []);
    assert.doesNotMatch(JSON.stringify(data), /private|one|ballot|waitlist|createdBy/i);
  }
  assert.equal((await view("game", "public")).status, 200);
  match.potmWinner = undefined;
  match.ballots = [{ voter: "private", nominee: "one" }];
  match.endedAt = new Date();
  assert.deepEqual((await (await view("recap", recap)).json()).winnerIds, []);
  match.endedAt = new Date(Date.now() - 86400001);
  const voted = await (await view("recap", recap)).json();
  assert.deepEqual(voted.winnerIds, voted.teams.A);
  assert.equal(voted.winner, "RAJAT");
  assert.doesNotMatch(JSON.stringify(voted), /private|one|ballot|voter|nominee|counts/i);
  for (const [path, label, target] of [
    ["invite/" + id + "/UTD-1234/23", "23 members", "/join/" + id + "/UTD-1234"],
    ["recap/" + id + "/" + recap + "/4", "Team A 2 – 0 Team B", "/watch/recap/" + id + "/" + recap],
    ["game/" + id + "/public/1", "Central Park", "/watch/game/" + id + "/public"],
    ["install/android/guide/1", "Android", "/install#android"],
    ["fixture/" + id + "/" + fixture + "/1", "Turf", "/watch/fixture/" + id + "/" + fixture],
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
    if (path.startsWith("recap/")) {
      assert.match(body, /POTM · RAJAT/);
      const awardUrl = versioned.replace("/v2-", "/v3-");
      assert.match(await (await get(awardUrl)).text(), /POTM · RAJAT/);
      assert.equal((await get(awardUrl + "/card.jpg")).headers.get("content-type"), "image/jpeg");
    }
    else assert.doesNotMatch(body, /RAJAT/);
    assert.doesNotMatch(body, /United <script>|private|ballot|JWT_SECRET/i);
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
  assert.equal((await view("recap", recap)).status, 404);
  const upcoming = await (await view("fixture", fixture)).json();
  assert.equal(upcoming.score, null);
  match.startedAt = new Date(1000);
  match.timer = { paused: true, pausedAt: new Date(67000), pausedDurationSeconds: 5 };
  match.events.push({ type: "goal", team: "A", player: "one", message: "private", elapsedSeconds: 42 });
  const live = await (await view("fixture", fixture)).json();
  assert.equal(live.elapsed, 61);
  assert.deepEqual(live.score, { a: 2, b: 0 });
  assert.equal(live.events[0].message, "RAJAT");
  match.liveTracking = false;
  assert.equal((await (await view("fixture", fixture)).json()).elapsed, null);
  match.community = null;
  assert.equal((await view("fixture", fixture)).status, 404);
});

test("shared recaps only send voting choices to a valid account and keep roster IDs private", async t => {
  const jwt = require("jsonwebtoken");
  const User = require("../models/User");
  const { voteChoiceKey } = require("../utils/shareKey");
  process.env.JWT_SECRET = "spectator-test";
  const id = "a".repeat(24);
  const viewer = new User({ name: "Viewer" });
  const nominee = new User({ name: "Rajat" });
  const match = { _id: id, community: { name: "Sunday Club" }, status: "completed", endedAt: new Date(),
    teams: { A: [viewer], B: [nominee] }, ballots: [{ voter: viewer._id, nominee: nominee._id }], stats: [] };
  t.mock.method(Fixture, "findById", () => ({ select() { return this; }, populate() { return this; }, lean: async () => match }));
  t.mock.method(User, "findById", async () => viewer);
  const server = express().use(routes).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const get = async token => (await fetch("http://127.0.0.1:" + server.address().port + "/recap/" + id +
    "/" + fixtureShareKey(id, "recap") + "/data", { headers: token ? { Authorization: "Bearer " + token } : {} })).json();
  const token = jwt.sign({ userId: viewer.id }, process.env.JWT_SECRET);
  for (const auth of [null, "invalid"]) assert.equal((await get(auth)).vote, undefined);
  const data = await get(token);
  const choice = voteChoiceKey(id, nominee.id);
  assert.deepEqual(data.vote.choices, { p1: choice });
  assert.equal(data.vote.myVote, choice);
  for (const secret of [viewer.id, nominee.id, "ballots", "voter"]) assert.ok(!JSON.stringify(data).includes(secret));
  match.potmDecidedAt = new Date();
  assert.equal((await get(token)).vote, undefined);
  delete match.potmDecidedAt;
  match.endedAt = new Date(Date.now() - 86400001);
  assert.equal((await get(token)).vote, undefined);
});
