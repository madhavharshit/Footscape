const mongoose = require("mongoose");
const cities = require("../config/cities.json");

const statSchema = new mongoose.Schema({
  player: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  goals: { type: Number, default: 0, min: 0 },
  assists: { type: Number, default: 0, min: 0 },
}, { _id: false });

const eventSchema = new mongoose.Schema({
  type: { type: String, enum: ["goal", "custom", "yellow-card", "second-yellow", "red-card", "goal-disallowed", "card-revoked"], required: true },
  player: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  team: { type: String, enum: ["A", "B"] },
  overturned: { type: Boolean, default: false },
  postMatch: Boolean,
  reverses: { type: mongoose.Schema.Types.ObjectId },
  message: { type: String, required: true, trim: true, maxlength: 240 },
  elapsedSeconds: { type: Number, required: true, min: 0 },
}, { timestamps: true });

const penaltySchema = new mongoose.Schema({
  player: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  team: { type: String, enum: ["A", "B"], required: true },
  scored: { type: Boolean, required: true },
}, { _id: false });

const shootoutSchema = new mongoose.Schema({
  startedAt: { type: Date, required: true },
  kicks: [penaltySchema],
}, { _id: false });

const resultSchema = new mongoose.Schema({
  scoreA: { type: Number, required: true, min: 0 },
  scoreB: { type: Number, required: true, min: 0 },
  outcome: { type: String, enum: ["team-a", "team-b", "draw"], required: true },
}, { _id: false });

const fixtureSchema = new mongoose.Schema({
  community: { type: mongoose.Schema.Types.ObjectId, ref: "Community", required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  dateTime: { type: Date, required: true },
  duration: { type: Number, default: 90, min: 1, max: 360 },
  venue: { type: String, trim: true, default: "" },
  city: { type: String, enum: ["", ...cities], default: "" },
  description: { type: String, trim: true, default: "" },
  status: { type: String, enum: ["scheduled", "completed", "abandoned", "cancelled"], default: "scheduled" },
  category: { type: String, enum: ["season", "friendly"], default: "season" },
  potmWinner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  potmDecidedAt: Date,
  mvpBallots: [{
    _id: false,
    voter: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    nominee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  }],
  mvpWinner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  ballots: [{
    _id: false,
    voter: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    nominee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  }],
  liveTracking: { type: Boolean, default: true },
  startedAt: { type: Date, default: null },
  extraTimeStartedAt: Date,
  shootout: shootoutSchema,
  endedAt: { type: Date },
  result: { type: resultSchema, default: null },
  timer: {
    paused: { type: Boolean, default: false },
    pausedAt: { type: Date, default: null },
    pausedDurationSeconds: { type: Number, default: 0, min: 0 },
  },
  capacity: { type: Number, min: 1, max: 100, default: null },
  playersPerSide: { type: Number, min: 1, max: 50, default: null },
  maybe: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  declined: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  waitlist: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  waitlistOrigin: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  rsvp: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  positions: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
  formations: { A: String, B: String },
  captains: { A: String, B: String },
  lineupLocked: { type: Boolean, default: false },
  teams: {
    A: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    B: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  stats: [statSchema],
  events: [eventSchema],
}, { timestamps: true, optimisticConcurrency: true });

module.exports = mongoose.model("Fixture", fixtureSchema);
