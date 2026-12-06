import notificationModel from "../models/notification.model.js";
import userModel from "../models/users.model.js";

export async function createNotification({ realtime, recipient, booking, type, message }) {
  const notification = await notificationModel.create({
    recipient,
    booking: booking || null,
    type,
    message
  });

  await userModel.updateOne(
    { _id: recipient },
    { $inc: { unreadNotificationCount: 1 } }
  );

  realtime?.to(`user:${recipient}`).emit("notification:new", notification);
  return notification;
}
