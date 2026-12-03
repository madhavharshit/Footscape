const Community = require("../models/Community");

// Claim a write on the community before creating related records in a transaction.
// A concurrent deletion then conflicts with this write and MongoDB retries the transaction.
function lockCommunity(filter, session) {
  return Community.findOneAndUpdate(
    filter, { $currentDate: { updatedAt: true } }, { new: true, session, timestamps: false },
  );
}

module.exports = { lockCommunity };
