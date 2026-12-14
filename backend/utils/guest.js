const User = require("../models/User");
const Membership = require("../models/Membership");

function newGuest(input, community, creator) {
  const name = typeof input === "string" ? input.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > 80) return null;
  const guest = new User({ name, guestCreatedBy: creator, guestCommunity: community });
  guest.email = guest.id + "@guests.invalid";
  guest.username = "@guest-" + guest.id;
  return guest;
}

async function saveGuest(guest, session) {
  await guest.save({ session });
  await Membership.create([{ user: guest._id, community: guest.guestCommunity }], { session });
}

module.exports = { newGuest, saveGuest };
