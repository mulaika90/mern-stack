import notificationModel from "../models/notification.model.js";
import userModel from "../models/users.model.js";

async function listNotifications(req, res) {
  try {
    const [notifications, unreadCount] = await Promise.all([
      notificationModel.find({ recipient: req.user.id })
        .populate("booking", "trackingNumber serviceType status")
        .sort({ createdAt: -1 })
        .limit(50),
      notificationModel.countDocuments({ recipient: req.user.id, readAt: null })
    ]);

    await userModel.updateOne(
      { _id: req.user.id },
      { $set: { unreadNotificationCount: unreadCount } }
    );

    return res.status(200).json({ notifications, unreadCount });
  } catch (error) {
    console.error("List notifications error:", error);
    return res.status(500).json({ message: "Could not load notifications" });
  }
}

async function markNotificationRead(req, res) {
  try {
    const notification = await notificationModel.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user.id, readAt: null },
      { $set: { readAt: new Date() } },
      { new: true }
    );

    if (notification) {
      await userModel.updateOne(
        { _id: req.user.id, unreadNotificationCount: { $gt: 0 } },
        { $inc: { unreadNotificationCount: -1 } }
      );
    }

    return res.status(200).json({ notification, markedRead: Boolean(notification) });
  } catch (error) {
    console.error("Mark notification read error:", error);
    return res.status(500).json({ message: "Could not update notification" });
  }
}

async function markAllNotificationsRead(req, res) {
  try {
    const unread = await notificationModel.find({
      recipient: req.user.id,
      readAt: null
    }).select("_id");

    if (unread.length) {
      const result = await notificationModel.updateMany(
        { _id: { $in: unread.map((notification) => notification._id) }, readAt: null },
        { $set: { readAt: new Date() } }
      );

      if (result.modifiedCount) {
        await userModel.updateOne(
          { _id: req.user.id, unreadNotificationCount: { $gte: result.modifiedCount } },
          { $inc: { unreadNotificationCount: -result.modifiedCount } }
        );
      }
    }

    return res.status(200).json({ unreadCount: 0 });
  } catch (error) {
    console.error("Mark all notifications read error:", error);
    return res.status(500).json({ message: "Could not update notifications" });
  }
}

export { listNotifications, markNotificationRead, markAllNotificationsRead };
