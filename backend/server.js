const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const dotenv = require("dotenv");
dotenv.config();
const cors = require("cors");
const { createServer } = require("http");
const { Server } = require("socket.io");
const { sessionUser } = require("./middleware/authenticate");
const connectDatabase = require("./config/database");
const authRoutes = require("./routes/authRoutes");
const leaderboardRoutes = require("./routes/leaderboardRoutes");
const communityRoutes = require("./routes/communityRoutes");
const fixtureRoutes = require("./routes/fixtureRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const userRoutes = require("./routes/userRoutes");
const venueRoutes = require("./routes/venueRoutes");
const adminRoutes = require("./routes/adminRoutes");
const razorpayWebhook = require("./routes/razorpayWebhook");
const Membership = require("./models/Membership");
const { sendFixtureReminders } = require("./utils/notifications");

const app = express();
if (process.env.RENDER === "true") app.set("trust proxy", 1);
const PORT = process.env.PORT || 8000;
const httpServer = createServer(app);
const allowedOrigins = (process.env.CLIENT_URL || "").split(",").map((origin) => origin.trim()).filter(Boolean);
const isAllowedOrigin = (origin) => !origin || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) || allowedOrigins.includes(origin);
const corsOptions = {
  origin(origin, callback) {
    callback(isAllowedOrigin(origin) ? null : new Error("This website is not allowed to access the Footscape API"), isAllowedOrigin(origin));
  },
};
const io = new Server(httpServer, { cors: corsOptions });
app.set("io", io);

io.use(async (socket, next) => {
  try {
    const user = await sessionUser(socket.handshake.auth?.token);
    if (!user) return next(new Error("Authentication required"));
    socket.userId = user.id;
    socket.data.globalRole = user.globalRole;
    next();
  } catch (error) {
    next(new Error(error instanceof jwt.JsonWebTokenError ? "Authentication required" : "Session verification unavailable"));
  }
});

io.on("connection", (socket) => {
  socket.join(`user:${socket.userId}`);
  if (["admin", "master_admin"].includes(socket.data.globalRole)) socket.join("admin:workspace");
  socket.on("venue:watch", id => {
    if (socket.data.venueRoom) socket.leave(socket.data.venueRoom);
    if (typeof id === "string" && /^[a-f0-9]{24}$/.test(id)) {
      socket.data.venueRoom = "venue:" + id;
      socket.join(socket.data.venueRoom);
    }
  });
  socket.on("community:join", async (communityId, acknowledge) => {
    try {
      const member = await Membership.exists({ user: socket.userId, community: communityId });
      if (member) await socket.join(`community:${communityId}`);
      if (typeof acknowledge === "function") acknowledge(Boolean(member));
    } catch {
      if (typeof acknowledge === "function") acknowledge(false);
    }
  });
});

app.use(cors(corsOptions));
app.post("/api/venues/razorpay-webhook", express.raw({ type: "application/json", limit: "1mb" }), razorpayWebhook);
app.use(express.json());

app.get("/", (req,res) => {
 
    res.send("Footscape Backend Running");
});

app.get("/api/health", (req, res) => {
  res.set("Cache-Control", "no-store");
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ status: "unavailable", database: "disconnected" });
  }
  const revision = process.env.RENDER_GIT_COMMIT;
  if (revision && /^[a-f0-9]{40}$/i.test(revision)) res.set("X-Footscape-Revision", revision);
  if (req.query.client === "wristle") {
    const teamGoals = fixtureRoutes.stack.some(layer => layer.route?.path === "/:fixtureId/team-goals" && layer.route.methods.post);
    return res.json({ status: "ok", database: "connected", teamGoals });
  }
  res.json({ status: "ok", database: "connected" });
});

app.use("/api/share", require("./routes/shareRoutes"));
app.use("/api/auth", authRoutes);
app.use("/api/leaderboards", leaderboardRoutes);
app.use("/api/communities", communityRoutes);
app.use("/api/fixtures", fixtureRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/venues", venueRoutes);

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  console.error(error);
  res.status(500).json({ message: "Something went wrong on the server" });
});

httpServer.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Check http://localhost:${PORT}/api/health before starting another Footscape server.`);
  } else {
    console.error("HTTP server error:", error.message);
  }
  process.exit(1);
});

connectDatabase().then(() => httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    sendFixtureReminders(io).catch((error) => console.error("Could not send fixture reminders:", error.message));
    setInterval(() => sendFixtureReminders(io).catch((error) => console.error("Could not send fixture reminders:", error.message)), 60 * 1000);
})).catch((error) => {
  console.error("Unable to start server:", error.message);
  process.exit(1);
});
