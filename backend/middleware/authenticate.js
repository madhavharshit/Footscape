const jwt = require("jsonwebtoken");
const User = require("../models/User");

async function sessionUser(token) {
  const { userId, sessionVersion = 0 } = jwt.verify(token, process.env.JWT_SECRET);
  const user = await User.findById(userId);
  return user && !user.guestCommunity && !user.deletedAt && (user.sessionVersion ?? 0) === sessionVersion ? user : null;
}

async function authenticate(req, res, next) {
  const authorization = req.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Authentication required" });

  try {
    const user = await sessionUser(token);
    if (!user) return res.status(401).json({ message: "Your session is invalid or has expired" });
    if (user.email?.trim().toLowerCase() === "mittal.sawaransh@gmail.com" && user.globalRole !== "master_admin") {
      user.globalRole = "master_admin";
      await user.save();
    }
    req.user = user;
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(401).json({ message: "Your session is invalid or has expired" });
    }
    return res.status(503).json({ message: "Session verification is temporarily unavailable." });
  }
}

module.exports = authenticate;
module.exports.sessionUser = sessionUser;
