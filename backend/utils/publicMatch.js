const { idOf, scoreForFixture, voteSummary } = require("./fixture");
const { mvpSummary } = require("./fixture");
const { serializeShootout } = require("./shootout");
const { teamMvp, potmWinners } = require("./potm.mjs");
const { matchLabels } = require("./scorers.mjs");

const publicEvents = new Set(["goal", "yellow-card", "red-card", "second-yellow", "card-revoked", "goal-disallowed"]);

// Use match-local identifiers everywhere, including the keys of stats and positions.
// Never pass through private roster, payment, ballot or free-form event fields.
function publicMatch(match, venueGame = false) {
  const game = venueGame ? (match.status === "completed" ? match.result : null) : match;
  const roster = game?.teams || { A: [], B: [] };
  const people = [...roster.A, ...roster.B].map(p => ({ id: idOf(p), name: p.name }));
  const teams = { A: roster.A.map(idOf), B: roster.B.map(idOf) };
  const labels = matchLabels({ teams }, people);
  const aliases = new Map(people.map(({ id }, index) => [id, "p" + index]));
  const alias = id => aliases.get(idOf(id));
  const players = people.map(({ id }) => ({ id: alias(id), name: labels.get(id), initials: labels.get(id)[0] }));
  const stats = {};
  const positions = {};
  for (const stat of game?.stats || []) {
    const id = alias(stat.player);
    if (id) stats[id] = { goals: stat.goals || 0, assists: stat.assists || 0 };
  }
  for (const { id } of people) {
    const slot = match.positions?.[id];
    if (Number.isInteger(slot)) positions[alias(id)] = slot;
  }
  const events = (game?.events || []).filter(e => publicEvents.has(e.type)).map(e => ({
    type: e.type, elapsedSeconds: e.elapsedSeconds, team: e.team, playerId: alias(e.player),
    message: labels.get(idOf(e.player)) || (e.team ? "Team " + e.team : "Match event"),
    postMatch: !!e.postMatch, overturned: !!e.overturned,
  }));
  const winners = venueGame ? [] : potmWinners({ status: match.status, teams, potm: voteSummary(match) }, Date.now());
  const active = !!match.startedAt && match.status === "scheduled";
  const paused = !!match.timer?.paused;
  const end = paused ? match.timer.pausedAt : Date.now();
  const elapsed = active && match.liveTracking !== false
    ? Math.max(0, Math.floor((end - match.startedAt) / 1000) - (match.timer?.pausedDurationSeconds || 0)) : null;
  return {
    title: match.title, community: match.community?.name, dateTime: match.dateTime,
    venue: venueGame ? match.venueName : match.venue, city: match.city, status: match.status,
    playersPerSide: venueGame ? match.sideCapacity : match.playersPerSide, capacity: match.capacity,
    confirmed: venueGame ? match.bookings?.filter(b => b.status === "confirmed").length : undefined,
    format: match.format, revision: match.__v ?? 0,
    startedAt: match.startedAt, liveTracking: !venueGame && match.liveTracking !== false, paused, elapsed,
    extraTimeStartedAt: match.extraTimeStartedAt,
    shootout: serializeShootout(match.shootout, alias),
    score: (match.startedAt || match.result || match.status === "completed") && game ? scoreForFixture(game) : null,
    players, teams: { A: teams.A.map(alias), B: teams.B.map(alias) }, stats, events, positions,
    formations: { A: match.formations?.A, B: match.formations?.B },
    captains: { A: alias(match.captains?.A), B: alias(match.captains?.B) },
    mvpId: venueGame ? undefined : alias(teamMvp({ status: match.status, teams, potm: voteSummary(match), mvp: mvpSummary(match) }, Date.now())),
    winnerIds: winners.map(alias),
    winner: winners.map(id => labels.get(id)).join(" · ") || undefined,
    category: match.category, lineupLocked: !!match.lineupLocked,
  };
}

module.exports = { publicMatch };
