const express = require("express");
const { rateLimit } = require("express-rate-limit");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const Fixture = require("../models/Fixture");
const VenueMatch = require("../models/VenueMatch");
const { scoreForFixture, idOf, voteDeadline } = require("../utils/fixture");
const { posterScorers } = require("../utils/scorers.mjs");
const { shootoutState } = require("../utils/shootout");
const { matchesShareKey, voteChoiceKey } = require("../utils/shareKey");
const { sessionUser } = require("../middleware/authenticate");
const { shareImage, shareHtml } = require("../utils/shareCard");

const { publicMatch } = require("../utils/publicMatch");
const router = express.Router();
const kickoff = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
});

async function preview(kind, id, key) {
  if (kind === "install" && ["android", "iphone"].includes(id) && key === "guide") {
    const device = id === "android" ? "Android" : "iPhone";
    return { badge: "Installation guide", title: "Install Footscape", subtitle: device,
      detail: "Add Footscape to your home screen", path: "/install#" + id };
  }
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  if (kind === "invite" && /^[A-Z0-9]{1,3}-[0-9]{4}$/.test(key)) {
    const community = await Community.findOne({ _id: id, inviteCode: key }).select("name").lean();
    if (!community) return null;
    const members = await Membership.countDocuments({ community: id });
    const matches = await Fixture.countDocuments({ community: id, status: "completed" });
    return { badge: "Community invite", title: community.name, subtitle: "Join the squad",
      detail: `${members} member${members === 1 ? "" : "s"}  ·  ${matches} match${matches === 1 ? "" : "es"} played`,
      path: `/join/${id}/${key}` };
  }
  if (kind === "game" && key === "public") {
    const match = await VenueMatch.findById(id).select("title venueName city dateTime format status").lean();
    if (!match) return null;
    return { badge: match.status === "cancelled" ? "Cancelled" : "Public match", title: match.title,
      subtitle: kickoff.format(match.dateTime) + " IST", detail: [match.venueName, match.city, match.format].filter(Boolean).join(" · "),
      path: "/watch/game/" + id + "/public" };
  }
  if (!["fixture", "recap"].includes(kind) || !matchesShareKey(id, kind, key)) return null;
  const recap = kind === "recap";
  const query = Fixture.findById(id).select("community status startedAt extraTimeStartedAt shootout title dateTime venue city playersPerSide result teams stats events endedAt ballots.nominee potmWinner potmDecidedAt")
    .populate("community", "name");
  query.populate("teams.A teams.B", "name");
  const match = await query.lean();
  if (!match?.community || (recap && match.status !== "completed")) return null;
  const score = recap || match.startedAt || match.result ? scoreForFixture(match) : null;
  const badge = { cancelled: "Called off", abandoned: "Abandoned", completed: "Full time" }[match.status]
    || (match.startedAt ? "In play" : "Matchday");
  const venue = [match.venue, match.city].filter(Boolean).join(" · ");
  const info = { title: match.title, badge, community: match.community.name, score,
    subtitle: kickoff.format(match.dateTime) + " IST",
    detail: [venue, match.playersPerSide && `${match.playersPerSide} v ${match.playersPerSide}`].filter(Boolean).join("  ·  "),
    path: `/watch/${kind}/${id}/${key}` };
  if (match.shootout) {
    const { score } = shootoutState(match.shootout.kicks);
    info.badge = `Pens ${score.A}–${score.B}`;
    info.subtitle = info.badge + " · " + info.subtitle;
  } else if (match.extraTimeStartedAt) info.badge = match.status === "completed" ? "After extra time" : "Extra time";
  if (match.status === "completed") {
    const view = publicMatch(match);
    info.scorers = posterScorers(view, view.players);
    info.winner = view.winner;
  }
  return info;
}

router.use(rateLimit({ windowMs: 60_000, limit: 100, legacyHeaders: false, standardHeaders: "draft-8" }));
router.get("/:kind/:id/:key/data", async (req, res) => {
  res.set({ "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" });
  const { kind, id, key } = req.params;
  const unavailable = () => res.status(404).json({ message: "This match link is unavailable." });
  if (!/^[a-f0-9]{24}$/.test(id)) return unavailable();
  if (kind === "game" && key === "public") {
    const game = await VenueMatch.findById(id)
      .select("title venueName city dateTime format sideCapacity status bookings.status result __v")
      .populate("result.teams.A result.teams.B", "name").lean();
    return game ? res.json(publicMatch(game, true)) : unavailable();
  }
  if (!["fixture", "recap"].includes(kind) || !matchesShareKey(id, kind, key)) return unavailable();
  const match = await Fixture.findById(id)
    .select("community title venue city dateTime playersPerSide capacity status liveTracking startedAt extraTimeStartedAt shootout timer result teams stats events positions formations captains potmWinner potmDecidedAt endedAt mvpWinner mvpBallots ballots.nominee ballots.voter category lineupLocked __v")
    .populate("community", "name").populate("teams.A teams.B", "name").lean();
  if (!match?.community || (kind === "recap" && match.status !== "completed")) return unavailable();
  const view = publicMatch(match);
  const deadline = voteDeadline(match);
  const auth = req.headers.authorization;
  const { mvpSummary } = require("../utils/fixture");
  const mvp = mvpSummary(match);
  if ((deadline > new Date() || (!mvp.winnerId && mvp.closesAt > new Date())) && auth?.startsWith("Bearer ")) {
    // Expired sessions still get the same public recap as anonymous visitors.
    const user = await sessionUser(auth.slice(7)).catch(() => null);
    if (user) {
      const myPick = idOf(match.ballots?.find(b => idOf(b.voter) === user.id)?.nominee);
      const choices = {};
      let myVote = null;
      [...match.teams.A, ...match.teams.B].forEach((player, index) => {
        const playerId = idOf(player);
        if (playerId === user.id) return;
        const key = voteChoiceKey(id, playerId);
        choices[view.players[index].id] = key;
        if (playerId === myPick) myVote = key;
      });
      if (deadline > new Date()) view.vote = { choices, myVote, closesAt: deadline };
      const side = ["A","B"].find(t => match.teams[t].some(p => idOf(p) === user.id));
      if (side && !mvp.winnerId && mvp.closesAt > new Date() &&
          !view.teams[side].some(p => view.winnerIds.includes(p))) {
        const pick = match.mvpBallots?.find(b => idOf(b.voter) === user.id);
        view.mvpVote = { closesAt: mvp.closesAt, myVote: pick ? voteChoiceKey(id, idOf(pick.nominee)) : null,
          choices: Object.fromEntries(view.teams[side].filter(p => choices[p]).map(p => [p, choices[p]])) };
      }
    }
  }
  return res.json(view);
});

router.get(["/:kind/:id/:key/:version", "/:kind/:id/:key/:version/card.jpg"], async (req, res) => {
  const { kind, id, key, version } = req.params;
  const card = /^(?:v[23]-)?\d{1,16}$/.test(version) && await preview(kind, id, key);
  if (!card) return res.status(404).type("text").send("This Footscape link is unavailable.");
  const origin = new URL(process.env.SHARE_SITE_URL || process.env.CLIENT_URL?.split(",")[0] || "https://footscape-phi.vercel.app").origin;
  const url = `${origin}/share/${kind}/${id}/${key}/${version}`;
  res.set({ "Cache-Control": "public, max-age=30, s-maxage=60", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" });
  if (/\/card\.jpg\/?$/i.test(req.path)) return res.type("image/jpeg").send(await shareImage(card));
  return res.type("html").send(shareHtml(card, url, origin));
});

module.exports = router;
