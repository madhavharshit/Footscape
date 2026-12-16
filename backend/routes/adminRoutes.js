const express = require("express");
const { isValidObjectId } = require("mongoose");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const User = require("../models/User");
const AuthOtp = require("../models/AuthOtp");
const Fixture = require("../models/Fixture");
const Notification = require("../models/Notification");
const authenticate = require("../middleware/authenticate");
const { lockCommunity } = require("../utils/communityWrite");
const { validateCommunityName } = require("../utils/communityName");
const { removeUpcomingAttendance, publishAdminChange } = require("../utils/adminChanges");

const router = express.Router();
const MASTER_ADMIN_EMAIL = "mittal.sawaransh@gmail.com";
const roles = { member: "Member", partner: "Partner", admin: "Admin", master_admin: "Master admin" };
const effectiveRole = (user) => user.email?.toLowerCase() === MASTER_ADMIN_EMAIL ? "master_admin" : (user.globalRole || "member");
const isMasterAdmin = (user) => effectiveRole(user) === "master_admin";
const id = value => value?._id?.toString() || value?.toString();
const person = user => ({ id: id(user), name: user.name, email: user.email, username: user.username, globalRole: effectiveRole(user) });
const serializeCommunity = (community, memberCount) => ({
  id: id(community), name: community.name, inviteCode: community.inviteCode,
  admin: community.admin?.name ? { id: id(community.admin), name: community.admin.name, email: community.admin.email } : null,
  memberCount, createdAt: community.createdAt,
});
const notice = (userId, title, message, communityId) => ({ userIds: userId ? [userId] : [], title, message, communityId });

router.use(authenticate, (req, res, next) => {
  if (!["admin", "master_admin"].includes(effectiveRole(req.user))) return res.status(403).json({ message: "Admin access is required" });
  return next();
});

for (const parameter of ["userId", "communityId"]) {
  router.param(parameter, (req, res, next, value) => {
    if (!isValidObjectId(value)) return res.status(404).json({ message: "Record not found." });
    return next();
  });
}

function targetError(actor, target) {
  if (!target || target.deletedAt) return { status: 404, message: "User not found." };
  if (id(actor) === id(target)) return { status: 400, message: "You can’t modify your own account here." };
  if (isMasterAdmin(target) || (effectiveRole(target) === "admin" && !isMasterAdmin(actor))) {
    return { status: 403, message: "This admin account is protected." };
  }
  return null;
}

router.get("/overview", async (req, res) => {
  const [users, communities, membershipCounts] = await Promise.all([
    User.find({ deletedAt: null, guestCommunity: null }).select("name email username globalRole createdAt").sort({ name: 1 }).lean(),
    Community.find().populate("admin", "name email").sort({ name: 1 }).lean(),
    Membership.aggregate([{ $group: { _id: "$community", count: { $sum: 1 } } }]),
  ]);
  const counts = new Map(membershipCounts.map(row => [id(row._id), row.count]));
  return res.json({
    users: users.map(person),
    communities: communities.map(community => serializeCommunity(community, counts.get(id(community)) || 0)),
    canManageRoles: isMasterAdmin(req.user),
  });
});

router.get("/communities/:communityId", async (req, res) => {
  const community = await Community.findById(req.params.communityId).populate("admin", "name email");
  if (!community) return res.status(404).json({ message: "Community not found." });
  const roster = await Membership.find({ community: community._id })
    .populate({ path: "user", select: "name email username globalRole guestCommunity", match: { deletedAt: null } });
  const members = roster.filter(row => row.user).map(row => ({
    ...person(row.user), isGuest: Boolean(row.user.guestCommunity), role: row.role, isLead: id(row.user) === id(community.admin),
  })).sort((a, b) => Number(b.isLead) - Number(a.isLead) || a.name.localeCompare(b.name));
  return res.json({ community: serializeCommunity(community, members.length), members, canDeleteCommunity: isMasterAdmin(req.user) });
});

router.delete("/communities/:communityId", async (req, res) => {
  if (!isMasterAdmin(req.user)) return res.status(403).json({ message: "Only the master admin can delete a community." });

  const result = await Community.db.transaction(async session => {
    const community = await Community.findOneAndDelete({ _id: req.params.communityId }, { session });
    if (!community) return null;
    const filter = { community: community._id };
    const members = await Membership.find(filter).select("user").session(session);
    await Membership.deleteMany(filter, { session });
    await Fixture.deleteMany(filter, { session });
    await Notification.deleteMany(filter, { session });
    await User.deleteMany({ guestCommunity: community._id }, { session });
    return { community, recipients: [...new Set([req.user.id, id(community.admin), ...members.map(row => id(row.user))])] };
  });
  if (!result) return res.status(404).json({ message: "Community not found." });

  const { community, recipients } = result;
  const io = req.app.get("io");
  const room = `community:${community.id}`;
  io?.in(room).socketsLeave(room);
  io?.to(recipients.map(userId => `user:${userId}`)).emit("account:communities-updated", { id: community.id, removed: true, deleted: true });
  await publishAdminChange(req, { notices: [{
    userIds: recipients,
    title: "Community deleted",
    message: `${community.name} and its match history were deleted.`,
  }] });
  return res.json({ ok: true });
});

router.patch("/users/:userId/role", async (req, res) => {
  const { role } = req.body || {};
  if (!["member", "partner", "admin"].includes(role) || (role === "admin" && !isMasterAdmin(req.user))) {
    return res.status(403).json({ message: "You cannot assign that access level." });
  }
  const user = await User.findById(req.params.userId);
  if (user?.guestCommunity) return res.status(403).json({ message: "Guests cannot have platform access." });
  const error = targetError(req.user, user);
  if (error) return res.status(error.status).json({ message: error.message });
  if (effectiveRole(user) === role) return res.json({ user: person(user) });
  const updated = await User.findOneAndUpdate(
    { _id: user.id, deletedAt: null, ...(effectiveRole(user) === "member"
      ? { globalRole: { $in: [null, "member"] } } : { globalRole: user.globalRole }) }, { $set: { globalRole: role } }, { new: true },
  );
  if (!updated) return res.status(409).json({ message: "This account changed. Refresh and try again." });
  await publishAdminChange(req, {
    role, userId: updated.id, notices: [
      notice(req.user.id, "User role changed", `${updated.name} is now ${roles[role]}.`),
      notice(updated.id, "Your Footscape role changed", `Your access level is now ${roles[role]}.`),
    ],
  });
  return res.json({ user: person(updated) });
});

router.post("/communities/:communityId/members", async (req, res) => {
  const identifier = typeof req.body?.identifier === "string" ? req.body.identifier.trim().toLowerCase() : "";
  if (!identifier || identifier.length > 254) return res.status(400).json({ message: "Enter the player’s email or username." });
  const username = identifier.startsWith("@") ? identifier : `@${identifier}`;

  const result = await User.db.transaction(async session => {
    const community = await lockCommunity({ _id: req.params.communityId }, session);
    if (!community) return { status: 404, message: "Community not found." };
    // Claim a write on the account so concurrent account deletion also checks this membership.
    const user = await User.findOneAndUpdate(
      { deletedAt: null, guestCommunity: null, $or: [{ email: identifier }, { username }] },
      { $currentDate: { updatedAt: true } }, { session, new: true, timestamps: false },
    );
    if (!user) return { status: 404, message: "No active Footscape account matches that email or username." };
    const membership = await Membership.updateOne(
      { community: community.id, user: user.id }, { $setOnInsert: { role: "member" } }, { session, upsert: true },
    );
    return { community, user, added: Boolean(membership.upsertedCount) };
  });
  if (result.status) return res.status(result.status).json({ message: result.message });
  const { community, user, added } = result;
  if (!added) return res.status(409).json({ message: "This player is already a member." });
  await publishAdminChange(req, {
    userId: user.id, membership: { id: community.id }, notices: [
      notice(req.user.id, "Community member added", `${user.name} joined ${community.name}.`),
      ...([req.user.id, user.id].includes(id(community.admin)) ? [] : [notice(id(community.admin), "Community member added", `${user.name} joined ${community.name}.`, community.id)]),
      ...(user.id === req.user.id ? [] : [notice(user.id, "Added to a community", `You’ve been added to ${community.name}.`, community.id)]),
    ],
  });
  return res.status(201).json({ ok: true });
});

router.delete("/communities/:communityId/members/:userId", async (req, res) => {
  const result = await User.db.transaction(async session => {
    const community = await Community.findById(req.params.communityId).session(session);
    if (!community) return { status: 404, message: "Community not found." };
    if (id(community.admin) === req.params.userId.toLowerCase()) return { status: 400, message: "The community lead cannot be removed." };
    const removed = await Membership.findOneAndDelete({
      community: community.id, user: req.params.userId,
    }, { session }).populate("user", "name");
    if (!removed) return { status: 404, message: "This person is no longer a member." };
    const fixtures = await removeUpcomingAttendance(req.params.userId, [community.id], session);
    return { community, fixtures, name: removed.user?.name || "Player" };
  });
  if (result.status) return res.status(result.status).json({ message: result.message });
  const { community, fixtures, name } = result;
  await publishAdminChange(req, {
    userId: req.params.userId, membership: { id: community.id, removed: true }, fixtures, notices: [
      notice(req.user.id, "Community member removed", `${name} was removed from ${community.name}.`),
      ...(req.user.id === id(community.admin) ? [] : [notice(id(community.admin), "Community member removed", `${name} was removed from ${community.name}.`, community.id)]),
      ...(req.params.userId === req.user.id ? [] : [notice(req.params.userId, "Removed from a community", `You’re no longer a member of ${community.name}.`)]),
    ],
  });
  return res.json({ ok: true });
});

router.patch("/communities/:communityId/lead", async (req, res) => {
  const userId = req.body?.userId;
  if (!isValidObjectId(userId)) return res.status(400).json({ message: "Choose a current member." });
  const result = await User.db.transaction(async session => {
    const community = await Community.findById(req.params.communityId).session(session);
    if (!community) return { status: 404, message: "Community not found." };
    const previousLead = id(community.admin);
    if (userId === previousLead) return { community, previousLead, unchanged: true };
    const member = await Membership.findOne({ community: community.id, user: userId }).session(session);
    if (!member) return { status: 400, message: "Choose a current member." };
    const nextLead = await User.findOneAndUpdate(
      { _id: userId, deletedAt: null, guestCommunity: null }, { $currentDate: { updatedAt: true } }, { session, new: true, timestamps: false },
    );
    if (!nextLead) return { status: 404, message: "This account is no longer active." };
    community.admin = nextLead._id;
    await community.save({ session });
    await Membership.updateOne({ community: community.id, user: previousLead }, { $set: { role: "member" } }, { session });
    await Membership.updateOne({ _id: member.id }, { $set: { role: "admin" } }, { session });
    return { community, previousLead, nextLead };
  });
  if (result.status) return res.status(result.status).json({ message: result.message });
  if (result.unchanged) return res.json({ ok: true });
  const { community, previousLead, nextLead } = result;
  const io = req.app.get("io");
  io?.to(`user:${previousLead}`).emit("account:communities-updated", { id: community.id });
  await publishAdminChange(req, {
    userId: nextLead.id, membership: { id: community.id }, notices: [
      notice(req.user.id, "Community lead changed", `${nextLead.name} now leads ${community.name}.`),
      ...(previousLead === req.user.id ? [] : [notice(previousLead, "Community lead changed", `${nextLead.name} now leads ${community.name}.`, community.id)]),
      ...(nextLead.id === req.user.id ? [] : [notice(nextLead.id, "You’re now a community lead", `You now manage ${community.name}.`, community.id)]),
    ],
  });
  return res.json({ ok: true });
});

router.delete("/users/:userId", async (req, res) => {
  const result = await User.db.transaction(async session => {
    const user = await User.findById(req.params.userId).session(session);
    const error = targetError(req.user, user);
    if (error) return error;
    const leads = await Community.find({ admin: user.id }).select("name").session(session);
    if (leads.length) {
      return { status: 409, code: "COMMUNITY_LEAD",
        message: "Assign a new lead in each community below before deleting this account.",
        details: { communities: leads.map(community => ({ id: id(community), name: community.name })) } };
    }

    const memberships = await Membership.find({ user: user.id }).select("community").session(session);
    const communityIds = memberships.map(row => id(row.community));
    await User.updateOne({ _id: user.id }, {
      $set: { deletedAt: new Date(), name: "Former player", email: `deleted-${user.id}@users.invalid`, username: `@deleted-${user.id}`, globalRole: "member" },
      $unset: { passwordHash: "", emailVerifiedAt: "", googleSubject: "" },
      $inc: { sessionVersion: 1 },
    }, { session });
    await Membership.deleteMany({ user: user.id }, { session });
    await AuthOtp.deleteMany({ $or: [{ email: user.email }, { user: user.id }] }, { session });
    const fixtures = await removeUpcomingAttendance(user.id, communityIds, session);
    return { user, communityIds, fixtures };
  });
  if (result.status) {
    const { status, message, code, details } = result;
    return res.status(status).json({ message, code, details });
  }
  await publishAdminChange(req, {
    userId: result.user.id, deleted: result.communityIds, fixtures: result.fixtures, notices: [
      notice(req.user.id, "User account deleted", `${result.user.name}’s account was deleted. Completed match records were kept.`),
    ],
  });
  return res.json({ ok: true });
});

router.patch("/communities/:communityId", async (req, res) => {
  const { name, error } = validateCommunityName(req.body?.name);
  if (error) return res.status(400).json({ field: "name", message: error });
  const community = await Community.findByIdAndUpdate(req.params.communityId, { name }, { new: true, runValidators: true }).populate("admin", "name email");
  if (!community) return res.status(404).json({ message: "Community not found." });
  req.app.get("io")?.to(`community:${community.id}`).emit("community:details-updated", { id: community.id, name });
  await publishAdminChange(req, { notices: [
    notice(req.user.id, "Community renamed", `The community is now called ${name}.`),
    ...(!community.admin || req.user.id === id(community.admin) ? [] : [
      notice(id(community.admin), "Community renamed", `Your community is now called ${name}.`, id(community)),
    ]),
  ] });
  return res.json({ community: serializeCommunity(community) });
});

module.exports = router;
