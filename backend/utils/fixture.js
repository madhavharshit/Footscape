const { fixtureShareKey } = require("./shareKey");
const { serializeShootout } = require("./shootout");
const populateFixture = (query) => query.populate([
  { path: "rsvp", select: "name username" },
  { path: "teams.A", select: "name username" },
  { path: "teams.B", select: "name username" },
  { path: "stats.player", select: "name username" },
  { path: "events.player", select: "name username" },
]);

const idOf = (value) => value?._id?.toString() || value?.toString();
const teamLimit = ({ playersPerSide, capacity }) => playersPerSide ?? (capacity == null ? Infinity : Math.ceil(capacity / 2));

const VOTING_WINDOW_MS = 24 * 60 * 60 * 1000;
const voteDeadline = fixture => fixture.status === "completed" && !fixture.potmDecidedAt && fixture.endedAt
  ? new Date(fixture.endedAt.getTime() + VOTING_WINDOW_MS) : null;

// Community sockets and profile responses must never carry individual ballots.
function voteSummary(fixture) {
  const counts = {};
  for (const { nominee } of fixture.ballots || []) {
    const id = idOf(nominee);
    counts[id] = (counts[id] || 0) + 1;
  }
  return { counts, closesAt: voteDeadline(fixture), winnerId: idOf(fixture.potmWinner) ?? null,
    decidedAt: fixture.potmDecidedAt ?? null };
}

function scoreForFixture(fixture) {
  if (fixture.result) return { a: fixture.result.scoreA, b: fixture.result.scoreB };

  return scoreFromPlay(fixture);
}

function scoreFromPlay(fixture) {
  const goalsFor = (playerIds) => playerIds.reduce((total, playerId) => {
    const playerKey = idOf(playerId);
    const stat = fixture.stats.find((item) => idOf(item.player) === playerKey);
    return total + (stat?.goals || 0);
  }, 0);

  const score = { a: goalsFor(fixture.teams.A), b: goalsFor(fixture.teams.B) };
  // Goals belong to the team at the time of the event, even after a swap.
  for (const e of fixture.events || []) {
    if (!e.team || e.type !== "goal" || e.overturned) continue;
    const current = ["A", "B"].find(side => fixture.teams[side].some(id => idOf(id) === idOf(e.player)));
    if (current) score[current.toLowerCase()]--;
    score[e.team.toLowerCase()]++;
  }
  return score;
}

const serializeFixture = (fixture) => ({
  id: fixture._id.toString(),
  shareKey: fixtureShareKey(fixture._id, fixture.status === "completed" ? "recap" : "fixture"),
  communityId: idOf(fixture.community),
  createdBy: idOf(fixture.createdBy),
  title: fixture.title,
  dateTime: fixture.dateTime,
  duration: fixture.duration,
  venue: fixture.venue,
  city: fixture.city || "",
  description: fixture.description,
  status: fixture.status,
  category: fixture.category ?? "season",
  potm: voteSummary(fixture),
  mvp: mvpSummary(fixture),
  liveTracking: fixture.liveTracking !== false,
  startedAt: fixture.startedAt ?? null,
  extraTimeStartedAt: fixture.extraTimeStartedAt,
  shootout: serializeShootout(fixture.shootout, idOf),
  endedAt: fixture.endedAt,
  score: scoreForFixture(fixture),
  result: fixture.result ? {
    scoreA: fixture.result.scoreA,
    scoreB: fixture.result.scoreB,
    outcome: fixture.result.outcome,
  } : null,
  timer: {
    paused: Boolean(fixture.timer?.paused),
    pausedAt: fixture.timer?.pausedAt || null,
    pausedDurationSeconds: fixture.timer?.pausedDurationSeconds || 0,
  },
  capacity: fixture.capacity ?? null,
  playersPerSide: fixture.playersPerSide ?? null,
  teamCapacity: Number.isFinite(teamLimit(fixture)) ? teamLimit(fixture) : null,
  updatedAt: fixture.updatedAt,
  revision: fixture.__v ?? 0,
  maybeIds: (fixture.maybe || []).map(idOf),
  declinedIds: (fixture.declined || []).map(idOf),
  waitlistIds: (fixture.waitlist || []).map(idOf),
  rsvpIds: fixture.rsvp.map(idOf),
  positions: fixture.positions || {},
  formations: fixture.formations || {},
  captains: fixture.captains || {},
  lineupLocked: Boolean(fixture.lineupLocked),
  teams: { A: fixture.teams.A.map(idOf), B: fixture.teams.B.map(idOf) },
  stats: Object.fromEntries(fixture.stats.map((stat) => [idOf(stat.player), { goals: stat.goals, assists: stat.assists }])),
  events: (fixture.events || []).map((event) => ({
    id: event._id.toString(), type: event.type, team: event.team, playerId: idOf(event.player), message: event.message, elapsedSeconds: event.elapsedSeconds, createdAt: event.createdAt,
    postMatch: Boolean(event.postMatch), overturned: Boolean(event.overturned), reverses: idOf(event.reverses),
  })),
});

function mvpSummary(fixture) {
  const counts = {};
  const sides = new Map();
  for (const side of ["A","B"]) for (const p of fixture.teams[side]) sides.set(idOf(p), side);
  for (const b of fixture.mvpBallots || []) {
    const voter = idOf(b.voter), nominee = idOf(b.nominee);
    if (voter !== nominee && sides.has(voter) && sides.get(voter) === sides.get(nominee))
      counts[nominee] = (counts[nominee] || 0) + 1;
  }
  const closesAt = fixture.status === "completed" && fixture.endedAt
    ? new Date(new Date(fixture.endedAt).getTime() + VOTING_WINDOW_MS) : null;
  return { counts, closesAt, winnerId: idOf(fixture.mvpWinner) ?? null };
}

function forMember(fixture, userId) {
  const ballot = fixture.ballots?.find(item => idOf(item.voter) === idOf(userId));
  return { ...serializeFixture(fixture),
    myMvpVote: idOf(fixture.mvpBallots?.find(b => idOf(b.voter) === idOf(userId))?.nominee) ?? null,
    myVote: idOf(ballot?.nominee) ?? null };
}

module.exports = { mvpSummary, voteSummary, scoreFromPlay, scoreForFixture, VOTING_WINDOW_MS, voteDeadline, forMember, idOf, populateFixture, serializeFixture, teamLimit };
