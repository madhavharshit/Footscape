const express = require("express");
const User = require("../models/User");
const Membership = require("../models/Membership");
const Fixture = require("../models/Fixture");
const authenticate = require("../middleware/authenticate");
const { populateFixture, serializeFixture } = require("../utils/fixture");
const { calculatePlayerStatistics } = require("../utils/playerStatistics");

const router = express.Router();
router.use(authenticate);
router.use(require("./accountRoutes"));

router.get("/:userId/profile", async (req, res, next) => {
  try {
    const [player, viewerMemberships] = await Promise.all([
      User.findById(req.params.userId),
      Membership.find({ user: req.user._id }).select("community"),
    ]);
    if (!player) return res.status(404).json({ message: "Player not found" });

    const communityIds = viewerMemberships.map((membership) => membership.community);
    const sharedMembership = await Membership.exists({ user: player._id, community: { $in: communityIds } });
    if (!sharedMembership && player._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You can only view players who share one of your communities" });
    }

    const fixtures = await populateFixture(Fixture.find({
      community: { $in: communityIds },
      status: "completed",
      $or: [{ "teams.A": player._id }, { "teams.B": player._id }],
    }).sort({ dateTime: -1 }));
    const serializedFixtures = fixtures.map(serializeFixture);
    const stats = calculatePlayerStatistics(fixtures, player._id.toString());
    return res.json({
      player: { id: player._id.toString(), name: player.name, isGuest: Boolean(player.guestCommunity), username: player.username, initials: player.initials },
      stats,
      fixtures: serializedFixtures.slice(0, 5),
    });
  } catch (error) { return next(error); }
});

module.exports = router;
