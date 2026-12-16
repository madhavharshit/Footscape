const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { isObjectIdOrHexString } = require("mongoose");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const User = require("../models/User");
const authenticate = require("../middleware/authenticate");

const { validateCommunityName } = require("../utils/communityName");
const { lockCommunity } = require("../utils/communityWrite");

const { newGuest, saveGuest } = require("../utils/guest");
const { removeUpcomingAttendance, publishAdminChange } = require("../utils/adminChanges");
const { membershipRoles, communityRole, canManageMember, assignableRoles, roleLabels } = require("../utils/communityRoles.mjs");
const router = express.Router();
const makeInviteCode = (name) => `${name.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase() || "FC"}-${Math.floor(1000 + Math.random() * 9000)}`;
const serializeUser = ({ user, role, nickname }) => ({ id: user._id.toString(), name: user.name, isGuest: Boolean(user.guestCommunity), guestCreatedBy: user.guestCreatedBy?.toString(), username: user.username, initials: user.initials, role, isAdmin: role === "admin", nickname: nickname || "" });
const serializeCommunity = (community, role) => ({ id: community._id.toString(), name: community.name, inviteCode: community.inviteCode, adminId: community.admin._id ? community.admin._id.toString() : community.admin.toString(), role, isAdmin: role === "admin" });
const readInviteCode = value => typeof value === "string"
  ? value.trim().toUpperCase().replace(/^([A-Z0-9]{1,3})\s*-?\s*([0-9]{4})$/, "$1-$2")
  : "";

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

router.post("/:communityId/guests", async (req, res, next) => {
  const { communityId } = req.params;
  if (!isObjectIdOrHexString(communityId)) return res.status(400).json({ message: "Choose a community." });
  try {
    const guest = await Community.db.transaction(async session => {
      const community = await lockCommunity({ _id: communityId }, session);
      if (!community || !await Membership.exists({ community: communityId, user: req.user._id, role: "admin" }).session(session)) {
        return { status: 403, message: "Only a community admin can add guest members." };
      }
      const user = newGuest(req.body?.name, communityId, req.user._id);
      if (!user) return { status: 400, message: "Enter a player name of up to 80 characters." };
      await saveGuest(user, session);
      return serializeUser({ user, role: "member" });
    });
    if (guest.status) return res.status(guest.status).json(guest);
    req.app.get("io")?.to(`community:${communityId}`).emit("community:members-updated");
    return res.status(201).json({ guest });
  } catch (error) { return next(error); }
});

// Serialize member changes with joins, ownership changes and other writes.
// Read both memberships inside the transaction, never from the request body.
async function withManager(req, change) {
  const { communityId, userId } = req.params;
  if (!isObjectIdOrHexString(communityId) || (userId && !isObjectIdOrHexString(userId))) {
    return { status: 400, message: "Choose a valid community and member." };
  }
  return Community.db.transaction(async session => {
    const community = await lockCommunity({ _id: communityId }, session);
    if (!community) return { status: 404, message: "Community not found." };
    const actor = await Membership.findOne({ community: communityId, user: req.user._id }, null, { session });
    const role = actor && communityRole(community.admin, req.user._id, actor.role);
    if (!role || role === "member") return { status: 403, message: "You cannot manage this community." };
    if (!userId) return change({ community, role, session });

    const target = await Membership.findOne({ community: communityId, user: userId }, null, { session });
    if (!target) return { status: 404, message: "This person is no longer a community member." };
    const targetRole = communityRole(community.admin, target.user, target.role);
    return change({ community, role, target, targetRole, session });
  });
}

const forbidden = { status: 403, message: "You cannot make this change." };

router.patch("/:communityId", async (req, res) => {
  const { name, error } = validateCommunityName(req.body?.name);
  if (error) return res.status(400).json({ message: error });
  const result = await withManager(req, async ({ community, role, session }) => {
    if (role !== "host" && role !== "admin") return forbidden;
    community.name = name;
    await community.save({ session });
    return { id: community.id, name };
  });
  if (result.status) return res.status(result.status).json(result);
  const io = req.app.get("io");
  io?.to(`community:${result.id}`).emit("community:details-updated", result);
  io?.to("admin:workspace").emit("admin:changed");
  return res.json(result);
});

router.patch("/:communityId/members/:userId/role", async (req, res) => {
  const nextRole = req.body?.role;
  if (!membershipRoles.includes(nextRole)) return res.status(400).json({ message: "Choose a valid role." });
  const result = await withManager(req, async ({ community, role, target, targetRole, session }) => {
    if (!assignableRoles(role, targetRole).includes(nextRole)) return forbidden;
    const registered = await User.exists({ _id: target.user, guestCommunity: null, deletedAt: null }).session(session);
    if (!registered) return { status: 400, message: "Choose a registered member." };
    if (target.role === nextRole) return { unchanged: true };
    target.role = nextRole;
    await target.save({ session });
    return { community, userId: target.user.toString() };
  });
  if (result.status) return res.status(result.status).json(result);
  if (!result.unchanged) {
    const { community, userId } = result;
    await publishAdminChange(req, {
      userId, membership: { id: community.id },
      notices: [{ userIds: [userId], communityId: community.id, title: "Community role updated",
        message: `Your role in ${community.name} is now ${roleLabels[nextRole]}.` }],
    });
  }
  return res.json({ role: nextRole, isAdmin: nextRole === "admin" });
});

router.delete("/:communityId/members/:userId", async (req, res) => {
  const result = await withManager(req, async ({ community, role, target, targetRole, session }) => {
    if (!canManageMember(role, targetRole)) return forbidden;
    const userId = target.user.toString();
    await target.deleteOne({ session });
    const fixtures = await removeUpcomingAttendance(userId, [community.id], session);
    return { community, userId, fixtures };
  });
  if (result.status) return res.status(result.status).json(result);
  const { community, userId, fixtures } = result;
  await publishAdminChange(req, {
    userId, membership: { id: community.id, removed: true }, fixtures,
    notices: [{ userIds: [userId], title: "Removed from a community",
      message: `You’re no longer a member of ${community.name}.` }],
  });
  return res.json({ ok: true });
});

router.patch("/:communityId/members/:userId/nickname", async (req, res) => {
  if (typeof req.body?.nickname !== "string") return res.status(400).json({ message: "Enter a nickname or send a blank value to clear it." });
  const nickname = req.body.nickname.trim().replace(/\s+/gu, " ");
  if (nickname.length > 32) return res.status(400).json({ message: "Use 32 characters or fewer for the nickname." });
  if (nickname && validateCommunityName(nickname).error) {
    return res.status(400).json({ message: "Use a respectful nickname with at least one letter or number." });
  }

  const result = await withManager(req, async ({ community, role, target, targetRole, session }) => {
    const ownNickname = String(target.user) === req.user.id && (role === "host" || role === "admin");
    if (!ownNickname && !canManageMember(role, targetRole)) return forbidden;
    target.nickname = nickname || undefined;
    await target.save({ session });
    return { id: community.id };
  });
  if (result.status) return res.status(result.status).json(result);
  req.app.get("io")?.to(`community:${result.id}`).emit("community:members-updated");
  return res.json({ nickname });
});

router.get("/:communityId", async (req, res, next) => {
  try {
    const membership = await Membership.findOne({ community: req.params.communityId, user: req.user._id });
    if (!membership) return res.status(403).json({ message: "You are not a member of this community" });
    const community = await Community.findById(req.params.communityId).populate("admin", "name username");
    if (!community) return res.status(404).json({ message: "Community not found" });
    const members = await Membership.find({ community: community._id }).populate("user", "name username guestCommunity guestCreatedBy");
    return res.json({ community: serializeCommunity(community, membership.role), members: members.filter(row => row.user).map(serializeUser) });
  } catch (error) { return next(error); }
});

module.exports = router;
