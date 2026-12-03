const express = require("express");
const { rateLimit } = require("express-rate-limit");
const VenueMatch = require("../models/VenueMatch");
const User = require("../models/User");
const cities = require("../config/cities.json");
const { countPlayerTotals } = require("../utils/leaderboards");

const router = express.Router();

router.get("/global", rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
}), async (req, res) => {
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

module.exports = router;
