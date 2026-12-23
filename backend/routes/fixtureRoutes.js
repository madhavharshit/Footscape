const express = require("express");
const Fixture = require("../models/Fixture");
const Notification = require("../models/Notification");
const { isObjectIdOrHexString } = require("mongoose");
const Membership = require("../models/Membership");
const User = require("../models/User");
const authenticate = require("../middleware/authenticate");
const { canManageFixtures } = require("../utils/communityRoles.mjs");
const { lockCommunity } = require("../utils/communityWrite");
const { newGuest, saveGuest } = require("../utils/guest");
const { scoreFromPlay, idOf, populateFixture, serializeFixture, forMember, voteDeadline, VOTING_WINDOW_MS } = require("../utils/fixture");
const { assignConfirmedTeams, changeRoster, validCapacity } = require("../utils/roster");
const { createNotifications, serializeNotification } = require("../utils/notifications");
const { outcomeForScore, scoreForFixture } = require("../utils/playerStatistics");
const { shootoutState } = require("../utils/shootout");
const { availableTakers } = require("../utils/penaltyRotation.mjs");

const { formats, sideSize, place } = require("../utils/pitch.mjs");
const { voteChoiceKey } = require("../utils/shareKey");
const router = express.Router();
router.use(authenticate);

async function membershipFor(userId, communityId) {
  return Membership.findOne({ user: userId, community: communityId });
}

function emitFixture(req, fixture) {
  req.app.get("io")?.to(`community:${fixture.communityId}`).emit("fixture:updated", fixture);
}

// Authorship is historical. A demoted organizer loses match controls too.
const canHost = membership => canManageFixtures(membership?.role);
const beforeKickoff = fixture => fixture.status === "scheduled" && !fixture.startedAt;
const rosterVersion = fixture => fixture.__v ?? { $exists: false };
const kickoffTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

function fixtureDetails(body, existing) {
  const title = typeof body.title === "string" ? body.title.trim() : body.title ?? existing?.title;
  const venue = typeof body.venue === "string" ? body.venue.trim() : body.venue ?? existing?.venue ?? "";
  const description = typeof body.description === "string" ? body.description.trim() : body.description ?? existing?.description ?? "";
  const duration = body.duration ?? existing?.duration ?? 90;
  const dateTime = body.dateTime === undefined ? existing?.dateTime : typeof body.dateTime === "string" ? new Date(body.dateTime) : null;
  const playersPerSide = body.playersPerSide === undefined ? existing?.playersPerSide ?? null : body.playersPerSide;
  const liveTracking = body.liveTracking === undefined ? existing?.liveTracking !== false : body.liveTracking;
  if (typeof title !== "string" || !title || title.length > 120) return { error: "Enter a match name of up to 120 characters." };
  if (typeof venue !== "string" || typeof description !== "string") return { error: "Enter a valid location and description." };
  if (!Number.isFinite(dateTime?.getTime())) return { error: "Choose a valid date and start time." };
  if (dateTime.getTime() !== existing?.dateTime.getTime()) {
    if (existing?.status === "completed") {
      if (dateTime > (existing.endedAt || new Date())) return { error: "Choose a kickoff before the match ended." };
    } else if (dateTime <= new Date()) return { error: "Choose a start time in the future." };
  }
  if (!Number.isInteger(duration) || duration < 1 || duration > 360) return { error: "Choose a match duration from 1 to 360 minutes." };
  if (body.playersPerSide !== undefined && (!Number.isInteger(playersPerSide) || playersPerSide < 1 || playersPerSide > 50)) {
    return { error: "Enter between 1 and 50 players per side." };
  }
  if (typeof liveTracking !== "boolean") return { error: "Choose whether to use live tracking." };
  const category = body.category === undefined ? existing?.category ?? "season" : body.category;
  if (!["season", "friendly"].includes(category)) return { error: "Choose a season match or a friendly." };
  return { title, duration, dateTime, venue, description, playersPerSide, liveTracking, category };
}

async function notifyFixture(req, fixture, type, title, message, participants) {
  try {
    const user = { $ne: req.user._id };
    if (participants) user.$in = participants;
    const members = await Membership.find({ community: fixture.community, user }).select("user");
    await createNotifications({
      userIds: members.map(member => member.user), communityId: fixture.community, fixtureId: fixture._id,
      type, title, message: message.slice(0, 280), io: req.app.get("io"),
    });
  } catch (error) {
    console.error("Could not send fixture notifications:", error.message);
  }
}

function notifyFullTime(req, fixture) {
  const pens = fixture.shootout && shootoutState(fixture.shootout.kicks);
  return notifyFixture(req, fixture, "fixture-completed", "Full time · Match recap",
    `${fixture.title} · Team A ${fixture.result.scoreA} – ${fixture.result.scoreB} Team B` +
      (pens ? ` · Team ${pens.winner} wins on penalties (${pens.score.A}–${pens.score.B})` : ""),
    [...fixture.teams.A, ...fixture.teams.B]);
}

function notifyPromotions(req, fixture, promoted) {
  if (!promoted.length) return;
  return createNotifications({
    userIds: promoted, communityId: fixture.community, fixtureId: fixture._id,
    type: "waitlist-promoted", title: "You’re in!",
    message: `A spot opened up for ${fixture.title}. You’re now confirmed.`,
    io: req.app.get("io"),
  }).catch(error => console.error("Could not notify promoted players:", error.message));
}

function rosterConflict(res) {
  return res.status(409).json({ message: "The match changed while saving. Please try again." });
}

async function updateRoster(req, res, change, changingCapacity = false) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const fixture = await Fixture.findById(req.params.fixtureId);
    if (!fixture) return res.status(404).json({ message: "Fixture not found" });

    const membership = await membershipFor(req.user._id, fixture.community);
    if (!membership || (changingCapacity && !canHost(membership))) {
      return res.status(403).json({ message: changingCapacity ? "Only community admins and moderators can change the player limit." : "You are not a member of this community" });
    }
    if (!beforeKickoff(fixture)) {
      return res.status(409).json({ message: "Team selection closes at kickoff." });
    }
    if (changingCapacity && fixture.playersPerSide != null) {
      return res.status(409).json({ message: "Edit the match format to change the player limit." });
    }
    if (change.capacity != null && change.capacity < fixture.rsvp.length) {
      return res.status(400).json({ message: "The player limit can’t be below the current number of confirmed players." });
    }

    const { roster, promoted, error } = changeRoster(fixture, change);
    if (error) return res.status(409).json({ message: error });
    // Both RSVP and team writes claim the same version so one cannot undo the other.
    const updated = await Fixture.findOneAndUpdate({
      _id: fixture._id, __v: rosterVersion(fixture), status: "scheduled", startedAt: null,
    }, { $set: roster, $inc: { __v: 1 } }, { new: true });
    if (!updated) continue;

    const result = serializeFixture(updated);
    emitFixture(req, result);
    await notifyPromotions(req, fixture, promoted);
    return res.json({ fixture: result });
  }
  return rosterConflict(res);
}

function elapsedSeconds(fixture) {
  if (!fixture.startedAt || fixture.liveTracking === false) return 0;
  const timer = fixture.timer || {};
  const until = timer.paused && timer.pausedAt ? new Date(timer.pausedAt).getTime()
    : fixture.status === "completed" ? (fixture.endedAt || fixture.startedAt).getTime() : Date.now();
  return Math.max(0, Math.floor((until - fixture.startedAt.getTime()) / 1000) - (timer.pausedDurationSeconds || 0));
}

function goalMessage(playerName, time) {
  const options = [
    `${playerName} finds the net at ${time}.`,
    `Goal! ${playerName} strikes in the ${time}.`,
    `${playerName} puts it away — ${time}.`,
    `A clinical finish from ${playerName} at ${time}.`,
  ];
  return options[Math.floor(Math.random() * options.length)];
}

const cardNames = {
  "yellow-card": "yellow card",
  "second-yellow": "second yellow card",
  "red-card": "straight red card",
};

function discipline(fixture, playerId) {
  const cards = fixture.events.filter(event => !event.overturned && idOf(event.player) === playerId && Object.hasOwn(cardNames, event.type));
  const yellows = cards.filter(event => event.type !== "red-card").length;
  return { yellows, sentOff: yellows >= 2 || cards.some(event => event.type === "red-card") };
}

async function recordOverturn(fixture, playerId, event) {
  const player = await User.findById(playerId).select("name");
  const name = player?.name || "the player";
  const cardName = cardNames[event?.type];
  const wasSentOff = cardName && discipline(fixture, playerId).sentOff;
  if (event) event.overturned = true;

  let message = `The referee disallows the goal by ${name}. The score has been corrected.`;
  if (cardName) {
    const dismissalLifted = wasSentOff && !discipline(fixture, playerId).sentOff;
    message = `After review, the referee withdraws the ${cardName} shown to ${name}.`;
    if (dismissalLifted) message += " The dismissal is lifted.";
  }
  fixture.events.push({
    type: cardName ? "card-revoked" : "goal-disallowed", player: playerId, message,
    elapsedSeconds: elapsedSeconds(fixture), reverses: event?._id,
  });
  return message;
}

// A late live request must never become a correction after the final whistle.
function editError(fixture, membership, req, detailsOnly = false) {
  if (fixture.shootout && !detailsOnly) {
    return { status: 409, message: "The score and lineup are locked once penalties begin." };
  }
  const revision = req.body?.correctionRevision;
  if (fixture.status === "scheduled" && revision === undefined) return null;
  if (fixture.status !== "completed" || revision === undefined) return { status: 409, message: "This match is closed." };
  if (membership?.role !== "admin") return { status: 403, message: "Only community admins can correct past matches." };
  if (revision !== (fixture.__v ?? 0)) return { status: 409, message: "The result changed. Check the latest recap and try again." };
  return null;
}

function canScore(req, res, fixture, membership) {
  if (!canHost(membership)) {
    res.status(403).json({ message: "Only community admins and moderators can record events." });
    return false;
  }
  const error = editError(fixture, membership, req);
  if (error) {
    res.status(error.status).json({ message: error.message });
    return false;
  }
  return fixture.status === "completed" || ensureStarted(res, fixture);
}

function resultFromPlay(fixture) {
  const score = scoreFromPlay(fixture);
  return { scoreA: score.a, scoreB: score.b, outcome: outcomeForScore(score) };
}

function ensureEditable(res, fixture) {
  if (fixture.status !== "scheduled") {
    res.status(409).json({ message: "This match is closed." });
    return false;
  }
  return true;
}

function ensureStarted(res, fixture) {
  if (!ensureEditable(res, fixture)) return false;
  if (fixture.liveTracking === false) {
    if (fixture.dateTime > new Date()) {
      res.status(409).json({ message: "Scoring opens at the scheduled kickoff." });
      return false;
    }
    return true;
  }
  if (fixture.startedAt) return true;
  res.status(409).json({ message: "Start the match timer first." });
  return false;
}

router.get("/community/:communityId", async (req, res, next) => {
  try {
    if (!await membershipFor(req.user._id, req.params.communityId)) return res.status(403).json({ message: "You are not a member of this community" });
    const fixtures = await populateFixture(Fixture.find({ community: req.params.communityId }).sort({ dateTime: -1 }));
    return res.json({ fixtures: fixtures.map(fixture => forMember(fixture, req.user._id)) });
  } catch (error) { return next(error); }
});

router.post("/community/:communityId", async (req, res, next) => {
  try {
    const membership = await membershipFor(req.user._id, req.params.communityId);
    if (!canHost(membership)) return res.status(403).json({ message: "Only community admins and moderators can create fixtures." });
    const details = fixtureDetails(req.body || {});
    if (details.error) return res.status(400).json({ message: details.error });
    const capacity = details.playersPerSide == null ? req.body?.capacity ?? null : details.playersPerSide * 2;
    if (!validCapacity(capacity)) return res.status(400).json({ message: "Enter a player limit from 1 to 100, or leave it unlimited." });
    const fixture = await Fixture.db.transaction(async session => {
      const community = await lockCommunity({ _id: req.params.communityId }, session);
      if (!community) return null;
      const currentMembership = await Membership.findOne({ user: req.user._id, community: community._id }).session(session);
      if (!canHost(currentMembership)) return null;
      const [created] = await Fixture.create([{ community: community._id, createdBy: req.user._id,
        ...details, capacity }], { session });
      return created;
    });
    if (!fixture) return res.status(403).json({ message: "Only community admins and moderators can create fixtures." });
    const result = serializeFixture(fixture);
    emitFixture(req, result);
    await notifyFixture(req, fixture, "fixture-created", "New fixture announced",
      `${result.title} has been added to your community fixtures.`);
    return res.status(201).json({ fixture: result });
  } catch (error) { return next(error); }
});

router.patch("/:fixtureId", async (req, res) => {
  const fixture = await Fixture.findById(req.params.fixtureId);
  if (!fixture) return res.status(404).json({ message: "Fixture not found" });
  const membership = await membershipFor(req.user._id, fixture.community);
  if (!canHost(membership)) {
    return res.status(403).json({ message: "Only community admins and moderators can edit this match." });
  }
  const denied = editError(fixture, membership, req, true);
  if (denied) return res.status(denied.status).json({ message: denied.message });
  const correcting = fixture.status === "completed";
  if (!correcting && !beforeKickoff(fixture)) return res.status(409).json({ message: "Match details can only be edited before kickoff." });

  const details = fixtureDetails(req.body || {}, fixture);
  if (details.error) return res.status(400).json({ message: details.error });
  if (correcting && details.liveTracking !== (fixture.liveTracking !== false)) {
    return res.status(409).json({ message: "The original timing mode is part of the match record." });
  }
  const { playersPerSide } = details;
  const formatChanged = playersPerSide !== (fixture.playersPerSide ?? null);
  if (fixture.shootout && formatChanged) return res.status(409).json({ message: "Team size is locked after penalties." });
  if (!correcting && formatChanged && fixture.lineupLocked) return res.status(409).json({ message: "Reopen the lineup before resizing." });
  if (formatChanged && (fixture.rsvp.length > playersPerSide * 2 || Math.max(fixture.teams.A.length, fixture.teams.B.length) > playersPerSide)) {
    return res.status(400).json({ message: "The new format needs room for confirmed players and both assigned teams." });
  }
  const timeChanged = details.dateTime.getTime() !== fixture.dateTime.getTime();
  const changes = [
    details.category !== (fixture.category ?? "season") && "match category",
    timeChanged && "start time", details.title !== fixture.title && "match name",
    details.venue !== (fixture.venue ?? "") && "location", details.duration !== fixture.duration && "duration",
    formatChanged && "team size", details.description !== (fixture.description ?? "") && "match notes",
    details.liveTracking !== (fixture.liveTracking !== false) && "tracking mode",
  ].filter(Boolean);
  if (!changes.length) return res.json({ fixture: serializeFixture(fixture) });

  const { roster, promoted } = formatChanged ? changeRoster(fixture, { capacity: playersPerSide * 2, playersPerSide }) : { roster: {}, promoted: [] };
  const updated = await Fixture.findOneAndUpdate(
    { _id: fixture._id, __v: rosterVersion(fixture), status: fixture.status, ...(!correcting && { startedAt: null }) },
    { $set: { ...details, ...roster }, $inc: { __v: 1 } }, { new: true, runValidators: true },
  );
  if (!updated) return rosterConflict(res);
  const result = serializeFixture(updated);
  emitFixture(req, result);
  if (correcting) return res.json({ fixture: result });
  const time = timeChanged ? ` New time: ${kickoffTime.format(updated.dateTime)} IST.` : "";
  await Promise.all([
    notifyFixture(req, updated, "fixture-updated", "Match details updated",
      `${updated.title} · Updated ${changes.join(", ")}.${time}`),
    notifyPromotions(req, updated, promoted),
  ]);
  return res.json({ fixture: result });
});

async function changeKickoff(req, res, cancelling) {
  const fixture = await Fixture.findById(req.params.fixtureId);
  if (!fixture) return res.status(404).json({ message: "Fixture not found" });
  const membership = await membershipFor(req.user._id, fixture.community);
  if (cancelling && membership?.role !== "admin") return res.status(403).json({ message: "Only community admins can call off matches." });
  if (!canHost(membership)) {
    return res.status(403).json({ message: "Only community admins and moderators can control kickoff." });
  }
  if (!cancelling && fixture.liveTracking === false) {
    return res.status(409).json({ message: "Live tracking is off for this match." });
  }
  if (fixture.status === "scheduled" && fixture.startedAt && !cancelling) return res.json({ fixture: serializeFixture(fixture) });
  if (fixture.status === "cancelled" && cancelling) return res.json({ fixture: serializeFixture(fixture) });
  if (!beforeKickoff(fixture)) return res.status(409).json({ message: "This match has already started or is closed." });

  const now = new Date();
  const teams = cancelling ? undefined : assignConfirmedTeams(fixture);
  if (!cancelling && !teams) return res.status(409).json({ message: "Make room for all confirmed players on the teams before kickoff." });
  const changes = cancelling ? { status: "cancelled", endedAt: now }
    : { startedAt: now, teams, timer: { paused: false, pausedAt: null, pausedDurationSeconds: 0 } };
  const updated = await Fixture.findOneAndUpdate(
    { _id: fixture._id, __v: rosterVersion(fixture), status: "scheduled", startedAt: null },
    { $set: changes, $inc: { __v: 1 } }, { new: true },
  );
  if (!updated) return rosterConflict(res);
  const result = serializeFixture(updated);
  emitFixture(req, result);
  if (cancelling) await notifyFixture(req, updated, "fixture-cancelled", "Match called off",
    `${updated.title} scheduled for ${kickoffTime.format(updated.dateTime)} IST was called off by the host.`);
  return res.json({ fixture: result });
}

router.patch("/:fixtureId/start", (req, res) => changeKickoff(req, res, false));
router.patch("/:fixtureId/cancel", (req, res) => changeKickoff(req, res, true));

router.get("/:fixtureId", async (req, res, next) => {
  try {
    const fixture = await populateFixture(Fixture.findById(req.params.fixtureId));
    if (!fixture) return res.status(404).json({ message: "Fixture not found" });
    if (!await membershipFor(req.user._id, fixture.community)) return res.status(403).json({ message: "You are not a member of this community" });
    return res.json({ fixture: forMember(fixture, req.user._id) });
  } catch (error) { return next(error); }
});

// The official award is separate from ballots. A concurrent vote or lineup
// edit must never silently replace the selected winner.
const { mvpSide } = require("../utils/potm.mjs");
const { mvpSummary } = require("../utils/fixture");

for (const award of ["potm", "mvp"]) {
router.patch("/:fixtureId/" + award + "/final", async (req, res) => {
  const nominee = req.body?.playerId;
  const fixture = await Fixture.findById(req.params.fixtureId);
  if (!fixture) return res.status(404).json({ message: "Fixture not found." });
  const member = await membershipFor(req.user._id, fixture.community);
  if (!member || (member.role !== "admin" && (!canHost(member) || idOf(fixture.createdBy) !== idOf(req.user))))
    return res.status(403).json({ message: "Only the host or a community admin can decide awards." });
  if (fixture.status !== "completed") return res.status(409).json({ message: "Finish the match first." });
  const side = teamOf(fixture, nominee);
  if (!side) return res.status(400).json({ message: "Choose a player from this match." });
  const field = award + "Winner";
  if (fixture[field] || req.body.revision !== (fixture.__v ?? 0)) return rosterConflict(res);
  if (award === "mvp" && mvpSide(serializeFixture(fixture), Date.now()) !== side)
    return res.status(409).json({ message: "Decide POTM first, then choose from the other team." });
  const changes = { [field]: nominee };
  if (award === "potm") {
    changes.potmDecidedAt = new Date();
    if (teamOf(fixture, idOf(fixture.mvpWinner)) === side) changes.mvpWinner = null;
  }
  const updated = await Fixture.findOneAndUpdate(
    { _id: fixture._id, status: "completed", __v: rosterVersion(fixture), [field]: null },
    { $set: changes, $inc: { __v: 1 } }, { new: true, runValidators: true });
  if (!updated) return rosterConflict(res);
  emitFixture(req, serializeFixture(updated));
  return res.json({ fixture: forMember(updated, req.user._id) });
});

router.patch("/:fixtureId/" + award, async (req, res) => {
  const mvp = award === "mvp";
  const field = mvp ? "mvpBallots" : "ballots";
  const { playerId, choiceKey } = req.body || {};
  const shared = typeof choiceKey === "string";
  if (shared ? !/^[a-f0-9]{32}$/.test(choiceKey) : typeof playerId !== "string" || !isObjectIdOrHexString(playerId)) {
    return res.status(400).json({ message: "Choose a player from this match." });
  }
  const voter = idOf(req.user);
  // Retry on competing ballots and re-check eligibility against the latest roster.
  for (let attempt = 0; attempt < 8; attempt++) {
    const fixture = await Fixture.findById(req.params.fixtureId);
    if (!fixture) return res.status(404).json({ message: "Fixture not found." });
    const participants = new Set([...fixture.teams.A, ...fixture.teams.B].map(idOf));
    // Members can use player IDs. Link visitors can only submit a choice
    // from this match and must never receive the member fixture in response.
    const nominee = shared ? [...participants].find(id => voteChoiceKey(fixture.id, id) === choiceKey) : playerId;
    if (shared ? !nominee : !await membershipFor(req.user._id, fixture.community)) {
      return res.status(403).json({ message: "Open the latest match link to vote." });
    }
    if (mvp) {
      const side = teamOf(fixture, voter);
      const eligible = mvpSide(serializeFixture(fixture), Date.now());
      if (!side || teamOf(fixture, nominee) !== side || (eligible && eligible !== side))
        return res.status(403).json({ message: "Vote for a teammate on the eligible side." });
    }
    if (mvp ? fixture.mvpWinner : fixture.potmDecidedAt) return res.status(409).json({ message: "The final decision has closed voting." });
    const deadline = mvp ? mvpSummary(fixture).closesAt : voteDeadline(fixture);
    if (!deadline || deadline.getTime() <= Date.now()) {
      return res.status(409).json({ message: "Voting is open for 24 hours after full-time." });
    }
    if (nominee === voter || !participants.has(nominee)) {
      return res.status(400).json({ message: "Choose another player from either team." });
    }
    const ballots = (fixture[field] || []).filter(item => idOf(item.voter) !== voter);
    ballots.push({ voter, nominee });
    const updated = await Fixture.findOneAndUpdate(
      { _id: fixture._id, __v: rosterVersion(fixture), status: "completed",
        [mvp ? "mvpWinner" : "potmDecidedAt"]: null, endedAt: { $gt: new Date(Date.now() - VOTING_WINDOW_MS) } },
      { $set: { [field]: ballots }, $inc: { __v: 1 } }, { new: true, runValidators: true },
    );
    if (!updated) continue;
    emitFixture(req, serializeFixture(updated));
    if (shared) return res.json({ choiceKey });
    return res.json({ fixture: forMember(updated, voter) });
  }
  return rosterConflict(res);
});
}

router.patch("/:fixtureId/category", async (req, res) => {
  const fixture = await Fixture.findById(req.params.fixtureId);
  if (!fixture) return res.status(404).json({ message: "Fixture not found." });
  const membership = await membershipFor(req.user._id, fixture.community);
  if (membership?.role !== "admin") return res.status(403).json({ message: "Only community admins can reclassify results." });
  const category = req.body?.category;
  if (!["season", "friendly"].includes(category)) return res.status(400).json({ message: "Invalid match category." });
  if (fixture.status !== "completed") return res.status(409).json({ message: "Only completed matches can be reclassified." });
  const updated = await Fixture.findOneAndUpdate(
    { _id: fixture._id, __v: rosterVersion(fixture), status: "completed" },
    { $set: { category }, $inc: { __v: 1 } }, { new: true, runValidators: true },
  );
  if (!updated) return rosterConflict(res);
  emitFixture(req, serializeFixture(updated));
  return res.json({ fixture: forMember(updated, req.user._id) });
});

function preserveEventSides(fixture, changes) {
  if (!changes.teams || !fixture.events?.some(e => e.player && !e.team)) return;
  for (const event of fixture.events) {
    if (event.player && !event.team) event.team = teamOf(fixture, idOf(event.player));
  }
  changes.events = fixture.events;
}

function prepareRosterEdit(fixture, changes) {
  preserveEventSides(fixture, changes);
  if (fixture.status !== "completed" || !changes.teams) return;
  const participants = new Set([...changes.teams.A, ...changes.teams.B].map(idOf));
  // Removing an incorrectly listed winner requires a new decision, never a reopened vote.
  if (fixture.potmWinner && !participants.has(idOf(fixture.potmWinner))) changes.potmWinner = null;
  const sideOf = player => teamOf(changes, idOf(player));
  changes.mvpBallots = (fixture.mvpBallots || []).filter(b => sideOf(b.voter) && sideOf(b.voter) === sideOf(b.nominee));
  if (fixture.mvpWinner && (!sideOf(fixture.mvpWinner) ||
      sideOf(fixture.mvpWinner) !== teamOf(fixture, idOf(fixture.mvpWinner)) ||
      sideOf(fixture.mvpWinner) === sideOf(fixture.potmWinner))) changes.mvpWinner = null;
  changes.ballots = fixture.ballots.filter(b => participants.has(idOf(b.nominee)));
  changes.stats = fixture.stats.filter(s => participants.has(idOf(s.player)));
  changes.result = resultFromPlay({ teams: changes.teams, stats: changes.stats, events: fixture.events });
}

function teamOf(fixture, id) {
  return ["A", "B"].find(side => fixture.teams[side].some(player => idOf(player) === id));
}

router.patch("/:fixtureId/lineup", async (req, res) => {
  const f = await Fixture.findById(req.params.fixtureId);
  if (!f) return res.status(404).json({ message: "Fixture unavailable." });
  const membership = await membershipFor(req.user._id, f.community);
  if (!canHost(membership)) {
    return res.status(403).json({ message: "Only community admins and moderators can manage the lineup." });
  }
  const { revision, locked, side, targetSide = side, captain, formation, player, slot } = req.body || {};
  const error = editError(f, membership, req);
  if (error) return res.status(error.status).json({ message: error.message });
  if (((f.startedAt || f.status === "completed") && typeof locked === "boolean") || revision !== (f.__v ?? 0)) return rosterConflict(res);
  const changes = {};
  if (typeof locked === "boolean") {
    if (locked && (!f.teams.A.length || !f.teams.B.length || f.teams.A.length + f.teams.B.length !== f.rsvp.length)) {
      return res.status(409).json({ message: "Assign all confirmed players and fill both sides before locking." });
    }
    changes.lineupLocked = locked;
  } else {
    if ((f.status !== "completed" && f.lineupLocked && !f.startedAt) || !["A","B"].includes(side)) return rosterConflict(res);
    const ids = f.teams[side].map(idOf);
    const size = sideSize(f);
    if (captain === "" || ids.includes(captain)) changes.captains = { A: f.captains?.A, B: f.captains?.B, [side]: captain };
    else if (formats(size).includes(formation)) changes.formations = { A: f.formations?.A, B: f.formations?.B, [side]: formation };
    else if (ids.includes(player) && ["A","B"].includes(targetSide) && Number.isInteger(slot) && slot >= 0 && slot < size) {
      // Both sides move in one versioned write. Keep RSVP order and waitlist untouched.
      const source = place(ids, f.positions, size);
      const destination = side === targetSide ? source : place(f.teams[targetSide].map(idOf), f.positions, size);
      const from = source.indexOf(player);
      const other = destination[slot];
      source[from] = other;
      destination[slot] = player;
      changes.positions = { ...f.positions };
      source.forEach((id, index) => { if (id) changes.positions[id] = index; });
      if (side !== targetSide) {
        destination.forEach((id, index) => { if (id) changes.positions[id] = index; });
        changes.teams = { [side]: source.filter(Boolean), [targetSide]: destination.filter(Boolean) };
        changes.captains = {};
        for (const key of ["A","B"]) {
          const captainId = f.captains?.[key];
          if (changes.teams[key].includes(captainId)) changes.captains[key] = captainId;
        }
      }
    } else return res.status(400).json({ message: "Invalid lineup selection." });
  }
  prepareRosterEdit(f, changes);
  const updated = await Fixture.findOneAndUpdate(
    { _id: f._id, __v: rosterVersion(f), status: f.status },
    { $set: changes, $inc: { __v: 1 } }, { new: true });
  if (!updated) return rosterConflict(res);
  const fixture = serializeFixture(updated);
  emitFixture(req, fixture);
  return res.json({ fixture });
});

router.patch("/:fixtureId/rsvp", (req, res) => {
  const { response, remove } = req.body || {};
  const attendance = response ?? (typeof remove === "boolean" ? (remove ? "clear" : "going") : null);
  if (!["A", "B", "waitlist", "clear", "going", "maybe", "out"].includes(attendance)) {
    return res.status(400).json({ message: "Choose Team A, Team B, or the waitlist." });
  }
  return updateRoster(req, res, { player: req.user._id, response: attendance, slot: req.body?.slot });
});

router.patch("/:fixtureId/capacity", (req, res) => {
  const capacity = req.body?.capacity;
  if (!validCapacity(capacity)) return res.status(400).json({ message: "Enter a player limit from 1 to 100, or leave it unlimited." });
  return updateRoster(req, res, { capacity }, true);
});

router.delete("/:fixtureId", async (req, res) => {
  const result = await Fixture.db.transaction(async session => {
    const fixture = await Fixture.findById(req.params.fixtureId).session(session);
    if (!fixture) return { status: 404, message: "Fixture not found." };
    const admin = await Membership.findOneAndUpdate(
      { community: fixture.community, user: req.user._id, role: "admin" },
      { $currentDate: { updatedAt: true } }, { session, timestamps: false });
    if (!admin) return { status: 403, message: "Only community admins can delete matches." };
    await Fixture.deleteOne({ _id: fixture._id }, { session });
    await Notification.deleteMany({ fixture: fixture._id }, { session });
    return { communityId: idOf(fixture.community), id: fixture.id };
  });
  if (result.status) return res.status(result.status).json(result);
  req.app.get("io")?.to(`community:${result.communityId}`).emit("fixture:deleted", result);
  return res.json(result);
});

router.post("/:fixtureId/guests", async (req, res) => {
  const team = req.body?.team;
  if (!["A", "B"].includes(team)) return res.status(400).json({ message: "Choose a side." });
  const result = await Fixture.db.transaction(async session => {
    const fixture = await Fixture.findById(req.params.fixtureId).session(session);
    if (!fixture) return { status: 404, message: "Match unavailable." };
    const member = await Membership.findOne({ community: fixture.community, user: req.user._id }).session(session);
    if (!canHost(member)) return { status: 403, message: "Only community admins and moderators can manage the lineup." };
    const denied = editError(fixture, member, req);
    if (denied) return denied;
    const guest = newGuest(req.body?.name, fixture.community, req.user._id);
    if (!guest) return { status: 400, message: "Enter a player name of up to 80 characters." };
    const { roster, error } = changeRoster(fixture, { player: guest._id, response: team });
    if (error) return { status: 409, message: error };
    if (!await lockCommunity({ _id: fixture.community }, session)) return { status: 404, message: "Community unavailable." };
    await saveGuest(guest, session);
    fixture.set(roster);
    await fixture.save({ session });
    return { fixture: serializeFixture(fixture) };
  });
  if (result.status) return res.status(result.status).json(result);
  req.app.get("io")?.to(`community:${result.fixture.communityId}`).emit("community:members-updated");
  emitFixture(req, result.fixture);
  return res.status(201).json(result);
});

router.patch("/:fixtureId/teams", async (req, res) => {
  const { playerId: rawPlayerId, team, expectedTeam } = req.body || {};
  if (!isObjectIdOrHexString(rawPlayerId) || ![null, "A", "B"].includes(team) ||
      (expectedTeam !== undefined && (team !== null || !["A", "B"].includes(expectedTeam)))) {
    return res.status(400).json({ message: "Choose a player and team A, B, or no team." });
  }

  const playerId = rawPlayerId.toLowerCase();
  const result = await Fixture.db.transaction(async session => {
    const fixture = await Fixture.findById(req.params.fixtureId, null, { session });
    if (!fixture) return { status: 404, message: "Fixture not found." };
    const membership = await Membership.findOne({ user: req.user._id, community: fixture.community }, null, { session });
    if (!canHost(membership)) return { status: 403, message: "Only community admins and moderators can edit teams." };
    const denied = editError(fixture, membership, req);
    if (denied) return denied;
    const correcting = fixture.status === "completed";
    if (!team && (fixture.stats?.some(s => idOf(s.player) === playerId && (s.goals || s.assists)) ||
        fixture.events?.some(e => idOf(e.player) === playerId && !e.overturned && Object.hasOwn(cardNames, e.type)))) {
      return { status: 409, message: "This player has recorded stats or cards. Switch sides or swap players on the pitch instead." };
    }

    const currentSide = ["A", "B"].find(side => fixture.teams[side].some(id => idOf(id) === playerId));
    if (expectedTeam && currentSide && currentSide !== expectedTeam) {
      return { status: 409, message: "This player’s team changed. Check the roster and try again." };
    }
    if (team === currentSide || (!team && !currentSide)) return { fixture, unchanged: true };

    const confirmed = fixture.rsvp.some(id => idOf(id) === playerId);
    const adding = Boolean(team && !confirmed);
    if (adding) {
      if (!correcting && fixture.waitlist.some(id => idOf(id) === playerId)) {
        return { status: 400, message: "This player is on the waitlist." };
      }
      if (membership.role !== "admin" && !await User.exists({ _id: playerId, guestCommunity: fixture.community }).session(session)) {
        return { status: 403, message: "Only a community admin can add registered players who haven’t joined." };
      }
    }

    const { roster, promoted, error } = changeRoster(fixture, { player: playerId, response: team ?? "unassign" });
    if (error) return { status: 400, message: error };
    if (adding) {
      // Claim the member row so a concurrent removal cannot leave a stale assignment.
      const target = await Membership.updateOne({ user: playerId, community: fixture.community },
        { $currentDate: { updatedAt: true } }, { session, timestamps: false });
      if (!target.matchedCount) return { status: 404, message: "This person is no longer a community member." };
    }
    prepareRosterEdit(fixture, roster);
    const updated = await Fixture.findOneAndUpdate(
      { _id: fixture._id, __v: rosterVersion(fixture), status: fixture.status },
      { $set: roster, $inc: { __v: 1 } }, { new: true, session },
    );
    if (!updated) return { status: 409, message: "The match changed while saving. Please try again." };

    // Save the notification with the roster, and emit it only after the transaction commits.
    let notice;
    if (adding && !correcting) {
      [notice] = await Notification.create([{
        user: playerId, community: fixture.community, fixture: fixture._id,
        type: "fixture-assigned", title: `Added to Team ${team}`,
        message: `A community admin added you to Team ${team} for ${fixture.title}.`,
      }], { session });
    }
    return { fixture: updated, promoted, notice };
  });

  if (result.status) return res.status(result.status).json({ message: result.message });
  const serialized = serializeFixture(result.fixture);
  if (!result.unchanged) {
    emitFixture(req, serialized);
    if (result.notice) req.app.get("io")?.to(`user:${playerId}`).emit("notification:new", serializeNotification(result.notice));
    await notifyPromotions(req, result.fixture, result.promoted);
  }
  return res.json({ fixture: serialized });
});

// Only a saved action closes public signups. Untimed matches never run a clock.
async function saveScoringAction(fixture) {
  if (fixture.status === "completed") {
    fixture.result = resultFromPlay(fixture);
    for (const event of fixture.events) {
      if (event.isNew) event.postMatch = true;
    }
  } else if (fixture.liveTracking === false && !fixture.startedAt) fixture.startedAt = new Date();
  await fixture.save();
}

// A goal can belong to a side before the scorer is known. The event's team
// contributes to scoreFromPlay without adding a goal to a player record.
router.post("/:fixtureId/team-goals", async (req, res, next) => {
  try {
    const fixture = await Fixture.findById(req.params.fixtureId);
    if (!fixture) return res.status(404).json({ message: "Fixture not found" });
    const membership = await membershipFor(req.user._id, fixture.community);
    if (!canHost(membership)) return res.status(403).json({ message: "Match controls unavailable." });
    if (!ensureStarted(res, fixture)) return;
    const { team, revision } = req.body || {};
    if (!["A", "B"].includes(team)) return res.status(400).json({ message: "Invalid team." });
    if (fixture.shootout || fixture.timer?.paused || revision !== (fixture.__v ?? 0)) return rosterConflict(res);
    fixture.events.push({ type: "goal", team, elapsedSeconds: elapsedSeconds(fixture), message: "Goal for Team " + team + "." });
    await saveScoringAction(fixture);
    const result = serializeFixture(fixture);
    emitFixture(req, result);
    return res.json({ fixture: result });
  } catch (error) { return next(error); }
});

router.patch("/:fixtureId/stats", async (req, res, next) => {
  try {
    const fixture = await Fixture.findById(req.params.fixtureId);
    if (!fixture) return res.status(404).json({ message: "Fixture not found" });
    const membership = await membershipFor(req.user._id, fixture.community);
    if (!canScore(req, res, fixture, membership)) return;
    const { playerId, field, delta } = req.body;
    if (!playerId || !["goals", "assists"].includes(field) || ![-1, 1].includes(delta)) return res.status(400).json({ message: "Invalid statistic update" });
    if (![...fixture.teams.A, ...fixture.teams.B].some((id) => id.toString() === playerId)) return res.status(400).json({ message: "Player must be assigned to a team first" });
    if (!fixture.events) fixture.events = [];
    let stat = fixture.stats.find((item) => item.player.toString() === playerId);
    if (delta === -1 && !stat?.[field]) return res.json({ fixture: serializeFixture(fixture) });
    if (!stat) { stat = { player: playerId, goals: 0, assists: 0 }; fixture.stats.push(stat); stat = fixture.stats.at(-1); }
    stat[field] = Math.max(0, stat[field] + delta);
    let update;
    if (field === "goals" && delta === 1) {
      const player = await User.findById(playerId).select("name");
      const seconds = elapsedSeconds(fixture);
      const time = new Date(seconds * 1000).toISOString().slice(11, 19);
      fixture.events.push({ type: "goal", team: teamOf(fixture, playerId), player: playerId, elapsedSeconds: seconds, message: fixture.liveTracking === false || fixture.status === "completed" ? `Goal by ${player?.name || "a player"}.` : goalMessage(player?.name || "A player", time) });
    }
    if (field === "goals" && delta === -1) {
      const lastGoal = fixture.events.findLast(event => event.type === "goal" && !event.overturned && idOf(event.player) === playerId);
      update = await recordOverturn(fixture, playerId, lastGoal);
    }
    await saveScoringAction(fixture);
    const result = serializeFixture(fixture);
    emitFixture(req, result);
    return res.json({ fixture: result, update });
  } catch (error) { return next(error); }
});

router.patch("/:fixtureId/timer", async (req, res, next) => {
  try {
    const fixture = await Fixture.findById(req.params.fixtureId);
    if (!fixture) return res.status(404).json({ message: "Fixture not found" });
    const membership = await membershipFor(req.user._id, fixture.community);
    if (!canHost(membership)) return res.status(403).json({ message: "Only community admins and moderators can control the timer." });
    if (fixture.liveTracking === false) return res.status(409).json({ message: "This fixture has no timer." });
    if (fixture.shootout) return res.status(409).json({ message: "Extra time is over." });
    if (!ensureStarted(res, fixture)) return;
    if (typeof req.body?.pause !== "boolean") return res.status(400).json({ message: "Choose whether to pause the timer." });
    if (!fixture.timer) fixture.timer = { paused: false, pausedAt: null, pausedDurationSeconds: 0 };
    if (typeof fixture.timer.pausedDurationSeconds !== "number") fixture.timer.pausedDurationSeconds = 0;
    const pause = req.body.pause;
    if (pause && !fixture.timer.paused) {
      fixture.timer.paused = true;
      fixture.timer.pausedAt = new Date();
    }
    if (!pause && fixture.timer.paused) {
      fixture.timer.pausedDurationSeconds += Math.max(0, Math.floor((Date.now() - new Date(fixture.timer.pausedAt).getTime()) / 1000));
      fixture.timer.paused = false;
      fixture.timer.pausedAt = null;
    }
    await saveScoringAction(fixture);
    const result = serializeFixture(await populateFixture(Fixture.findById(fixture._id)));
    emitFixture(req, result);
    return res.json({ fixture: result });
  } catch (error) { return next(error); }
});

router.post("/:fixtureId/events", async (req, res, next) => {
  try {
    const fixture = await Fixture.findById(req.params.fixtureId);
    if (!fixture) return res.status(404).json({ message: "Fixture not found" });
    const membership = await membershipFor(req.user._id, fixture.community);
    if (!canScore(req, res, fixture, membership)) return;
    const message = req.body.message?.trim();
    if (!message) return res.status(400).json({ message: "Enter an event message" });
    if (!fixture.events) fixture.events = [];
    fixture.events.push({ type: "custom", message, elapsedSeconds: elapsedSeconds(fixture) });
    await saveScoringAction(fixture);
    const result = serializeFixture(await populateFixture(Fixture.findById(fixture._id)));
    emitFixture(req, result);
    return res.status(201).json({ fixture: result });
  } catch (error) { return next(error); }
});

router.post("/:fixtureId/events/:eventId/overturn", async (req, res) => {
  const fixture = await Fixture.findById(req.params.fixtureId);
  if (!fixture) return res.status(404).json({ message: "Fixture not found" });
  const membership = await membershipFor(req.user._id, fixture.community);
  if (!canScore(req, res, fixture, membership)) return;

  const event = fixture.events.find(item => idOf(item) === req.params.eventId);
  if (event?.type === "goal" && event.team && !event.player) {
    if (event.overturned) return res.json({ fixture: serializeFixture(fixture) });
    event.overturned = true;
    const update = "Team " + event.team + " goal disallowed.";
    fixture.events.push({ type: "goal-disallowed", team: event.team, reverses: event._id,
      elapsedSeconds: elapsedSeconds(fixture), message: update });
    await saveScoringAction(fixture);
    const result = serializeFixture(fixture);
    emitFixture(req, result);
    return res.json({ fixture: result, update });
  }
  if (!event?.player || (event.type !== "goal" && !Object.hasOwn(cardNames, event.type))) {
    return res.status(404).json({ message: "Goal or card not found." });
  }
  if (event.overturned) return res.json({ fixture: serializeFixture(fixture) });

  const playerId = idOf(event.player);
  if (event.type === "goal") {
    const stat = fixture.stats.find(item => idOf(item.player) === playerId);
    if (stat?.goals > 0) stat.goals -= 1;
  }
  const update = await recordOverturn(fixture, playerId, event);
  await saveScoringAction(fixture);
  const result = serializeFixture(fixture);
  emitFixture(req, result);
  return res.json({ fixture: result, update });
});

router.post("/:fixtureId/cards", async (req, res) => {
  const { playerId, card } = req.body || {};
  if (typeof playerId !== "string" || !["yellow", "red"].includes(card)) {
    return res.status(400).json({ message: "Choose a player and a yellow or red card." });
  }
  const fixture = await Fixture.findById(req.params.fixtureId);
  if (!fixture) return res.status(404).json({ message: "Fixture not found" });
  const membership = await membershipFor(req.user._id, fixture.community);
  if (!canScore(req, res, fixture, membership)) return;
  if (![...fixture.teams.A, ...fixture.teams.B].some(player => idOf(player) === playerId)) {
    return res.status(400).json({ message: "Choose a player on one of the match teams." });
  }

  const cards = discipline(fixture, playerId);
  if (cards.sentOff) {
    return res.status(409).json({ message: "This player has already been sent off." });
  }
  const player = await User.findById(playerId).select("name");
  const name = player?.name || "A player";
  const elapsed = elapsedSeconds(fixture);
  const [type, message] = card === "red" ? ["red-card", `${name} received a straight red card and was sent off.`]
    : cards.yellows ? ["second-yellow", `${name} received a second yellow card and was sent off.`]
    : ["yellow-card", `${name} received a yellow card.`];
  fixture.events.push({ type, message, team: teamOf(fixture, playerId), player: playerId, elapsedSeconds: elapsed });
  await saveScoringAction(fixture);
  const result = serializeFixture(fixture);
  emitFixture(req, result);
  return res.status(201).json({ fixture: result });
});

router.patch("/:fixtureId/result", async (req, res, next) => {
  try {
    const fixture = await Fixture.findById(req.params.fixtureId);
    if (!fixture) return res.status(404).json({ message: "Fixture not found" });
    if (!canHost(await membershipFor(req.user._id, fixture.community))) {
      return res.status(403).json({ message: "Only community admins and moderators can record the result." });
    }
    if (!ensureEditable(res, fixture)) return;
    if (fixture.liveTracking !== false || fixture.startedAt) {
      return res.status(409).json({ message: "Finish this match from the live match screen." });
    }
    if (fixture.dateTime > new Date()) {
      return res.status(409).json({ message: "Record the result after the match has been played." });
    }
    if (!fixture.teams.A.length || !fixture.teams.B.length) {
      return res.status(409).json({ message: "Assign at least one player to each team before saving." });
    }

    const { revision, stats } = req.body || {};
    if (revision !== (fixture.__v ?? 0)) return rosterConflict(res);
    const remaining = new Set([...fixture.teams.A, ...fixture.teams.B].map(idOf));
    if (!Array.isArray(stats) || stats.length !== remaining.size || !stats.every(entry =>
      remaining.delete(entry?.playerId) && [entry.goals, entry.assists].every(value => Number.isSafeInteger(value) && value >= 0))) {
      return res.status(400).json({ message: "Enter non-negative whole goals and assists for each assigned player." });
    }

    fixture.stats = stats.map(({ playerId, goals, assists }) => ({ player: playerId, goals, assists }));
    const score = scoreForFixture(fixture);
    if (![score.a, score.b].every(Number.isSafeInteger)) {
      return res.status(400).json({ message: "Enter a valid score for both teams." });
    }
    fixture.status = "completed";
    fixture.endedAt = new Date();
    fixture.result = { scoreA: score.a, scoreB: score.b, outcome: outcomeForScore(score) };
    await fixture.save();
    const result = serializeFixture(fixture);
    emitFixture(req, result);
    await notifyFullTime(req, fixture);
    return res.json({ fixture: result });
  } catch (error) { return next(error); }
});

router.patch("/:fixtureId/decider", async (req, res) => {
  const fixture = await Fixture.findById(req.params.fixtureId);
  if (!fixture) return res.status(404).json({ message: "Fixture not found." });
  const member = await membershipFor(req.user._id, fixture.community);
  if (!canHost(member)) return res.status(403).json({ message: "Only admins and moderators can manage extra time and penalties." });
  if (!ensureStarted(res, fixture)) return;
  const { action, revision, playerId, scored } = req.body || {};
  if (revision !== (fixture.__v ?? 0)) return rosterConflict(res);
  const { a, b } = scoreFromPlay(fixture);
  if (a !== b) return res.status(409).json({ message: "The match must be tied." });

  const now = new Date();
  const { shootout, timer } = fixture;
  if (action === "extra-time" && !fixture.extraTimeStartedAt) {
    fixture.startedAt ??= now;
    fixture.extraTimeStartedAt = now;
    if (timer.paused && timer.pausedAt) {
      timer.pausedDurationSeconds += Math.max(0, Math.floor((now - timer.pausedAt) / 1000));
      timer.paused = false;
      timer.pausedAt = null;
    }
  } else if (action === "penalties" && fixture.extraTimeStartedAt && !shootout) {
    for (const side of ["A", "B"]) {
      if (!fixture.teams[side].some(player => !discipline(fixture, idOf(player)).sentOff)) {
        return res.status(409).json({ message: `Assign an eligible player to Team ${side} before starting penalties.` });
      }
    }
    fixture.shootout = { startedAt: now, kicks: [] };
    if (fixture.liveTracking && !timer.paused) {
      timer.paused = true;
      timer.pausedAt = now;
    }
  } else if (action === "resume" && shootout && !shootout.kicks.length) {
    fixture.shootout = undefined;
  } else if (action === "undo" && shootout?.kicks.length) {
    shootout.kicks.pop();
  } else if (action === "kick" && shootout) {
    const { nextTeam, winner } = shootoutState(shootout.kicks);
    if (winner) return res.status(409).json({ message: "The shootout has been decided." });
    const team = teamOf(fixture, playerId);
    if (!team || typeof scored !== "boolean" || discipline(fixture, playerId).sentOff) {
      return res.status(400).json({ message: "Select an eligible penalty taker and a hit or miss." });
    }
    if (nextTeam && team !== nextTeam) return res.status(409).json({ message: `Team ${nextTeam} takes the next kick.` });
    const eligible = fixture.teams[team].map(idOf).filter(id => !discipline(fixture, id).sentOff);
    const previous = shootout.kicks.filter(kick => kick.team === team).map(kick => idOf(kick.player));
    if (!availableTakers(eligible, previous).includes(playerId)) {
      return res.status(409).json({ message: "Every eligible teammate must take a kick before this player goes again." });
    }
    shootout.kicks.push({ player: playerId, team, scored });
  } else {
    return res.status(409).json({ message: "Check the current match phase before continuing." });
  }

  await fixture.save();
  const result = serializeFixture(fixture);
  emitFixture(req, result);
  return res.json({ fixture: result });
});

router.patch("/:fixtureId/end", async (req, res, next) => {
  try {
    const fixture = await Fixture.findById(req.params.fixtureId);
    if (!fixture) return res.status(404).json({ message: "Fixture not found" });
    const membership = await membershipFor(req.user._id, fixture.community);
    if (!canHost(membership)) return res.status(403).json({ message: "Only community admins and moderators can end a match." });
    if (!ensureStarted(res, fixture)) return;
    const { revision, publishShootout } = req.body || {};
    if ((fixture.extraTimeStartedAt || revision !== undefined) && revision !== (fixture.__v ?? 0)) return rosterConflict(res);
    const pens = fixture.shootout && shootoutState(fixture.shootout.kicks);
    if (pens && (!pens.winner || publishShootout !== true)) {
      return res.status(409).json({ message: "Finish the shootout and confirm the winning score." });
    }
    if (!pens && publishShootout) return rosterConflict(res);
    if (fixture.liveTracking === false && (!fixture.teams.A.length || !fixture.teams.B.length)) {
      return res.status(409).json({ message: "Assign players to both sides before ending the match." });
    }
    const score = scoreForFixture(fixture);
    fixture.status = "completed";
    fixture.endedAt = new Date();
    const outcome = pens ? "team-" + pens.winner.toLowerCase() : outcomeForScore(score);
    fixture.result = { scoreA: score.a, scoreB: score.b, outcome };
    if (fixture.liveTracking === false && !fixture.startedAt) fixture.startedAt = fixture.endedAt;
    await fixture.save();
    const result = serializeFixture(await populateFixture(Fixture.findById(fixture._id)));
    emitFixture(req, result);
    await notifyFullTime(req, fixture);
    return res.json({ fixture: result });
  } catch (error) { return next(error); }
});

router.use((error, req, res, next) => {
  if (error.name === "VersionError") return rosterConflict(res);
  return next(error);
});

module.exports = router;
