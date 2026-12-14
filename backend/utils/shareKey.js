const { createHmac, timingSafeEqual } = require("node:crypto");

// This capability covers a single preview, never the authenticated fixture endpoint.
function fixtureShareKey(id, kind) {
  const secret = process.env.SHARE_SECRET || process.env.JWT_SECRET;
  if (!secret) return undefined;
  return createHmac("sha256", secret).update(`footscape-preview:v1:${kind}:${id}`).digest("hex").slice(0, 32);
}

function matchesShareKey(id, kind, key) {
  const expected = fixtureShareKey(id, kind);
  return Boolean(expected && /^[a-f0-9]{32}$/.test(key) && timingSafeEqual(Buffer.from(key), Buffer.from(expected)));
}

module.exports = { fixtureShareKey, matchesShareKey };
