const { idOf } = require("./fixture");

const removePlayer = (players, playerId) => players.filter(player => idOf(player) !== playerId);

function fillOpenSpots(roster) {
  const promoted = [];
  while (roster.waitlist.length && (roster.capacity === null || roster.rsvp.length < roster.capacity)) {
    const player = roster.waitlist.shift();
    roster.rsvp.push(player);
    promoted.push(player);
  }
  return promoted;
}

function changeRoster(fixture, { player, response, capacity }) {
  const roster = {
    capacity: capacity === undefined ? fixture.capacity ?? null : capacity,
    rsvp: [...fixture.rsvp],
    maybe: [...(fixture.maybe || [])],
    declined: [...(fixture.declined || [])],
    waitlist: [...(fixture.waitlist || [])],
    teams: { A: [...fixture.teams.A], B: [...fixture.teams.B] },
  };

  if (player) {
    const playerId = idOf(player);
    const alreadyGoing = roster.rsvp.some(id => idOf(id) === playerId);
    const alreadyWaiting = roster.waitlist.some(id => idOf(id) === playerId);
    roster.maybe = removePlayer(roster.maybe, playerId);
    roster.declined = removePlayer(roster.declined, playerId);

    if (response !== "going") {
      roster.rsvp = removePlayer(roster.rsvp, playerId);
      roster.waitlist = removePlayer(roster.waitlist, playerId);
      roster.teams.A = removePlayer(roster.teams.A, playerId);
      roster.teams.B = removePlayer(roster.teams.B, playerId);
      if (response === "maybe") roster.maybe.push(player);
      if (response === "out") roster.declined.push(player);
    } else if (!alreadyGoing && !alreadyWaiting) {
      roster.waitlist.push(player);
    }
  }

  const promoted = fillOpenSpots(roster).filter(id => idOf(id) !== idOf(player));
  return { roster, promoted };
}

function validCapacity(value) {
  return value === null || (Number.isInteger(value) && value >= 1 && value <= 100);
}

module.exports = { changeRoster, validCapacity };
