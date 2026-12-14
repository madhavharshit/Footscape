const express = require("express");
const Notification = require("../models/Notification");
const authenticate = require("../middleware/authenticate");
const { serializeNotification } = require("../utils/notifications");

const router = express.Router();
router.use(authenticate);
const newestFirst = { createdAt: -1, _id: -1 };

router.get("/", async (req, res, next) => {
  try {
    const notifications = await Notification.find({ user: req.user._id, dismissedAt: null }).sort(newestFirst).limit(40);
    return res.json({ notifications: notifications.map(serializeNotification) });
  } catch (error) { return next(error); }
});

router.patch("/:notificationId/read", async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.notificationId, user: req.user._id, dismissedAt: null },
      { readAt: new Date() },
      { new: true },
    );
    if (!notification) return res.status(404).json({ message: "Notification not found" });
    const item = serializeNotification(notification);
    req.app.get("io")?.to(`user:${req.user.id}`).emit("notification:read", item);
    return res.json({ notification: item });
  } catch (error) { return next(error); }
});

router.patch("/read-all", async (req, res, next) => {
  try {
    await Notification.updateMany({ user: req.user._id, readAt: null, dismissedAt: null }, { readAt: new Date() });
    req.app.get("io")?.to(`user:${req.user.id}`).emit("notifications:read-all");
    return res.json({ ok: true });
  } catch (error) { return next(error); }
});

router.patch("/clear-older", async (req, res) => {
  const inbox = { user: req.user._id, dismissedAt: null };
  const third = await Notification.findOne(inbox).sort(newestFirst).skip(2).select("createdAt");
  if (!third) return res.json({ keepFrom: null });

  await Notification.updateMany({
    ...inbox,
    $or: [{ createdAt: { $lt: third.createdAt } }, { createdAt: third.createdAt, _id: { $lt: third._id } }],
  }, { dismissedAt: new Date() });
  const result = { keepFrom: { id: third.id, createdAt: third.createdAt } };
  req.app.get("io")?.to(`user:${req.user.id}`).emit("notifications:cleared", result);
  return res.json(result);
});

module.exports = router;
