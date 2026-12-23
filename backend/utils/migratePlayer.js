const User = require("../models/User");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const Fixture = require("../models/Fixture");
const VenueMatch = require("../models/VenueMatch");
const Venue = require("../models/Venue");
const Notification = require("../models/Notification");
const AuthOtp = require("../models/AuthOtp");
const MergeRequest = require("../models/MergeRequest");
const { idOf, serializeFixture } = require("./fixture");

class MigrationConflict extends Error {}

function migrateRoster(match, from, to) {
  const replace = id => idOf(id) === from ? to : idOf(id);
  const unique = ids => [...new Set(ids.map(replace))];
  const a = unique(match.teams.A), b = unique(match.teams.B);
  if (a.includes(to) && b.includes(to)) {
    throw new MigrationConflict("Both players are on opposite sides in " + (match.title || "a venue match") + ". Resolve the team conflict before linking.");
  }
  match.teams.A = a;
  match.teams.B = b;
  const stats = new Map();
  for (const entry of match.stats) {
    const player = replace(entry.player);
    const row = stats.get(player) || { player, goals: 0, assists: 0 };
    row.goals += entry.goals;
    row.assists += entry.assists;
    stats.set(player, row);
  }
  match.stats = [...stats.values()];
  if (!match.community) return; // Venue result
  match.createdBy = replace(match.createdBy);
  if (match.potmWinner) match.potmWinner = replace(match.potmWinner);
  const assigned = new Set([...a, ...b]);
  for (const field of ["rsvp", "waitlist", "maybe", "declined"]) {
    match[field] = unique(match[field]).filter(id => field === "rsvp" || !assigned.has(id));
    match[field].forEach(id => assigned.add(idOf(id)));
  }
  match.waitlistOrigin = unique(match.waitlistOrigin).filter(id => match.rsvp.some(p => idOf(p) === id));
  if (Object.hasOwn(match.positions || {}, from)) {
    const positions = { ...match.positions };
    positions[to] ??= positions[from];
    delete positions[from];
    match.positions = positions;
  }
  for (const side of ["A", "B"]) if (match.captains?.[side] === from) match.captains[side] = to;
  for (const event of match.events) if (idOf(event.player) === from) event.player = to;
  for (const kick of match.shootout?.kicks || []) if (idOf(kick.player) === from) kick.player = to;
  if (match.mvpWinner) match.mvpWinner = replace(match.mvpWinner);
  const picks = new Map();
  for (const b of match.mvpBallots || []) {
    const voter = replace(b.voter), nominee = replace(b.nominee);
    if (voter !== nominee && (!picks.has(voter) || idOf(b.voter) === to)) picks.set(voter, { voter, nominee });
  }
  match.mvpBallots = [...picks.values()];
  const ballots = new Map();
  for (const ballot of match.ballots) {
    const voter = replace(ballot.voter), nominee = replace(ballot.nominee);
    if (voter !== nominee && (!ballots.has(voter) || idOf(ballot.voter) === to)) ballots.set(voter, { voter, nominee });
  }
  match.ballots = [...ballots.values()];
}

async function migratePlayer(source, target, session) {
  const from = source.id, to = target.id;
  const scope = source.guestCommunity ? { community: source.guestCommunity } : {};
  if (from === to || target.guestCommunity || source.deletedAt || target.deletedAt) throw new MigrationConflict("Accounts unavailable.");
  const memberships = await Membership.find({ user: from }).session(session);
  const communities = new Set();
  for (const row of memberships) {
    if (source.guestCommunity && (idOf(row.community) !== idOf(source.guestCommunity) || row.role !== "member")) {
      throw new MigrationConflict("Unexpected guest membership. Contact a community admin.");
    }
    communities.add(idOf(row.community));
    const existing = await Membership.findOne({ community: row.community, user: to }).session(session);
    if (existing) {
      if (row.role === "admin" || (row.role === "moderator" && existing.role === "member")) existing.role = row.role;
      if (!existing.nickname && row.nickname) existing.nickname = row.nickname;
      existing.updatedAt = new Date();
      await existing.save({ session });
      await row.deleteOne({ session });
    } else {
      if (source.guestCommunity) throw new MigrationConflict("Choose a registered member of this community.");
      row.user = to;
      await row.save({ session });
    }
  }
  const fields = ["createdBy", "teams.A", "teams.B", "rsvp", "maybe", "declined", "waitlist", "waitlistOrigin",
    "stats.player", "events.player", "potmWinner", "mvpWinner", "mvpBallots.voter", "mvpBallots.nominee", "ballots.voter", "ballots.nominee", "captains.A", "captains.B"];
  const fixtures = await Fixture.find({ ...scope, $or: fields.map(field => ({ [field]: from })) }).session(session);
  for (const fixture of fixtures) {
    communities.add(idOf(fixture.community));
    migrateRoster(fixture, from, to);
    await fixture.save({ session });
  }

  if (!source.guestCommunity) {
    await User.updateMany({ guestCreatedBy: from }, { $set: { guestCreatedBy: to } }, { session });
    await Community.updateMany({ admin: from }, { $set: { admin: to } }, { session });
    await Venue.updateMany({ createdBy: from }, { $set: { createdBy: to } }, { session });
    const venues = await VenueMatch.find({ $or: ["createdBy", "bookings.user", "result.teams.A", "result.teams.B",
      "result.stats.player"].map(field => ({ [field]: from })) }).session(session);
    for (const match of venues) {
      const active = match.bookings.filter(b => b.status !== "cancelled" && [from, to].includes(idOf(b.user)));
      if (active.length > 1) throw new MigrationConflict("Both accounts have bookings for " + match.title + ". Resolve the duplicate bookings first.");
      if (idOf(match.createdBy) === from) match.createdBy = to;
      for (const booking of match.bookings) if (idOf(booking.user) === from) booking.user = to;
      if (match.result) migrateRoster(match.result, from, to);
      await match.save({ session });
    }
    await Notification.updateMany({ user: from }, { $set: { user: to } }, { session });
    await AuthOtp.deleteMany({ $or: [{ user: from }, { email: source.email }] }, { session });
    await MergeRequest.deleteMany({ $or: [{ source: from }, { target: from }] }, { session });
  } else {
    await Notification.deleteMany({ user: from }, { session });
  }
  // Make concurrent password resets, account removals and competing merges conflict.
  const retained = await User.updateOne({ _id: to, deletedAt: null }, { $currentDate: { updatedAt: true } }, { session, timestamps: false });
  const removed = await User.deleteOne({ _id: from }, { session });
  if (!retained.matchedCount || !removed.deletedCount) throw new MigrationConflict("Accounts changed. Try again.");
  return { from, to, fixtures, communities: [...communities] };
}

function publishMigration(io, { from, to, fixtures, communities }) {
  if (!io) return;
  io.to("user:" + from).emit("account:deleted");
  io.in("user:" + from).disconnectSockets(true);
  io.to("user:" + to).emit("account:communities-updated", {});
  for (const id of communities) io.to("community:" + id).emit("community:members-updated");
  for (const match of fixtures) io.to("community:" + match.community).emit("fixture:updated", serializeFixture(match));
  io.to("admin:workspace").emit("admin:changed");
}

module.exports = { migratePlayer, migrateRoster, MigrationConflict, publishMigration };
