const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { isObjectIdOrHexString, Types } = require("mongoose");
const VenueMatch = require("../models/VenueMatch");
const User = require("../models/User");
const cities = require("../config/cities.json");
const { countPlayerTotals } = require("../utils/leaderboards");
const { idOf } = require("../utils/fixture");
const { calculatePlayerStatistics, scoreForFixture } = require("../utils/playerStatistics");

const router = express.Router();

const publicReadLimit = limit => rateLimit({
  windowMs: 60_000,
  limit,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

router.get("/global", publicReadLimit(60), async (req, res) => {
  const city = req.query.city ?? "";
  if (city !== "" && !cities.includes(city)) return res.status(400).json({ message: "Choose a supported city." });

  const filter = { status: "completed", result: { $ne: null } };
  if (city) filter.city = city;

  const matches = await VenueMatch.find(filter).select("result").lean();
  const totals = countPlayerTotals(matches.map(match => match.result));
  const users = await User.find({ _id: { $in: totals.map(player => player.id) }, deletedAt: null }).select("name");
  const names = new Map(users.map(user => [user.id, user]));
  const players = totals.flatMap(player => {
    const user = names.get(player.id);
    return user ? [{ ...player, name: user.name, initials: user.initials }] : [];
  });
  res.set("Cache-Control", "public, max-age=15, s-maxage=30");
  return res.json({ matches: matches.length, players });
});

router.get("/players/:userId", publicReadLimit(120), async (req, res) => {
  if (!isObjectIdOrHexString(req.params.userId)) return res.status(404).json({ message: "Player not found." });
  const userId = new Types.ObjectId(req.params.userId);
  const [user, matches] = await Promise.all([
    User.findOne({ _id: userId, deletedAt: null }).select("name"),
    VenueMatch.find({
      status: "completed",
      $or: [{ "result.teams.A": userId }, { "result.teams.B": userId }],
    }).select("title dateTime venueName city result").sort({ dateTime: -1, _id: -1 }).lean(),
  ]);
  if (!user || !matches.length) return res.status(404).json({ message: "This player has no public match profile." });

  const fixtures = matches.map(({ result, ...match }) => ({ ...match, status: "completed", teams: result.teams, stats: result.stats ?? [] }));
  const playerId = idOf(user);
  return res.json({
    player: { id: playerId, name: user.name, initials: user.initials },
    stats: calculatePlayerStatistics(fixtures, playerId),
    fixtures: fixtures.slice(0, 5).map(fixture => {
      const score = scoreForFixture(fixture);
      const contribution = fixture.stats.find(stat => idOf(stat.player) === playerId);
      return {
        id: idOf(fixture), title: fixture.title, dateTime: fixture.dateTime, venue: fixture.venueName, city: fixture.city,
        result: { scoreA: score.a, scoreB: score.b },
        stats: { [playerId]: { goals: contribution?.goals ?? 0, assists: contribution?.assists ?? 0 } },
      };
    }),
  });
});

module.exports = router;
