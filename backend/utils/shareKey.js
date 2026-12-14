const { createHmac, timingSafeEqual } = require("node:crypto");

// Separate scopes keep preview links and opaque ballot choices distinct.
function fixtureShareKey(id, kind) {
  const secret = process.env.SHARE_SECRET || process.env.JWT_SECRET;
  if (!secret) return undefined;
  return createHmac("sha256", secret).update(`footscape-preview:v1:${kind}:${id}`).digest("hex").slice(0, 32);
}

function matchesShareKey(id, kind, key) {
  const expected = fixtureShareKey(id, kind);
  return Boolean(expected && /^[a-f0-9]{32}$/.test(key) && timingSafeEqual(Buffer.from(key), Buffer.from(expected)));
}

// A choice stays bound to this player if the host rearranges the roster.
const voteChoiceKey = (fixtureId, playerId) => fixtureShareKey(fixtureId, "vote:" + playerId);

module.exports = { fixtureShareKey, matchesShareKey, voteChoiceKey };
