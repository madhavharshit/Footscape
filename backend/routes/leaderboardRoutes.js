const express = require("express");
const { rateLimit } = require("express-rate-limit");
const Fixture = require("../models/Fixture");
const User = require("../models/User");
const { cities, countPlayerTotals } = require("../utils/leaderboards");

const router = express.Router();

router.get("/global", rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
}), async (req, res) => {
  const city = req.query.city ?? "";
  if (city !== "" && !cities.includes(city)) return res.status(400).json({ message: "Choose a supported city." });

  const filter = { status: "completed", countsForGlobalLeaderboard: true };
  if (city) filter.city = city;

  const fixtures = await Fixture.find(filter).select("teams stats").lean();
  const totals = countPlayerTotals(fixtures);
  const users = await User.find({ _id: { $in: totals.map(player => player.id) } }).select("name");
  const names = new Map(users.map(user => [user.id, user]));
  const players = totals.flatMap(player => {
    const user = names.get(player.id);
    return user ? [{ ...player, name: user.name, initials: user.initials }] : [];
  });
  res.set("Cache-Control", "public, max-age=15, s-maxage=30");
  return res.json({ matches: fixtures.length, players });
});

module.exports = router;
