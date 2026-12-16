const mongoose = require("mongoose");

const { membershipRoles } = require("../utils/communityRoles.mjs");

const membershipSchema = new mongoose.Schema({
  community: { type: mongoose.Schema.Types.ObjectId, ref: "Community", required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  nickname: { type: String, trim: true, maxlength: 32 },
  role: { type: String, enum: membershipRoles, default: "member" },
}, { timestamps: true });

membershipSchema.index({ community: 1, user: 1 }, { unique: true });

module.exports = mongoose.model("Membership", membershipSchema);
