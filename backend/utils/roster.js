const { idOf, teamLimit } = require("./fixture");

const sides = ["A", "B"];
const includes = (players, userId) => players.some(player => idOf(player) === userId);
const removePlayer = (players, userId) => players.filter(player => idOf(player) !== userId);

function openSide(teams, limit, allowed = sides) {
  const available = allowed.filter(side => teams[side].length < limit);
  return available.sort((a, b) => teams[a].length - teams[b].length)[0];
}

function assignConfirmedTeams(fixture) {
  const teams = { A: [...fixture.teams.A], B: [...fixture.teams.B] };
  const limit = teamLimit(fixture);
  for (const player of fixture.rsvp) {
    const userId = idOf(player);
    if (sides.some(side => includes(teams[side], userId))) continue;
    const side = openSide(teams, limit);
    if (!side) return null;
    teams[side].push(player);
  }
  return teams;
}

function changeRoster(fixture, { player, response, capacity = fixture.capacity ?? null, playersPerSide = fixture.playersPerSide }) {
  const roster = {
    capacity,
    rsvp: [...fixture.rsvp],
    maybe: [...(fixture.maybe || [])],
    declined: [...(fixture.declined || [])],
    waitlist: [...(fixture.waitlist || [])],
    waitlistOrigin: [...(fixture.waitlistOrigin || [])],
    teams: { A: [...fixture.teams.A], B: [...fixture.teams.B] },
  };
  const limit = teamLimit({ capacity, playersPerSide });
  const hasSpace = () => capacity === null || roster.rsvp.length < capacity;
  const promoted = [];
  if (limit > teamLimit(fixture) || (capacity ?? Infinity) > (fixture.capacity ?? Infinity)) {
    let side;
    while (roster.waitlist.length && hasSpace() && (side = openSide(roster.teams, limit))) promote(side);
  }
  if (!player) return { roster, promoted };

  const userId = idOf(player);
  const oldSide = sides.find(side => includes(roster.teams[side], userId));
  const confirmed = includes(roster.rsvp, userId);
  const restoreWaitlist = response === "unassign" && includes(roster.waitlistOrigin, userId);
  if (response === "unassign") response = "clear";
  const wasWaiting = includes(roster.waitlist, userId);
  // Older clients can still join without picking a side.
  if (response === "going") response = oldSide || ((confirmed || hasSpace()) && openSide(roster.teams, limit)) || "waitlist";
  if (response === "waitlist" && confirmed) return { error: "Leave your current spot before joining the waitlist." };
  if (sides.includes(response) && response !== oldSide) {
    if (roster.teams[response].length >= limit) return { error: `Team ${response} is full. Choose another side or join the waitlist.` };
    if (!confirmed && !hasSpace()) return { error: "The match is full. Join the waitlist for the next spot." };
  }

  roster.maybe = removePlayer(roster.maybe, userId);
  roster.declined = removePlayer(roster.declined, userId);
  if (response === "waitlist") {
    if (!includes(roster.waitlist, userId)) roster.waitlist.push(player);
    return { roster, promoted };
  }
  roster.waitlist = removePlayer(roster.waitlist, userId);

  if (oldSide && oldSide !== response) roster.teams[oldSide] = removePlayer(roster.teams[oldSide], userId);
  if (sides.includes(response)) {
    if (oldSide !== response) roster.teams[response].push(player);
    if (!confirmed) roster.rsvp.push(player);
    if (wasWaiting) roster.waitlistOrigin.push(player);
  } else {
    roster.rsvp = removePlayer(roster.rsvp, userId);
    roster.waitlistOrigin = removePlayer(roster.waitlistOrigin, userId);
  }

  if (roster.waitlist.length && hasSpace()) {
    // An actual departure opens that side. A previously unassigned reservation can free either side.
    const opening = oldSide !== response && oldSide ? openSide(roster.teams, limit, [oldSide])
      : !oldSide && confirmed && !sides.includes(response) ? openSide(roster.teams, limit) : undefined;
    if (opening) promote(opening);
  }
  // Give the opening to the next queued player. A returned player rejoins at the end.
  if (restoreWaitlist) roster.waitlist.push(player);
  return { roster, promoted };

  function promote(side) {
    const next = roster.waitlist.shift();
    roster.teams[side].push(next);
    roster.rsvp.push(next);
    roster.waitlistOrigin.push(next);
    promoted.push(next);
  }
}

function validCapacity(value) {
  return value === null || (Number.isInteger(value) && value >= 1 && value <= 100);
}

module.exports = { assignConfirmedTeams, changeRoster, validCapacity };
