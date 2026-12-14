const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    guestCreatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    guestCommunity: { type: mongoose.Schema.Types.ObjectId, ref: "Community" },
    passwordHash: {
      type: String,
      required() { return !this.googleSubject && !this.guestCommunity; },
      select: false,
    },
    googleSubject: { type: String, unique: true, sparse: true, select: false },
    deletedAt: { type: Date },
    emailVerifiedAt: { type: Date },
    sessionVersion: { type: Number, default: 0 },
    globalRole: {
      type: String,
      enum: ["member", "partner", "admin", "master_admin"],
      default: "member",
      index: true,
    },
  },
  { timestamps: true }
);

userSchema.virtual("initials").get(function getInitials() {
  return this.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "U";
});

userSchema.set("toJSON", { virtuals: true });

module.exports = mongoose.model("User", userSchema);
