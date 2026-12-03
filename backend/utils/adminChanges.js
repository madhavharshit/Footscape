const Fixture = require("../models/Fixture");
const { createNotifications } = require("./notifications");
const { serializeFixture } = require("./fixture");
const { changeRoster } = require("./roster");

async function removeUpcomingAttendance(userId, communityIds, session) {
  if (!communityIds.length) return [];
  const filter = {
    community: { $in: communityIds }, status: "scheduled", dateTime: { $gt: new Date() },
    $or: ["rsvp", "waitlist", "maybe", "declined", "teams.A", "teams.B"].map(field => ({ [field]: userId })),
  };
  const fixtures = await Fixture.find(filter).session(session);
  const changes = [];
  for (const fixture of fixtures) {
    const { roster, promoted } = changeRoster(fixture, { player: userId, response: "clear" });
    const updated = await Fixture.findOneAndUpdate(
      { _id: fixture.id, status: "scheduled", dateTime: { $gt: new Date() } },
      { $set: roster, $inc: { __v: 1 } },
      { new: true, session },
    );
    if (updated) changes.push({ fixture: serializeFixture(updated), promoted });
  }
  return changes;
}

async function publishAdminChange(req, { notices, userId, membership, role, deleted, fixtures = [] }) {
  const io = req.app.get("io");
  if (membership) {
    if (membership.removed) io?.in(`user:${userId}`).socketsLeave(`community:${membership.id}`);
    io?.to(`user:${userId}`).emit("account:communities-updated", membership);
    io?.to(`community:${membership.id}`).emit("community:members-updated");
  }
  if (role) {
    const sockets = io?.in(`user:${userId}`);
    if (role === "admin") sockets?.socketsJoin("admin:workspace");
    else sockets?.socketsLeave("admin:workspace");
    io?.to(`user:${userId}`).emit("account:role-updated", role);
  }
  if (deleted) {
    io?.to(`user:${userId}`).emit("account:deleted");
    io?.in(`user:${userId}`).disconnectSockets(true);
    for (const communityId of deleted) io?.to(`community:${communityId}`).emit("community:members-updated");
  }
  for (const { fixture, promoted } of fixtures) {
    io?.to(`community:${fixture.communityId}`).emit("fixture:updated", fixture);
    if (promoted.length) notices.push({
      userIds: promoted, communityId: fixture.communityId, fixtureId: fixture.id, type: "waitlist-promoted",
      title: "You’re in!", message: `A spot opened up for ${fixture.title}. You’re now confirmed.`,
    });
  }
  io?.to("admin:workspace").emit("admin:changed");
  await Promise.allSettled(notices.map(notice => createNotifications({ type: "admin-update", ...notice, io })))
    .then(results => {
      for (const result of results) {
        if (result.status === "rejected") console.error("Could not send admin notification:", result.reason.message);
      }
    });
}

module.exports = { removeUpcomingAttendance, publishAdminChange };
