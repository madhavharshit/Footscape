// Mounted after authentication on /users.
const router = require("express").Router();
const crypto = require("node:crypto");
const { rateLimit } = require("express-rate-limit");
const { isObjectIdOrHexString } = require("mongoose");
const MergeRequest = require("../models/MergeRequest");
const User = require("../models/User");
const Membership = require("../models/Membership");
const { emailConfigured, sendAuthOtp } = require("../utils/email");
const { migratePlayer, MigrationConflict, publishMigration } = require("../utils/migratePlayer");

const limit = rateLimit({ windowMs: 900000, limit: 6, keyGenerator: req => req.user.id,
  message: { message: "Too many requests. Try again in 15 minutes." } });
const digest = (...values) => crypto.createHmac("sha256", process.env.JWT_SECRET).update(JSON.stringify(values)).digest("hex");
const otp = () => crypto.randomInt(100000, 1000000).toString();
const active = { guestCommunity: null, deletedAt: null };
const eligible = user => user && user.globalRole === "member" && user.email !== "mittal.sawaransh@gmail.com";
const again = "Verification expired or the accounts changed. Request new codes.";

router.patch("/me/name", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > 80) return res.status(400).json({ message: "Enter a name of 1–80 characters." });
  const user = await User.findOneAndUpdate({ _id: req.user.id, ...active }, { $set: { name } }, { new: true, runValidators: true });
  if (!user) return res.status(404).json({ message: "Account unavailable." });
  const communities = await Membership.distinct("community", { user: user.id });
  const io = req.app.get("io");
  for (const id of communities) io?.to("community:" + id).emit("community:members-updated");
  io?.to("admin:workspace").emit("admin:changed");
  return res.json({ name: user.name, initials: user.initials });
});

router.post("/guests/link", async (req, res) => {
  const { guestId, communityId, targetId } = req.body || {};
  if (![guestId, communityId, targetId].every(isObjectIdOrHexString)) return res.status(400).json({ message: "Select a guest and a member." });
  const result = await User.db.transaction(async session => {
    const guest = await User.findOne({ _id: guestId, guestCommunity: communityId, deletedAt: null }).session(session);
    const actor = await Membership.findOne({ user: req.user.id, community: communityId }).session(session);
    if (!guest || !actor || (actor.role !== "admin" && guest.guestCreatedBy?.toString() !== req.user.id)) {
      throw new MigrationConflict("Only the guest’s creator or a community admin can link this guest.");
    }
    const member = await User.findOne({ _id: targetId, ...active }).session(session);
    if (!member || !await Membership.exists({ community: communityId, user: targetId }).session(session)) {
      throw new MigrationConflict("Choose a registered member of this community.");
    }
    return migratePlayer(guest, member, session);
  });
  publishMigration(req.app.get("io"), result);
  return res.json({ transferred: result.fixtures.length });
});

router.post("/merge/request", limit, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const target = req.user;
  if (!email || email === target.email) return res.status(400).json({ message: "Enter the email of a different account you own." });
  if (!emailConfigured()) return res.status(503).json({ message: "Email verification is unavailable." });
  const source = await User.findOne({ email, ...active });
  if (!eligible(source)) return res.status(400).json({ message: "Use an active player account without platform management privileges." });
  if (await MergeRequest.exists({ $or: [{ source: source.id }, { target: target.id }], updatedAt: { $gt: new Date(Date.now() - 60000) } })) {
    return res.status(429).json({ message: "Wait one minute before requesting new codes." });
  }
  const oldCode = otp();
  let newCode = otp();
  while (newCode === oldCode) newCode = otp();
  const challenge = new MergeRequest({
    source: source.id, target: target.id, sourceEmail: email, targetEmail: target.email,
    sourceVersion: source.sessionVersion, targetVersion: target.sessionVersion,
    expiresAt: new Date(Date.now() + 600000),
  });
  challenge.codes = digest(challenge.id, oldCode, newCode);
  await MergeRequest.deleteMany({ target: target.id });
  try {
    await challenge.save();
    await Promise.all([
      sendAuthOtp({ to: email, otherEmail: target.email, purpose: "mergeSource", code: oldCode }),
      sendAuthOtp({ to: target.email, otherEmail: email, purpose: "mergeTarget", code: newCode }),
    ]);
  } catch {
    await MergeRequest.deleteOne({ _id: challenge.id });
    return res.status(503).json({ message: "Could not deliver both codes. Try again later." });
  }
  return res.json({ id: challenge.id, source: email, target: target.email });
});

router.post("/merge/verify", async (req, res) => {
  const { id, oldCode, newCode } = req.body || {};
  if (!isObjectIdOrHexString(id) || ![oldCode, newCode].every(c => typeof c === "string" && /^\d{6}$/.test(c))) {
    return res.status(400).json({ message: "Enter both six-digit codes." });
  }
  const filter = { _id: id, target: req.user.id, targetVersion: req.user.sessionVersion,
    expiresAt: { $gt: new Date() }, attempts: { $lt: 5 }, proof: null };
  const proof = crypto.randomBytes(32).toString("hex");
  const verified = await MergeRequest.findOneAndUpdate({ ...filter, codes: digest(id, oldCode, newCode) },
    { $set: { proof: digest(proof), expiresAt: new Date(Date.now() + 300000) }, $unset: { codes: 1 } });
  if (!verified) {
    const attempt = await MergeRequest.updateOne(filter, { $inc: { attempts: 1 } });
    return res.status(400).json({ message: attempt.matchedCount ? "Check both codes and try again." : again });
  }
  return res.json({ proof });
});

router.post("/merge/confirm", async (req, res) => {
  const { id, proof, confirm } = req.body || {};
  if (confirm !== true || !isObjectIdOrHexString(id) || typeof proof !== "string") return res.status(400).json({ message: "Confirm the transfer." });
  const result = await User.db.transaction(async session => {
    const request = await MergeRequest.findOneAndDelete({ _id: id, target: req.user.id, proof: digest(proof),
      expiresAt: { $gt: new Date() } }, { session });
    if (!request) throw new MigrationConflict(again);
    const source = await User.findOne({ _id: request.source, email: request.sourceEmail, ...active }).session(session);
    const target = await User.findOne({ _id: request.target, email: request.targetEmail, ...active }).session(session);
    if (!eligible(source) || !target || source.sessionVersion !== request.sourceVersion ||
        target.sessionVersion !== request.targetVersion) throw new MigrationConflict(again);
    return migratePlayer(source, target, session);
  });
  publishMigration(req.app.get("io"), result);
  return res.json({ transferred: result.fixtures.length });
});

router.use((error, req, res, next) => {
  if (error instanceof MigrationConflict) return res.status(409).json({ message: error.message });
  return next(error);
});

module.exports = router;
