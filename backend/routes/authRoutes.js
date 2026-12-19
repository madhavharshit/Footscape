const crypto = require("node:crypto");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const AuthOtp = require("../models/AuthOtp");
const GoogleChallenge = require("../models/GoogleChallenge");
const authenticate = require("../middleware/authenticate");
const { emailConfigured, sendAuthOtp } = require("../utils/email");
const { passwordChangeError } = require("../utils/passwordChange.mjs");

const router = express.Router();
const MASTER_ADMIN_EMAIL = "mittal.sawaransh@gmail.com";
const OTP_LIFETIME_MS = 10 * 60 * 1000;
const GOOGLE_CHALLENGE_LIFETIME_MS = 10 * 60 * 1000;
const RESEND_DELAY_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const google = new OAuth2Client();
const limitGoogleChallenges = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many Google sign-in attempts. Try again in a few minutes." },
});
const limitCodeRequests = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many code requests. Try again in a few minutes." },
});
const limitSignIn = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many sign-in attempts. Try again in a few minutes." },
});
const toPublicUser = (user) => ({ id: user.id, name: user.name, email: user.email, username: user.username, initials: user.initials, globalRole: user.email === MASTER_ADMIN_EMAIL ? "master_admin" : (user.globalRole || "member") });
const createToken = (user) => jwt.sign({ userId: user.id, sessionVersion: user.sessionVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: "7d" });

const normalizeEmail = (value) => typeof value === "string" ? value.trim().toLowerCase() : "";
const validEmail = (value) => {
  const [local, domain, extra] = value.split("@");
  return value.length <= 254 && extra === undefined && local.length <= 64 &&
    /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i.test(local) &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(domain || "");
};
const fieldError = (res, field, message, status = 400) => res.status(status).json({ field, message });
const duplicateEmail = res => fieldError(res, "email", "An account with this email already exists. Sign in or reset your password.", 409);
const signupPasswordError = (value) => {
  if (typeof value !== "string" || !value) return "Enter your password.";
  if (value.length < 6) return "Use at least 6 characters.";
  if (Buffer.byteLength(value, "utf8") > 72) return "Use a shorter password. The limit is 72 bytes.";
  return "";
};
const hash = (value) => crypto.createHmac("sha256", process.env.JWT_SECRET).update(value).digest("hex");

async function createVerifiedUser(details) {
  const username = `@${details.email.split("@")[0]}`;
  for (const candidate of [username, `${username}-${crypto.randomBytes(5).toString("hex")}`]) {
    try {
      return await User.create({ ...details, username: candidate, emailVerifiedAt: new Date() });
    } catch (error) {
      if (error.code !== 11000 || error.keyPattern?.googleSubject || error.keyPattern?.email ||
          await User.exists({ email: details.email })) throw error;
    }
  }
  return null;
}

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

async function claimChallenge(req, res, purposes, scope = {}) {
  const { verificationId, code } = req.body || {};
  if (typeof verificationId !== "string" || !/^[a-f0-9-]{36}$/.test(verificationId) || typeof code !== "string" || !/^\d{6}$/.test(code)) {
    fieldError(res, "code", "Enter the six-digit verification code.");
    return null;
  }

  const active = { ...scope, verificationId, purpose: { $in: purposes }, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } };
  const otp = await AuthOtp.findOneAndDelete({
    ...active,
    codeHash: hash(`code:${verificationId}:${code}`),
    ...(purposes.includes("reset") ? { user: { $ne: null } } : {}),
  }).select("+pendingUser.passwordHash");
  if (otp) return otp;

  const attempted = await AuthOtp.findOneAndUpdate(active, { $inc: { attempts: 1 } }, { returnDocument: "after", timestamps: false });
  if (attempted && attempted.attempts < MAX_ATTEMPTS) {
    fieldError(res, "code", "That verification code is incorrect.", 401);
  } else {
    res.status(400).json({ message: "This code is no longer valid. Request a new one." });
  }
  return null;
}

async function checkCredentials(req, res) {
  const identifier = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  if (!identifier) { fieldError(res, "email", "Enter your email or username."); return null; }
  const isUsername = /^@?[^@\s]+$/.test(identifier);
  if (!isUsername && !validEmail(identifier)) { fieldError(res, "email", "Enter a valid email address or username."); return null; }
  if (typeof password !== "string" || !password) { fieldError(res, "password", "Enter your password."); return null; }

  const username = identifier.startsWith("@") ? identifier : "@" + identifier;
  const user = await User.findOne({ $or: [{ email: identifier }, { username }] }).select("+passwordHash");
  if (user && !user.guestCommunity && !user.deletedAt && user.passwordHash && await bcrypt.compare(password, user.passwordHash)) return user;
  res.status(401).json({ message: "Email, username, or password is incorrect." });
  return null;
}

router.post("/login", limitSignIn, async (req, res) => {
  const user = await checkCredentials(req, res);
  if (!user) return;
  return res.json({ user: toPublicUser(user), token: createToken(user), isNewUser: false });
});

router.post("/google/challenge", limitGoogleChallenges, async (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  res.set("Cache-Control", "no-store");
  if (!clientId) return res.sendStatus(204);
  const nonce = crypto.randomBytes(32).toString("base64url");
  await GoogleChallenge.create({ _id: hash(`google:${nonce}`), expiresAt: new Date(Date.now() + GOOGLE_CHALLENGE_LIFETIME_MS) });
  return res.json({ clientId, nonce, expiresInMs: GOOGLE_CHALLENGE_LIFETIME_MS });
});

router.post("/google", limitSignIn, async (req, res) => {
  const audience = process.env.GOOGLE_CLIENT_ID;
  res.set("Cache-Control", "no-store");
  if (!audience) return res.status(503).json({ message: "Google sign-in is currently unavailable." });
  const { credential, nonce } = req.body || {};
  if (typeof credential !== "string" || credential.length > 8192 || typeof nonce !== "string" || !/^[\w-]{43}$/.test(nonce)) {
    return res.status(400).json({ message: "Start Google sign-in again." });
  }
  let identity;
  try { identity = (await google.verifyIdToken({ idToken: credential, audience })).getPayload(); }
  catch { return res.status(401).json({ message: "Google sign-in couldn’t be verified. Try again." }); }
  if (identity?.nonce !== nonce || typeof identity.sub !== "string" || !identity.sub) {
    return res.status(401).json({ message: "Google sign-in couldn’t be verified. Try again." });
  }
  const challenge = await GoogleChallenge.findOneAndDelete({ _id: hash(`google:${nonce}`), expiresAt: { $gt: new Date() } });
  if (!challenge) return res.status(401).json({ message: "This Google sign-in expired. Try again." });
  const email = normalizeEmail(identity.email);
  const domain = email.split("@")[1];
  if (!validEmail(email) || identity.email_verified !== true ||
      (domain !== "gmail.com" && identity.hd?.toLowerCase() !== domain)) {
    return res.status(403).json({ message: "Choose your Gmail or school Google Workspace account to continue." });
  }

  let user = await User.findOne({ googleSubject: identity.sub, deletedAt: null });
  let isNewUser = false;
  if (!user) {
    if (await User.exists({ email })) return duplicateEmail(res);
    const name = (typeof identity.name === "string" ? identity.name.trim().slice(0, 80) : "") || "Footscape player";
    try {
      user = await createVerifiedUser({ name, email, googleSubject: identity.sub });
      isNewUser = Boolean(user);
    } catch (error) {
      if (error.code !== 11000) throw error;
      user = await User.findOne({ googleSubject: identity.sub, deletedAt: null });
      if (!user) return duplicateEmail(res);
    }
  }
  if (!user) return res.status(503).json({ message: "Couldn’t create your account. Try again." });
  if (user.email !== email) return res.status(403).json({ message: "This Google account’s email has changed. Use another sign-in method for your Footscape account." });
  return res.status(isNewUser ? 201 : 200).json({ user: toPublicUser(user), token: createToken(user), isNewUser });
});

router.post(["/signup", "/signup/request"], limitCodeRequests, async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  if (!name) return fieldError(res, "name", "Enter your name.");
  if (name.length > 80) return fieldError(res, "name", "Use 80 characters or fewer for your name.");
  if (!validEmail(email)) return fieldError(res, "email", "Enter a valid email address.");
  const passwordError = signupPasswordError(password);
  if (passwordError) return fieldError(res, "password", passwordError);
  if (await User.exists({ email })) return duplicateEmail(res);
  if (!emailConfigured()) return res.status(503).json({ message: "Email delivery is temporarily unavailable. Please try again later." });

  const passwordHash = await bcrypt.hash(password, 12);
  return startChallenge({ purpose: "signup", email, pendingUser: { name, passwordHash } }, res);
});

router.post("/login/request", requireMail, limitCodeRequests, limitSignIn, async (req, res) => {
  const user = await checkCredentials(req, res);
  if (!user) return;
  return startChallenge({ purpose: "login", email: user.email, user }, res);
});

router.post("/verify-otp", async (req, res) => {
  const otp = await claimChallenge(req, res, ["signup", "login"]);
  if (!otp) return;

  if (otp.purpose === "signup") {
    const { name, passwordHash } = otp.pendingUser;
    try {
      const user = await createVerifiedUser({ name, email: otp.email, passwordHash });
      if (user) return res.status(201).json({ user: toPublicUser(user), token: createToken(user), isNewUser: true });
    } catch (error) {
      if (error.code === 11000) return duplicateEmail(res);
      throw error;
    }
    return res.status(503).json({ message: "Couldn’t finish creating your account. Request a new code and try again." });
  }

  const user = await User.findById(otp.user);
  if (!user || user.guestCommunity || user.deletedAt || (user.sessionVersion ?? 0) !== otp.sessionVersion) return res.status(401).json({ message: "Sign in again to request a new code." });
  return res.json({ user: toPublicUser(user), token: createToken(user), isNewUser: false });
});

router.post("/password/reset/request", requireMail, limitCodeRequests, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!validEmail(email)) return fieldError(res, "email", "Enter a valid email address.");

  const user = await User.findOne({ email });
  return startChallenge({ purpose: "reset", email, user, deliver: Boolean(user && !user.guestCommunity && !user.deletedAt) }, res);
});

router.post("/password/reset/confirm", async (req, res) => {
  const password = req.body?.password;
  const passwordError = signupPasswordError(password);
  if (passwordError) return fieldError(res, "password", passwordError);

  const otp = await claimChallenge(req, res, ["reset"]);
  if (!otp) return;

  const updated = await applyPassword(req, otp, await bcrypt.hash(password, 12));
  if (!updated) return res.status(400).json({ message: "This code is no longer valid. Request a new one." });
  return res.json({ message: "Password updated. Sign in with your new password." });
});

async function applyPassword(req, otp, passwordHash) {
  const version = otp.sessionVersion === 0
    ? { $or: [{ sessionVersion: 0 }, { sessionVersion: { $exists: false } }] }
    : { sessionVersion: otp.sessionVersion };
  const result = await User.updateOne({ _id: otp.user, email: otp.email, deletedAt: null, guestCommunity: null, ...version }, {
    $set: { passwordHash },
    $inc: { sessionVersion: 1 },
  });
  if (!result.modifiedCount) return false;
  req.app.get("io")?.in(`user:${otp.user}`).disconnectSockets(true);
  return true;
}

router.get("/password/status", authenticate, async (req, res) => {
  const hasPassword = await User.exists({ _id: req.user._id, passwordHash: { $type: "string", $ne: "" } });
  res.set("Cache-Control", "no-store");
  return res.json({ hasPassword: Boolean(hasPassword) });
});

router.post("/password/change/request", authenticate, limitCodeRequests, requireMail, async (req, res) => {
  const user = await User.findById(req.user._id).select("+passwordHash");
  if (!user || user.deletedAt || user.guestCommunity || user.sessionVersion !== req.user.sessionVersion) {
    return res.status(401).json({ message: "Sign in again to change your password." });
  }
  const error = passwordChangeError(req.body || {}, Boolean(user.passwordHash));
  if (error) return fieldError(res, error.field, error.message);
  if (user.passwordHash && !await bcrypt.compare(req.body.currentPassword, user.passwordHash)) {
    return fieldError(res, "currentPassword", "Your current password is incorrect.");
  }

  // Bind the proposed password to this challenge. Confirmation accepts only the code and ID.
  const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
  return startChallenge({ purpose: "passwordChange", user, email: user.email, pendingUser: { passwordHash } }, res);
});

router.post("/password/change/confirm", authenticate, async (req, res) => {
  const otp = await claimChallenge(req, res, ["passwordChange"], {
    user: req.user._id, email: req.user.email, sessionVersion: req.user.sessionVersion ?? 0,
  });
  if (!otp) return;
  if (!otp.pendingUser?.passwordHash || !await applyPassword(req, otp, otp.pendingUser.passwordHash)) {
    return res.status(400).json({ message: "This code is no longer valid. Request a new one." });
  }
  res.set("Cache-Control", "no-store");
  return res.json({ token: createToken({ id: req.user.id, sessionVersion: otp.sessionVersion + 1 }) });
});

router.get("/me", authenticate, (req, res) => res.json({ user: toPublicUser(req.user) }));
module.exports = router;
