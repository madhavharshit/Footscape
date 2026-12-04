const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { isObjectIdOrHexString } = require("mongoose");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const authenticate = require("../middleware/authenticate");

const { validateCommunityName } = require("../utils/communityName");
const { lockCommunity } = require("../utils/communityWrite");

const router = express.Router();
const makeInviteCode = (name) => `${name.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase() || "FC"}-${Math.floor(1000 + Math.random() * 9000)}`;
const serializeUser = (user, role) => ({ id: user._id.toString(), name: user.name, username: user.username, initials: user.initials, role, isAdmin: role === "admin" });
const serializeCommunity = (community, role) => ({ id: community._id.toString(), name: community.name, inviteCode: community.inviteCode, adminId: community.admin._id ? community.admin._id.toString() : community.admin.toString(), role, isAdmin: role === "admin" });
const readInviteCode = value => typeof value === "string" ? value.trim().toUpperCase() : "";

router.post("/invite-preview", rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false }), async (req, res, next) => {
  const { communityId, inviteCode } = req.body || {};
  res.set("Cache-Control", "no-store");
  const code = readInviteCode(inviteCode);
  if (!isObjectIdOrHexString(communityId) || !code || code.length > 64) {
    return res.status(404).json({ message: "This invite link is no longer valid." });
  }
  try {
    const community = await Community.findOne({ _id: communityId, inviteCode: code }).select("name").lean();
    if (!community) return res.status(404).json({ message: "This invite link is no longer valid." });
    return res.json({ name: community.name });
  } catch (error) { return next(error); }
});

router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const memberships = await Membership.find({ user: req.user._id }).populate({ path: "community", populate: { path: "admin", select: "name username" } });
    return res.json({ communities: memberships.filter(row => row.community).map(({ community, role }) => serializeCommunity(community, role)) });
  } catch (error) { return next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const { name, error } = validateCommunityName(req.body?.name);
    if (error) return res.status(400).json({ field: "name", message: error });
    let community;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        community = await Community.db.transaction(async session => {
          const [created] = await Community.create([{ name, inviteCode: makeInviteCode(name), admin: req.user._id }], { session });
          await Membership.create([{ community: created._id, user: req.user._id, role: "admin" }], { session });
          return created;
        });
        break;
      } catch (error) { if (error.code !== 11000) throw error; }
    }
    if (!community) return res.status(503).json({ message: "Could not create a unique invite code. Please try again." });
    return res.status(201).json({ community: serializeCommunity(community, "admin") });
  } catch (error) { return next(error); }
});

router.post("/join", async (req, res, next) => {
  try {
    const inviteCode = readInviteCode(req.body?.inviteCode);
    const { communityId } = req.body || {};
    if (!inviteCode) return res.status(400).json({ message: "Enter an invite code." });
    if (communityId !== undefined && !isObjectIdOrHexString(communityId)) {
      return res.status(404).json({ message: "This invite link is no longer valid." });
    }
    const filter = communityId === undefined ? { inviteCode } : { _id: communityId, inviteCode };
    const result = await Community.db.transaction(async session => {
      const community = await lockCommunity(filter, session);
      if (!community) return null;
      const membership = await Membership.findOneAndUpdate({ community: community._id, user: req.user._id },
        { $setOnInsert: { role: "member" } }, { upsert: true, new: true, session });
      return serializeCommunity(community, membership.role);
    });
    if (!result) return res.status(404).json({ message: communityId === undefined
      ? "No community found for that invite code" : "This invite link is no longer valid." });
    req.app.get("io")?.to(`community:${result.id}`).emit("community:members-updated");
    return res.json({ community: result });
  } catch (error) { return next(error); }
});

router.get("/:communityId", async (req, res, next) => {
  try {
    const membership = await Membership.findOne({ community: req.params.communityId, user: req.user._id });
    if (!membership) return res.status(403).json({ message: "You are not a member of this community" });
    const community = await Community.findById(req.params.communityId).populate("admin", "name username");
    if (!community) return res.status(404).json({ message: "Community not found" });
    const members = await Membership.find({ community: community._id }).populate("user", "name username");
    return res.json({ community: serializeCommunity(community, membership.role), members: members.map(({ user, role }) => serializeUser(user, role)) });
  } catch (error) { return next(error); }
});

module.exports = router;
