const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  community: { type: mongoose.Schema.Types.ObjectId, ref: "Community" },
  fixture: { type: mongoose.Schema.Types.ObjectId, ref: "Fixture" },
  type: { type: String, enum: ["fixture-created", "fixture-updated", "fixture-cancelled", "fixture-completed", "fixture-reminder", "waitlist-promoted", "fixture-assigned", "admin-update"], required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  message: { type: String, required: true, trim: true, maxlength: 280 },
  readAt: { type: Date, default: null },
  dismissedAt: { type: Date, default: null },
  dedupeKey: { type: String, unique: true, sparse: true },
}, { timestamps: true });

notificationSchema.index({ user: 1, dismissedAt: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
