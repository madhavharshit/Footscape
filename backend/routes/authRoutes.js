const crypto = require("node:crypto");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const AuthOtp = require("../models/AuthOtp");
const authenticate = require("../middleware/authenticate");
const { emailConfigured, sendAuthOtp } = require("../utils/email");

const router = express.Router();
const MASTER_ADMIN_EMAIL = "mittal.sawaransh@gmail.com";
const OTP_LIFETIME_MS = 10 * 60 * 1000;
const RESEND_DELAY_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const limitCodeRequests = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many code requests. Try again in a few minutes." },
});
const toPublicUser = (user) => ({ id: user.id, name: user.name, email: user.email, username: user.username, initials: user.initials, globalRole: user.email === MASTER_ADMIN_EMAIL ? "master_admin" : (user.globalRole || "member") });
const createToken = (user) => jwt.sign({ userId: user.id, sessionVersion: user.sessionVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: "7d" });

const normalizeEmail = (value) => typeof value === "string" ? value.trim().toLowerCase() : "";
const validEmail = (value) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const validPassword = (value) => typeof value === "string" && value.length >= 6 && Buffer.byteLength(value, "utf8") <= 72;
const hash = (value) => crypto.createHmac("sha256", process.env.JWT_SECRET).update(value).digest("hex");

function requireMail(req, res, next) {
  if (!emailConfigured()) return res.status(503).json({ message: "Email delivery is temporarily unavailable. Please try again later." });
  return next();
}

async function startChallenge({ purpose, email, user, pendingUser, deliver = true }, res) {
  const now = Date.now();
  const verificationId = crypto.randomUUID();
  const code = crypto.randomInt(0, 1000000).toString().padStart(6, "0");
  // A stable internal ID gives concurrent requests one shared resend cooldown.
  const id = hash(`challenge:${purpose}:${email}`).slice(0, 24);
  try {
    await AuthOtp.updateOne(
      { _id: id, updatedAt: { $lte: new Date(now - RESEND_DELAY_MS) } },
      { $set: {
        purpose, email, verificationId, codeHash: hash(`code:${verificationId}:${code}`),
        user: user?._id ?? null, sessionVersion: user?.sessionVersion ?? 0,
        pendingUser: pendingUser ?? {}, attempts: 0, expiresAt: new Date(now + OTP_LIFETIME_MS),
      } },
      { upsert: true },
    );
  } catch (error) {
    if (error.code === 11000) return res.status(429).json({ message: "Wait one minute before requesting another code." });
    throw error;
  }

  if (deliver) {
    const send = () => sendAuthOtp({ to: email, code, purpose });
    if (purpose === "reset") {
      // Return the same response for known and unknown addresses before calling the provider.
      res.status(202).json({ verificationId, email });
      void send().catch((error) => console.error("Could not send password recovery email:", error.code || error.name));
      return;
    }
    try {
      await send();
    } catch (error) {
      await AuthOtp.deleteOne({ _id: id, verificationId });
      console.error("Could not send Footscape verification email:", error.code || error.name);
      return res.status(503).json({ message: "Couldn’t send the email. Please try again." });
    }
  }

  return res.status(202).json({ verificationId, email });
}

async function claimChallenge(req, res, purposes) {
  const { verificationId, code } = req.body || {};
  if (typeof verificationId !== "string" || !/^[a-f0-9-]{36}$/.test(verificationId) || typeof code !== "string" || !/^\d{6}$/.test(code)) {
    res.status(400).json({ message: "Enter the six-digit verification code." });
    return null;
  }

  const active = { verificationId, purpose: { $in: purposes }, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } };
  const otp = await AuthOtp.findOneAndDelete({
    ...active,
    codeHash: hash(`code:${verificationId}:${code}`),
    ...(purposes.includes("reset") ? { user: { $ne: null } } : {}),
  }).select("+pendingUser.passwordHash");
  if (otp) return otp;

  const attempted = await AuthOtp.findOneAndUpdate(active, { $inc: { attempts: 1 } }, { returnDocument: "after", timestamps: false });
  if (attempted && attempted.attempts < MAX_ATTEMPTS) {
    res.status(401).json({ message: "That verification code is incorrect." });
  } else {
    res.status(400).json({ message: "This code is no longer valid. Request a new one." });
  }
  return null;
}

async function credentialsUser({ email, password } = {}) {
  const identifier = normalizeEmail(email);
  if (!identifier || typeof password !== "string" || !password) return null;
  const user = await User.findOne({ $or: [{ email: identifier }, { username: identifier }] }).select("+passwordHash");
  return user && await bcrypt.compare(password, user.passwordHash) ? user : null;
}

router.post("/login", async (req, res) => {
  const user = await credentialsUser(req.body);
  if (!user) return res.status(401).json({ message: "Email or password is incorrect" });
  return res.json({ user: toPublicUser(user), token: createToken(user), isNewUser: false });
});

router.post(["/signup", "/signup/request"], requireMail, limitCodeRequests, async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  if (!name || name.length > 80 || !validEmail(email) || !validPassword(password)) {
    return res.status(400).json({ message: "Enter a name, a valid email, and a password between 6 characters and 72 bytes." });
  }
  const username = `@${email.split("@")[0]}`;
  const existing = await User.exists({ $or: [{ email }, { username }] });
  if (existing) return res.status(409).json({ message: "This email or username is already in use. Try signing in or resetting your password." });
  const passwordHash = await bcrypt.hash(password, 12);
  return startChallenge({ purpose: "signup", email, pendingUser: { name, username, passwordHash } }, res);
});

router.post("/login/request", requireMail, limitCodeRequests, async (req, res) => {
  const user = await credentialsUser(req.body);
  if (!user) return res.status(401).json({ message: "Email or password is incorrect" });
  return startChallenge({ purpose: "login", email: user.email, user }, res);
});

router.post("/verify-otp", async (req, res) => {
  const otp = await claimChallenge(req, res, ["signup", "login"]);
  if (!otp) return;

  if (otp.purpose === "signup") {
    try {
      const { name, username, passwordHash } = otp.pendingUser;
      const user = await User.create({ name, email: otp.email, username, passwordHash });
      return res.status(201).json({ user: toPublicUser(user), token: createToken(user), isNewUser: true });
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ message: "This email or username is already in use. Try signing in." });
      throw error;
    }
  }

  const user = await User.findById(otp.user);
  if (!user || (user.sessionVersion ?? 0) !== otp.sessionVersion) return res.status(401).json({ message: "Sign in again to request a new code." });
  return res.json({ user: toPublicUser(user), token: createToken(user), isNewUser: false });
});

router.post("/password/reset/request", requireMail, limitCodeRequests, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!validEmail(email)) return res.status(400).json({ message: "Enter a valid email address." });

  const user = await User.findOne({ email });
  return startChallenge({ purpose: "reset", email, user, deliver: Boolean(user) }, res);
});

router.post("/password/reset/confirm", async (req, res) => {
  const password = req.body?.password;
  if (!validPassword(password)) {
    return res.status(400).json({ message: "Choose a password between 6 characters and 72 bytes." });
  }

  const otp = await claimChallenge(req, res, ["reset"]);
  if (!otp) return;

  const version = otp.sessionVersion === 0
    ? { $or: [{ sessionVersion: 0 }, { sessionVersion: { $exists: false } }] }
    : { sessionVersion: otp.sessionVersion };
  const result = await User.updateOne({ _id: otp.user, ...version }, {
    $set: { passwordHash: await bcrypt.hash(password, 12) },
    $inc: { sessionVersion: 1 },
  });

  if (!result.modifiedCount) return res.status(400).json({ message: "This code is no longer valid. Request a new one." });
  req.app.get("io")?.in(`user:${otp.user}`).disconnectSockets(true);
  return res.json({ message: "Password updated. Sign in with your new password." });
});

router.get("/me", authenticate, (req, res) => res.json({ user: toPublicUser(req.user) }));
module.exports = router;
