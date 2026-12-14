const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  source: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  target: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  sourceVersion: Number, targetVersion: Number,
  sourceEmail: String, targetEmail: String,
  codes: String, proof: String,
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

module.exports = mongoose.model("MergeRequest", schema);
