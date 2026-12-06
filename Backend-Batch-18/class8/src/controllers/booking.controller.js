import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import PDFDocument from "pdfkit";
import bookingModel from "../models/booking.model.js";
import userModel from "../models/users.model.js";
import notificationModel from "../models/notification.model.js";
import availabilitySlotModel from "../models/availability-slot.model.js";
import serviceCategoryModel from "../models/service-category.model.js";
import { createNotification } from "../services/notification.service.js";
import { emitLiveDashboardStats } from "../services/dashboard-stats.service.js";
import { recordAuditLog } from "../services/audit-log.service.js";

const servicePrices = {
  "Home service": 2500,
  "Health appointment": 3000,
  Tuition: 2000,
  Cleaning: 1800,
  "Electrical work": 2200
};

function publicBooking(booking) {
  const value = typeof booking.toObject === "function" ? booking.toObject() : { ...booking };
  delete value.publicTrackingToken;
  delete value.messages;
  delete value.rejectionHistory;
  return value;
}

async function ensurePublicTrackingToken(bookingId) {
  const existing = await bookingModel.collection.findOne(
    { _id: bookingId },
    { projection: { publicTrackingToken: 1 } }
  );
  if (existing?.publicTrackingToken) return existing.publicTrackingToken;

  const token = randomBytes(32).toString("hex");
  const result = await bookingModel.collection.updateOne(
    { _id: bookingId, publicTrackingToken: { $exists: false } },
    { $set: { publicTrackingToken: token } }
  );
  if (result.modifiedCount) return token;

  const latest = await bookingModel.collection.findOne(
    { _id: bookingId },
    { projection: { publicTrackingToken: 1 } }
  );
  if (!latest?.publicTrackingToken) {
    throw new Error("Could not persist a public booking tracking token");
  }
  return latest.publicTrackingToken;
}

async function getPublicBookingTracking(req, res) {
  const token = req.params.token;
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return res.status(404).json({ message: "Public tracking page not found" });
  }

  try {
    const booking = await bookingModel.findOne({ publicTrackingToken: token })
      .select("trackingNumber serviceType scheduledAt status statusHistory updatedAt")
      .lean();
    if (!booking) {
      return res.status(404).json({ message: "Public tracking page not found" });
    }

    res.set("Cache-Control", "no-store");
    return res.status(200).json({
      tracking: {
        trackingNumber: booking.trackingNumber,
        serviceType: booking.serviceType,
        scheduledAt: booking.scheduledAt,
        status: booking.status,
        statusHistory: (booking.statusHistory || []).map(({ status, changedAt }) => ({ status, changedAt })),
        updatedAt: booking.updatedAt
      }
    });
  } catch (error) {
    console.error("Public booking tracking error:", error);
    return res.status(500).json({ message: "Could not load booking tracking" });
  }
}

async function createBooking(req, res) {
  try {
    const { serviceType, address, area, scheduledAt, notes } = req.body;
    const providerId = typeof req.body.providerId === "string" ? req.body.providerId.trim() : "";
    const availabilitySlotId = typeof req.body.availabilitySlotId === "string"
      ? req.body.availabilitySlotId.trim()
      : "";
    const parsedDate = new Date(scheduledAt);
    if (
      typeof serviceType !== "string" ||
      !serviceType.trim() ||
      typeof address !== "string" ||
      !address.trim() ||
      !scheduledAt ||
      Number.isNaN(parsedDate.getTime())
    ) {
      return res.status(400).json({ message: "Service, address and a valid date are required" });
    }

    const categoryName = serviceType.trim();
    const storedCategories = await serviceCategoryModel.countDocuments();
    if (storedCategories) {
      const escapedName = categoryName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const activeCategory = await serviceCategoryModel.exists({
        name: { $regex: `^${escapedName}$`, $options: "i" },
        isActive: true
      });
      if (!activeCategory) {
        return res.status(400).json({ message: "Choose an active service category" });
      }
    } else if (!Object.keys(servicePrices).some((name) => name.toLowerCase() === categoryName.toLowerCase())) {
      return res.status(400).json({ message: "Choose a valid service category" });
    }

    if (Boolean(providerId) !== Boolean(availabilitySlotId)) {
      return res.status(400).json({ message: "Choose both a provider and an available time slot" });
    }

    let booking;
    if (providerId) {
      if (!mongoose.isValidObjectId(providerId) || !mongoose.isValidObjectId(availabilitySlotId)) {
        return res.status(400).json({ message: "Invalid provider or availability slot" });
      }
      const provider = await userModel.findOne({
        _id: providerId,
        role: "provider",
        isBlocked: { $ne: true },
        "providerProfile.verificationStatus": "verified"
      }).select("providerProfile.serviceType");
      if (!provider) {
        return res.status(409).json({ message: "This provider is not available or verified right now" });
      }
      const providerServiceType = provider.providerProfile?.serviceType || "";
      if (providerServiceType.toLowerCase() !== serviceType.trim().toLowerCase()) {
        return res.status(409).json({ message: "This provider does not offer the selected service" });
      }

      const bookingId = new mongoose.Types.ObjectId();
      const slot = await availabilitySlotModel.findOneAndUpdate(
        {
          _id: availabilitySlotId,
          provider: providerId,
          status: "available",
          startsAt: { $eq: parsedDate, $gt: new Date() }
        },
        { $set: { status: "booked", booking: bookingId } },
        { new: true }
      );
      if (!slot) {
        return res.status(409).json({ message: "That time slot is no longer available. Choose another slot." });
      }

      try {
        booking = await bookingModel.create({
          _id: bookingId,
          customer: req.user.id,
          provider: providerId,
          availabilitySlot: slot._id,
          serviceType: serviceType.trim(),
          address: address.trim(),
          area: typeof area === "string" ? area.trim() : "",
          scheduledAt: slot.startsAt,
          notes: typeof notes === "string" ? notes : "",
          paymentAmount: servicePrices[serviceType.trim()] || 2500,
          statusHistory: [{ status: "Requested", changedAt: new Date() }]
        });
      } catch (error) {
        try {
          await availabilitySlotModel.updateOne(
            { _id: slot._id, booking: bookingId },
            { $set: { status: "available", booking: null } }
          );
        } catch (rollbackError) {
          console.error("Availability slot rollback failed after booking creation error:", rollbackError);
        }
        throw error;
      }
    } else {
      booking = await bookingModel.create({
        customer: req.user.id,
        serviceType: serviceType.trim(),
        address: address.trim(),
        area: typeof area === "string" ? area.trim() : "",
        scheduledAt: parsedDate,
        notes: typeof notes === "string" ? notes : "",
        paymentAmount: servicePrices[serviceType.trim()] || 2500,
        statusHistory: [{ status: "Requested", changedAt: new Date() }]
      });
    }

    const realtime = req.app.get("realtime");
    const serviceRegex = new RegExp(
      `^${booking.serviceType.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
      "i"
    );
    const providers = booking.provider
      ? [{ _id: booking.provider }]
      : await userModel.find({
        role: "provider",
        isBlocked: { $ne: true },
        "providerProfile.verificationStatus": "verified",
        "providerProfile.serviceType": serviceRegex
      }).select("_id");

    const notificationResults = await Promise.allSettled(providers.map((provider) =>
      createNotification({
        realtime,
        recipient: provider._id,
        booking: booking._id,
        type: "booking_created",
        message: `New ${booking.serviceType} booking available${booking.area ? ` in ${booking.area}` : ""}.`
      })
    ));
    const notificationFailures = notificationResults.filter((result) => result.status === "rejected");
    if (notificationFailures.length > 0) {
      console.error(
        `Created booking ${booking.trackingNumber}, but ${notificationFailures.length} provider notification(s) failed:`,
        notificationFailures.map((result) => result.reason)
      );
    }
    const notificationWarning = notificationFailures.length > 0
      ? "Booking created, but some providers could not be notified."
      : providers.length === 0
        ? "Booking created, but no matching providers are available right now."
        : "";

    providers.forEach((provider) => {
      realtime?.to(`user:${provider._id}`).emit("job:new", {
        id: booking.id,
        serviceType: booking.serviceType,
        area: booking.area,
        scheduledAt: booking.scheduledAt
      });
    });
    realtime?.to("admins").emit("booking:created", publicBooking(booking));
    emitLiveDashboardStats(realtime).catch((error) => {
      console.error("Could not publish live admin booking counts:", error);
    });

    return res.status(201).json({
      booking: publicBooking(booking),
      ...(notificationWarning ? { notificationWarning } : {})
    });
  } catch (error) {
    console.error("Create booking error:", error);
    return res.status(500).json({ message: "Could not create booking" });
  }
}

async function listBookings(req, res) {
  try {
    let query = {};
    if (req.user.role === "customer") query = { customer: req.user.id };
    if (req.user.role === "provider") {
      const provider = await userModel.findById(req.user.id)
        .select("providerProfile.serviceType providerProfile.verificationStatus");
      if (provider?.providerProfile?.verificationStatus !== "verified") {
        return res.status(200).json({ bookings: [] });
      }
      const serviceType = provider.providerProfile?.serviceType || "";
      const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query = {
        $or: [
          { provider: req.user.id },
          ...(serviceType ? [{
            status: "Requested",
            provider: null,
            serviceType: { $regex: `^${escapeRegex(serviceType)}$`, $options: "i" },
            rejectionHistory: { $not: { $elemMatch: { provider: req.user.id } } }
          }] : [])
        ]
      };
    }

    const bookingDocuments = await bookingModel.find(query)
      .populate("customer", "username email")
      .populate("provider", "username email")
      .sort({ createdAt: -1 });
    const bookings = bookingDocuments.map(publicBooking);

    return res.status(200).json({ bookings });
  } catch (error) {
    console.error("List bookings error:", error);
    return res.status(500).json({ message: "Could not load bookings" });
  }
}

function bookingChatParticipant(booking, userId) {
  return String(booking.customer) === userId || String(booking.provider) === userId;
}

async function listBookingMessages(req, res) {
  try {
    const booking = await bookingModel.findById(req.params.id)
      .select("customer provider messages")
      .populate("messages.sender", "username avatarUrl");
    if (!booking) return res.status(404).json({ message: "Booking not found" });
    if (!bookingChatParticipant(booking, req.user.id)) {
      return res.status(403).json({ message: "Only this booking's customer and provider can view its chat" });
    }
    if (!booking.provider) {
      return res.status(409).json({ message: "Chat is available after a provider accepts the booking" });
    }
    return res.status(200).json({ messages: booking.messages });
  } catch (error) {
    console.error("List booking chat messages error:", error);
    return res.status(500).json({ message: "Could not load booking chat" });
  }
}

async function sendBookingMessage(req, res) {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text || text.length > 1000) {
    return res.status(400).json({ message: "Message must be between 1 and 1000 characters" });
  }

  try {
    const booking = await bookingModel.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: "Booking not found" });
    if (!bookingChatParticipant(booking, req.user.id)) {
      return res.status(403).json({ message: "Only this booking's customer and provider can send messages" });
    }
    if (!booking.provider) {
      return res.status(409).json({ message: "Chat is available after a provider accepts the booking" });
    }
    if (booking.messages.length >= 500) {
      return res.status(409).json({ message: "This booking's chat has reached its message limit" });
    }

    booking.messages.push({ sender: req.user.id, text });
    await booking.save();
    const savedMessage = booking.messages[booking.messages.length - 1];
    const sender = await userModel.findById(req.user.id).select("username avatarUrl");
    const message = {
      _id: savedMessage.id,
      sender: {
        _id: req.user.id,
        username: sender.username,
        avatarUrl: sender.avatarUrl || ""
      },
      text: savedMessage.text,
      sentAt: savedMessage.sentAt
    };
    const realtime = req.app.get("realtime");
    realtime?.to(`user:${booking.customer}`).emit("chat:message", { bookingId: booking.id, message });
    realtime?.to(`user:${booking.provider}`).emit("chat:message", { bookingId: booking.id, message });
    return res.status(201).json({ message });
  } catch (error) {
    console.error("Send booking chat message error:", error);
    return res.status(500).json({ message: "Could not send booking message" });
  }
}

async function updateBookingStatus(req, res) {
  try {
    const { status } = req.body;
    const allowed = ["On the way", "In Progress", "Completed", "Cancelled"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: "Invalid booking status" });
    }

    const booking = await bookingModel.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: "Booking not found" });

    const isOwner = String(booking.customer) === req.user.id;
    const isProvider = String(booking.provider) === req.user.id;
    if (
      (req.user.role === "customer" && !isOwner) ||
      (req.user.role === "provider" && !isProvider)
    ) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const transitionAllowed =
      (req.user.role === "customer" && ["Requested", "Accepted"].includes(booking.status) && status === "Cancelled") ||
      (req.user.role === "provider" && (
        (booking.status === "Accepted" && status === "On the way") ||
        (booking.status === "On the way" && status === "In Progress") ||
        (booking.status === "In Progress" && status === "Completed")
      )) ||
      (req.user.role === "admin" && status === "Cancelled" && !["Completed", "Cancelled"].includes(booking.status));

    if (!transitionAllowed) {
      return res.status(409).json({ message: "This status change is not allowed for your role or the current booking state" });
    }

    const updatedBooking = await bookingModel.findOneAndUpdate(
      { _id: booking._id, status: booking.status },
      {
        $set: { status },
        $push: { statusHistory: { status, changedAt: new Date() } }
      },
      { new: true }
    );
    if (!updatedBooking) {
      return res.status(409).json({ message: "Booking changed while you were updating it. Refresh and try again." });
    }
    if (req.user.role === "admin") {
      await recordAuditLog({
        actor: req.user.id,
        action: "booking.status_updated",
        targetType: "booking",
        targetId: updatedBooking._id,
        details: { trackingNumber: updatedBooking.trackingNumber, from: booking.status, to: status }
      });
    }

    const realtime = req.app.get("realtime");
    let availabilityWarning = "";
    if (status === "Cancelled" && updatedBooking.availabilitySlot) {
      try {
        const release = await availabilitySlotModel.updateOne(
          {
            _id: updatedBooking.availabilitySlot,
            booking: updatedBooking._id,
            status: "booked"
          },
          { $set: { status: "available", booking: null } }
        );
        if (!release.modifiedCount) {
          availabilityWarning = "Booking was cancelled, but its provider slot could not be released.";
          console.error(availabilityWarning, updatedBooking.id);
        }
      } catch (error) {
        availabilityWarning = "Booking was cancelled, but its provider slot could not be released.";
        console.error(availabilityWarning, error);
      }
    }

    const notifications = [];
    if (String(updatedBooking.customer) !== req.user.id) {
      notifications.push(createNotification({
        realtime,
        recipient: updatedBooking.customer,
        booking: updatedBooking._id,
        type: "booking_updated",
        message: `${updatedBooking.trackingNumber} is now ${updatedBooking.status}.`
      }));
    }
    if (updatedBooking.provider && String(updatedBooking.provider) !== req.user.id) {
      notifications.push(createNotification({
        realtime,
        recipient: updatedBooking.provider,
        booking: updatedBooking._id,
        type: "booking_updated",
        message: `${updatedBooking.trackingNumber} is now ${updatedBooking.status}.`
      }));
    }
    await Promise.all(notifications);
    realtime?.to(`user:${updatedBooking.customer}`).emit("booking:updated", publicBooking(updatedBooking));
    if (updatedBooking.provider) {
      realtime?.to(`user:${updatedBooking.provider}`).emit("booking:updated", publicBooking(updatedBooking));
    }
    realtime?.to("admins").emit("booking:updated", publicBooking(updatedBooking));
    emitLiveDashboardStats(realtime).catch((error) => {
      console.error("Could not publish live admin booking counts:", error);
    });
    return res.status(200).json({
      booking: publicBooking(updatedBooking),
      ...(availabilityWarning ? { availabilityWarning } : {})
    });
  } catch (error) {
    console.error("Update booking error:", error);
    return res.status(500).json({ message: "Could not update booking" });
  }
}

async function acceptBooking(req, res) {
  try {
    const provider = await userModel.findById(req.user.id)
      .select("providerProfile.verificationStatus username");
    if (provider?.providerProfile?.verificationStatus !== "verified") {
      return res.status(403).json({ message: "Provider verification is required before accepting jobs" });
    }
    const booking = await bookingModel.findOneAndUpdate(
      {
        _id: req.params.id,
        status: "Requested",
        $or: [{ provider: null }, { provider: req.user.id }]
      },
      {
        $set: {
          provider: req.user.id,
          status: "Accepted"
        },
        $push: {
          statusHistory: {
            status: "Accepted",
            changedAt: new Date()
          }
        }
      },
      { new: true }
    );

    if (!booking) {
      const currentBooking = await bookingModel.findById(req.params.id);
      if (!currentBooking) {
        return res.status(404).json({ message: "Booking not found" });
      }

      if (
        currentBooking.status === "Accepted" &&
        String(currentBooking.provider) === req.user.id
      ) {
        return res.status(200).json({ booking: publicBooking(currentBooking) });
      }

      return res.status(409).json({ message: "Booking is no longer available" });
    }

    const realtime = req.app.get("realtime");
    await createNotification({
      realtime,
      recipient: booking.customer,
      booking: booking._id,
      type: "booking_updated",
      message: `A provider accepted ${booking.trackingNumber}.`
    });
    realtime?.to(`user:${booking.customer}`).emit("booking:updated", publicBooking(booking));
    realtime?.to(`user:${req.user.id}`).emit("booking:updated", publicBooking(booking));
    realtime?.to("admins").emit("booking:updated", publicBooking(booking));
    emitLiveDashboardStats(realtime).catch((error) => {
      console.error("Could not publish live admin booking counts:", error);
    });
    return res.status(200).json({ booking: publicBooking(booking) });
  } catch (error) {
    console.error("Accept booking error:", error);
    return res.status(500).json({ message: "Could not accept booking" });
  }
}

async function rejectBooking(req, res) {
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (reason.length < 5 || reason.length > 500) {
    return res.status(400).json({ message: "Give a rejection reason between 5 and 500 characters" });
  }

  try {
    const provider = await userModel.findById(req.user.id)
      .select("username providerProfile.serviceType providerProfile.verificationStatus");
    if (provider?.providerProfile?.verificationStatus !== "verified") {
      return res.status(403).json({ message: "Provider verification is required before rejecting jobs" });
    }
    const request = await bookingModel.findOne({
      _id: req.params.id,
      status: "Requested",
      $or: [{ provider: null }, { provider: req.user.id }]
    }).select("availabilitySlot");
    if (!request) {
      return res.status(409).json({ message: "This job is no longer available to reject" });
    }
    const slotToRelease = request.availabilitySlot;

    const booking = await bookingModel.findOneAndUpdate(
      {
        _id: req.params.id,
        status: "Requested",
        $or: [{ provider: null }, { provider: req.user.id }],
        "rejectionHistory.provider": { $ne: req.user.id }
      },
      {
        $set: { provider: null, availabilitySlot: null },
        $push: { rejectionHistory: { provider: req.user.id, reason, rejectedAt: new Date() } }
      },
      { new: true }
    );
    if (!booking) {
      const currentBooking = await bookingModel.findById(req.params.id).select("status provider");
      if (!currentBooking) return res.status(404).json({ message: "Booking not found" });
      return res.status(409).json({ message: "This job is no longer available to reject" });
    }

    if (slotToRelease) {
      const release = await availabilitySlotModel.updateOne(
        { _id: slotToRelease, booking: booking._id, status: "booked" },
        { $set: { status: "available", booking: null } }
      );
      if (!release.modifiedCount) {
        console.error("Rejected booking but could not release its provider slot:", booking.id);
      }
    }

    const realtime = req.app.get("realtime");
    const customerNotification = createNotification({
      realtime,
      recipient: booking.customer,
      booking: booking._id,
      type: "booking_rejected",
      message: `A provider declined ${booking.trackingNumber}: ${reason}`
    });
    const serviceRegex = new RegExp(
      `^${booking.serviceType.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
      "i"
    );
    const otherProviders = await userModel.find({
      _id: { $ne: req.user.id },
      role: "provider",
      isBlocked: { $ne: true },
      "providerProfile.verificationStatus": "verified",
      "providerProfile.serviceType": serviceRegex
    }).select("_id");
    const notificationResults = await Promise.allSettled([
      customerNotification,
      ...otherProviders.map((otherProvider) => createNotification({
        realtime,
        recipient: otherProvider._id,
        booking: booking._id,
        type: "booking_created",
        message: `New ${booking.serviceType} request available after a provider declined it.`
      }))
    ]);
    if (notificationResults.some((result) => result.status === "rejected")) {
      console.error("Some users could not be notified after a booking rejection:", booking.id);
    }

    for (const otherProvider of otherProviders) {
      realtime?.to(`user:${otherProvider._id}`).emit("job:new", {
        id: booking.id,
        serviceType: booking.serviceType,
        area: booking.area,
        scheduledAt: booking.scheduledAt
      });
    }
    realtime?.to(`user:${booking.customer}`).emit("booking:updated", publicBooking(booking));
    realtime?.to("admins").emit("booking:updated", publicBooking(booking));
    emitLiveDashboardStats(realtime).catch((error) => {
      console.error("Could not publish live admin booking counts:", error);
    });
    return res.status(200).json({ booking: publicBooking(booking) });
  } catch (error) {
    console.error("Reject booking error:", error);
    return res.status(500).json({ message: "Could not reject booking" });
  }
}

async function requestBookingReschedule(req, res) {
  const scheduledAt = new Date(req.body?.scheduledAt);
  const availabilitySlotId = typeof req.body?.availabilitySlotId === "string"
    ? req.body.availabilitySlotId.trim()
    : "";
  if (!req.body?.scheduledAt || Number.isNaN(scheduledAt.getTime()) || scheduledAt <= new Date()) {
    return res.status(400).json({ message: "Choose a future date and time" });
  }
  if (availabilitySlotId && !mongoose.isValidObjectId(availabilitySlotId)) {
    return res.status(400).json({ message: "Invalid availability slot" });
  }

  let reservedSlotId = null;
  try {
    const current = await bookingModel.findById(req.params.id);
    if (!current) return res.status(404).json({ message: "Booking not found" });
    if (String(current.customer) !== req.user.id) {
      return res.status(403).json({ message: "Only the booking customer can reschedule it" });
    }
    if (!["Requested", "Accepted"].includes(current.status)) {
      return res.status(409).json({ message: "Only requested or accepted bookings can be rescheduled" });
    }
    if (current.rescheduleRequest?.status === "pending") {
      return res.status(409).json({ message: "A reschedule request is already waiting for provider approval" });
    }
    if (current.scheduledAt.getTime() === scheduledAt.getTime()) {
      return res.status(400).json({ message: "Choose a different date and time" });
    }
    if (availabilitySlotId && !current.provider) {
      return res.status(400).json({ message: "This booking does not have a provider to select a slot from" });
    }

    if (availabilitySlotId) {
      const slot = await availabilitySlotModel.findOneAndUpdate(
        {
          _id: availabilitySlotId,
          provider: current.provider,
          status: "available",
          startsAt: { $eq: scheduledAt, $gt: new Date() }
        },
        { $set: { status: "booked", booking: current._id } },
        { new: true }
      );
      if (!slot) {
        return res.status(409).json({ message: "That provider slot is no longer available" });
      }
      reservedSlotId = slot._id;
    }

    if (!current.provider) {
      const updated = await bookingModel.findOneAndUpdate(
        {
          _id: current._id,
          customer: req.user.id,
          status: { $in: ["Requested", "Accepted"] },
          "rescheduleRequest.status": { $ne: "pending" }
        },
        {
          $set: { scheduledAt },
          $push: { statusHistory: { status: "Rescheduled", changedAt: new Date() } }
        },
        { new: true }
      );
      if (!updated) return res.status(409).json({ message: "Booking changed while rescheduling. Refresh and retry." });
      const realtime = req.app.get("realtime");
      realtime?.to(`user:${updated.customer}`).emit("booking:updated", publicBooking(updated));
      realtime?.to("admins").emit("booking:updated", publicBooking(updated));
      return res.status(200).json({ booking: publicBooking(updated), reschedulePending: false });
    }

    const updated = await bookingModel.findOneAndUpdate(
      {
        _id: current._id,
        customer: req.user.id,
        status: { $in: ["Requested", "Accepted"] },
        "rescheduleRequest.status": { $ne: "pending" }
      },
      {
        $set: {
          rescheduleRequest: {
            scheduledAt,
            availabilitySlot: reservedSlotId,
            status: "pending",
            requestedAt: new Date(),
            respondedAt: null,
            providerMessage: ""
          }
        }
      },
      { new: true }
    );
    if (!updated) {
      if (reservedSlotId) await availabilitySlotModel.updateOne(
        { _id: reservedSlotId, booking: current._id },
        { $set: { status: "available", booking: null } }
      );
      return res.status(409).json({ message: "Booking changed while rescheduling. Refresh and retry." });
    }

    const realtime = req.app.get("realtime");
    const notificationResult = await Promise.allSettled([
      createNotification({
        realtime,
        recipient: updated.provider,
        booking: updated._id,
        type: "reschedule_requested",
        message: `The customer requested a new time for ${updated.trackingNumber}.`
      })
    ]);
    if (notificationResult[0].status === "rejected") {
      console.error("Reschedule request saved, but provider notification failed:", notificationResult[0].reason);
    }
    realtime?.to(`user:${updated.provider}`).emit("reschedule:requested", publicBooking(updated));
    realtime?.to(`user:${updated.customer}`).emit("booking:updated", publicBooking(updated));
    realtime?.to("admins").emit("booking:updated", publicBooking(updated));
    return res.status(200).json({ booking: publicBooking(updated), reschedulePending: true });
  } catch (error) {
    if (reservedSlotId) {
      try {
        await availabilitySlotModel.updateOne(
          { _id: reservedSlotId },
          { $set: { status: "available", booking: null } }
        );
      } catch (rollbackError) {
        console.error("Could not release a slot after rescheduling failed:", rollbackError);
      }
    }
    console.error("Request booking reschedule error:", error);
    return res.status(500).json({ message: "Could not reschedule booking" });
  }
}

async function respondToRescheduleRequest(req, res) {
  const decision = req.body?.decision;
  const providerMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!["approve", "reject"].includes(decision) || providerMessage.length > 500) {
    return res.status(400).json({ message: "Choose approve or reject and keep the message under 500 characters" });
  }

  try {
    const current = await bookingModel.findOne({
      _id: req.params.id,
      provider: req.user.id,
      status: { $in: ["Requested", "Accepted"] },
      "rescheduleRequest.status": "pending"
    }).select("customer availabilitySlot rescheduleRequest");
    if (!current) {
      return res.status(409).json({ message: "No pending reschedule request is available" });
    }

    const oldSlot = current.availabilitySlot;
    const requestedSlot = current.rescheduleRequest.availabilitySlot;
    const update = decision === "approve"
      ? {
        $set: {
          scheduledAt: current.rescheduleRequest.scheduledAt,
          availabilitySlot: requestedSlot || null,
          "rescheduleRequest.status": "approved",
          "rescheduleRequest.respondedAt": new Date(),
          "rescheduleRequest.providerMessage": providerMessage
        },
        $push: { statusHistory: { status: "Rescheduled", changedAt: new Date() } }
      }
      : {
        $set: {
          "rescheduleRequest.status": "rejected",
          "rescheduleRequest.respondedAt": new Date(),
          "rescheduleRequest.providerMessage": providerMessage
        }
      };
    const updated = await bookingModel.findOneAndUpdate(
      {
        _id: current._id,
        provider: req.user.id,
        "rescheduleRequest.status": "pending"
      },
      update,
      { new: true }
    );
    if (!updated) {
      return res.status(409).json({ message: "The reschedule request was already handled" });
    }

    const slotToRelease = decision === "approve" ? oldSlot : requestedSlot;
    let warning = "";
    if (slotToRelease && String(slotToRelease) !== String(decision === "approve" ? requestedSlot : oldSlot)) {
      try {
        const release = await availabilitySlotModel.updateOne(
          { _id: slotToRelease, booking: current._id, status: "booked" },
          { $set: { status: "available", booking: null } }
        );
        if (!release.modifiedCount) {
          warning = "Reschedule response saved, but the old slot could not be released.";
          console.error(warning, current.id);
        }
      } catch (error) {
        warning = "Reschedule response saved, but the old slot could not be released.";
        console.error(warning, error);
      }
    }

    const realtime = req.app.get("realtime");
    const outcome = decision === "approve" ? "approved" : "declined";
    const notificationResult = await Promise.allSettled([
      createNotification({
        realtime,
        recipient: updated.customer,
        booking: updated._id,
        type: `reschedule_${outcome}`,
        message: `Your new time for ${updated.trackingNumber} was ${outcome}.${providerMessage ? ` ${providerMessage}` : ""}`
      })
    ]);
    if (notificationResult[0].status === "rejected") {
      console.error("Reschedule response saved, but customer notification failed:", notificationResult[0].reason);
    }
    realtime?.to(`user:${updated.customer}`).emit("booking:updated", publicBooking(updated));
    realtime?.to(`user:${updated.provider}`).emit("booking:updated", publicBooking(updated));
    realtime?.to("admins").emit("booking:updated", publicBooking(updated));
    return res.status(200).json({
      booking: publicBooking(updated),
      ...(warning ? { warning } : {})
    });
  } catch (error) {
    console.error("Respond to booking reschedule error:", error);
    return res.status(500).json({ message: "Could not respond to reschedule request" });
  }
}

async function payForBooking(req, res) {
  try {
    const idempotencyKey = req.get("Idempotency-Key");
    if (!idempotencyKey || idempotencyKey.length > 120) {
      return res.status(400).json({ message: "A valid Idempotency-Key header is required" });
    }

    const booking = await bookingModel.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: "Booking not found" });
    if (String(booking.customer) !== req.user.id) {
      return res.status(403).json({ message: "Only the booking customer can pay" });
    }
    if (booking.status !== "Completed") {
      return res.status(409).json({ message: "Payment is available after the booking is completed" });
    }

    const amount = booking.paymentAmount || servicePrices[booking.serviceType] || 2500;
    let customer = await userModel.findById(req.user.id);
    if (!customer) return res.status(404).json({ message: "Customer account not found" });

    const keyMatch = customer.walletTransactions.find(
      (transaction) => transaction.idempotencyKey === idempotencyKey
    );
    if (keyMatch && String(keyMatch.booking) !== String(booking._id)) {
      return res.status(409).json({ message: "Idempotency key was already used for another booking" });
    }

    let transaction = customer.walletTransactions.find(
      (item) => String(item.booking) === String(booking._id)
    );
    let chargedThisRequest = false;
    if (!transaction) {
      const receiptNumber = `SHR-${new Date().getFullYear()}-${new mongoose.Types.ObjectId().toString().slice(-8).toUpperCase()}`;
      customer = await userModel.findOneAndUpdate(
        {
          _id: req.user.id,
          walletBalance: { $gte: amount },
          "walletTransactions.booking": { $ne: booking._id },
          "walletTransactions.idempotencyKey": { $ne: idempotencyKey }
        },
        {
          $inc: { walletBalance: -amount },
          $push: {
            walletTransactions: {
              booking: booking._id,
              idempotencyKey,
              receiptNumber,
              amount,
              paidAt: new Date()
            }
          }
        },
        { new: true }
      );

      if (!customer) {
        const latestCustomer = await userModel.findById(req.user.id);
        transaction = latestCustomer?.walletTransactions.find(
          (item) => String(item.booking) === String(booking._id)
        );
        if (!transaction) {
          if ((latestCustomer?.walletBalance || 0) < amount) {
            return res.status(402).json({ message: "Insufficient Sahulat Wallet balance" });
          }
          return res.status(409).json({ message: "Payment is already being processed or the idempotency key was reused" });
        }
        customer = latestCustomer;
      } else {
        chargedThisRequest = true;
        transaction = customer.walletTransactions.find(
          (item) => String(item.booking) === String(booking._id)
        );
      }
    }

    const paidBooking = await bookingModel.findOneAndUpdate(
      { _id: booking._id, status: "Completed", paymentStatus: "Unpaid" },
      {
        $set: {
          paymentStatus: "Paid",
          paymentAmount: transaction.amount,
          paidAt: transaction.paidAt,
          receiptNumber: transaction.receiptNumber
        }
      },
      { new: true }
    );
    if (paidBooking) {
      const realtime = req.app.get("realtime");
      realtime?.to(`user:${paidBooking.customer}`).emit("booking:updated", publicBooking(paidBooking));
      if (paidBooking.provider) {
        realtime?.to(`user:${paidBooking.provider}`).emit("booking:updated", publicBooking(paidBooking));
        const notificationResults = await Promise.allSettled([
          createNotification({
            realtime,
            recipient: paidBooking.provider,
            booking: paidBooking._id,
            type: "payment_received",
            message: `${paidBooking.trackingNumber} has been paid from the customer wallet.`
          })
        ]);
        if (notificationResults.some((result) => result.status === "rejected")) {
          console.error("Wallet payment completed, but provider payment notification failed.");
        }
      }
      realtime?.to("admins").emit("booking:updated", publicBooking(paidBooking));
      realtime?.to("admins").emit("payment:updated", {
        bookingId: paidBooking.id,
        amount: transaction.amount
      });
      emitLiveDashboardStats(realtime).catch((error) => {
        console.error("Could not publish live admin payment stats:", error);
      });
    } else {
      const latestBooking = await bookingModel.findById(booking._id).select("paymentStatus");
      if (latestBooking?.paymentStatus !== "Paid") {
        return res.status(409).json({
          message: "Wallet charge is recorded, but the booking payment status could not be updated. Retry to reconcile."
        });
      }
    }

    return res.status(200).json({
      message: "Wallet payment complete",
      walletBalance: customer.walletBalance,
      payment: transaction,
      idempotent: !chargedThisRequest
    });
  } catch (error) {
    console.error("Wallet payment error:", error);
    return res.status(500).json({ message: "Could not complete wallet payment" });
  }
}

async function getBookingReceipt(req, res) {
  try {
    const booking = await bookingModel.findById(req.params.id)
      .populate("customer", "username email")
      .populate("provider", "username email");
    if (!booking) return res.status(404).json({ message: "Booking not found" });
    if (String(booking.customer._id) !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({ message: "Forbidden" });
    }
    if (booking.paymentStatus !== "Paid") {
      return res.status(404).json({ message: "Receipt is not available until payment is complete" });
    }

    const publicTrackingToken = await ensurePublicTrackingToken(booking._id);

    const customer = await userModel.findById(booking.customer._id).select("walletTransactions");
    const payment = customer.walletTransactions.find(
      (item) => String(item.booking) === String(booking._id)
    );
    if (!payment) {
      return res.status(404).json({ message: "Payment receipt could not be found" });
    }

    return res.status(200).json({
      receipt: {
        receiptNumber: payment.receiptNumber,
        trackingNumber: booking.trackingNumber,
        serviceType: booking.serviceType,
        amount: payment.amount,
        currency: "PKR",
        paidAt: payment.paidAt,
        customer: booking.customer,
        provider: booking.provider,
        paymentMethod: "Sahulat Wallet (simulated)",
        publicTrackingToken
      }
    });
  } catch (error) {
    console.error("Get booking receipt error:", error);
    return res.status(500).json({ message: "Could not load receipt" });
  }
}

async function createBookingReview(req, res) {
  const rating = Number(req.body.rating);
  const comment = typeof req.body.comment === "string" ? req.body.comment.trim() : "";
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid booking id" });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length > 1000) {
    return res.status(400).json({ message: "Provide a rating from 1 to 5 and a comment under 1000 characters" });
  }

  try {
    const booking = await bookingModel.findOneAndUpdate(
      {
        _id: req.params.id,
        customer: req.user.id,
        status: "Completed",
        "review.rating": { $exists: false }
      },
      {
        $set: { review: { rating, comment, createdAt: new Date() } }
      },
      { new: true, runValidators: true }
    );
    if (booking) {
      req.app.get("realtime")?.to("admins").emit("review:created", {
        bookingId: booking.id,
        providerId: booking.provider,
        rating
      });
      return res.status(201).json({ review: booking.review });
    }

    const existing = await bookingModel.findById(req.params.id).select("customer status review");
    if (!existing) return res.status(404).json({ message: "Booking not found" });
    if (String(existing.customer) !== req.user.id) {
      return res.status(403).json({ message: "Only the booking customer can leave a review" });
    }
    if (existing.status !== "Completed") {
      return res.status(409).json({ message: "Reviews are available after a booking is completed" });
    }
    if (existing.review?.rating) {
      return res.status(409).json({ message: "This booking already has a review" });
    }
    return res.status(409).json({ message: "Booking changed while the review was being submitted. Try again." });
  } catch (error) {
    console.error("Create booking review error:", error);
    return res.status(500).json({ message: "Could not save your review" });
  }
}

function buildAdminBookingFilter(query) {
  const allowedStatuses = ["Requested", "Accepted", "On the way", "In Progress", "Completed", "Cancelled"];
  const filter = {};
  if (allowedStatuses.includes(query.status)) filter.status = query.status;
  if (typeof query.category === "string" && query.category.trim()) {
    filter.serviceType = query.category.trim();
  }

  const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (typeof query.area === "string" && query.area.trim()) {
    filter.$or = [
      { area: { $regex: escapeRegex(query.area.trim()), $options: "i" } },
      { address: { $regex: escapeRegex(query.area.trim()), $options: "i" } }
    ];
  }
  if (typeof query.search === "string" && query.search.trim()) {
    const search = escapeRegex(query.search.trim());
    const searchFilter = {
      $or: [
        { trackingNumber: { $regex: search, $options: "i" } },
        { serviceType: { $regex: search, $options: "i" } },
        { address: { $regex: search, $options: "i" } }
      ]
    };
    if (filter.$or) filter.$and = [{ $or: filter.$or }, searchFilter];
    else Object.assign(filter, searchFilter);
    delete filter.$or;
  }
  return filter;
}

async function getAdminDashboard(req, res) {
  try {
    const filter = buildAdminBookingFilter(req.query);

    const [bookingDocuments, grouped] = await Promise.all([
      bookingModel.find(filter)
        .populate("customer", "username email")
        .populate("provider", "username email")
        .sort({ createdAt: -1 })
        .limit(100),
      bookingModel.aggregate([
        { $match: filter },
        {
          $facet: {
            byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
            byCategory: [{ $group: { _id: "$serviceType", count: { $sum: 1 } } }],
            byArea: [{ $group: { _id: "$area", count: { $sum: 1 } } }],
            revenue: [
              { $match: { paymentStatus: "Paid" } },
              { $group: { _id: null, total: { $sum: "$paymentAmount" } } }
            ]
          }
        }
      ])
    ]);
    const bookings = bookingDocuments.map(publicBooking);

    return res.status(200).json({
      bookings,
      summary: {
        byStatus: grouped[0]?.byStatus || [],
        byCategory: grouped[0]?.byCategory || [],
        byArea: (grouped[0]?.byArea || []).filter((item) => item._id),
        revenue: grouped[0]?.revenue[0]?.total || 0,
        currency: "PKR",
        revenueIsSimulated: true
      }
    });
  } catch (error) {
    console.error("Admin booking dashboard error:", error);
    return res.status(500).json({ message: "Could not load admin dashboard" });
  }
}

function csvCell(value) {
  let text = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function reportDate(value) {
  return value ? new Date(value).toISOString() : "";
}

async function exportAdminBookings(req, res) {
  const format = typeof req.query.format === "string" ? req.query.format.toLowerCase() : "";
  if (!["csv", "pdf"].includes(format)) {
    return res.status(400).json({ message: "Choose CSV or PDF report format" });
  }

  const filter = buildAdminBookingFilter(req.query);
  const cursor = bookingModel.find(filter)
    .populate("customer", "username email")
    .populate("provider", "username email")
    .sort({ createdAt: -1 })
    .lean()
    .cursor();

  try {
    const filename = `sahulat-bookings-${new Date().toISOString().slice(0, 10)}.${format}`;
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      const headers = [
        "Tracking number", "Service", "Status", "Scheduled at", "Created at",
        "Area", "Address", "Customer", "Customer email", "Provider",
        "Provider email", "Payment status", "Amount PKR", "Receipt number"
      ];
      res.write(`${headers.map(csvCell).join(",")}\r\n`);
      for await (const booking of cursor) {
        const values = [
          booking.trackingNumber,
          booking.serviceType,
          booking.status,
          reportDate(booking.scheduledAt),
          reportDate(booking.createdAt),
          booking.area,
          booking.address,
          booking.customer?.username,
          booking.customer?.email,
          booking.provider?.username,
          booking.provider?.email,
          booking.paymentStatus,
          booking.paymentAmount,
          booking.receiptNumber
        ];
        if (!res.write(`${values.map(csvCell).join(",")}\r\n`)) {
          await new Promise((resolve) => res.once("drain", resolve));
        }
      }
      return res.end();
    }

    res.setHeader("Content-Type", "application/pdf");
    const document = new PDFDocument({ size: "A4", margin: 40 });
    document.pipe(res);
    document.fontSize(18).text("Sahulat bookings report");
    document.moveDown(0.5).fontSize(9).fillColor("#555555")
      .text(`Generated ${new Date().toLocaleString()} · Filters applied`);
    document.moveDown().fillColor("#111111");

    for await (const booking of cursor) {
      if (document.y > document.page.height - document.page.margins.bottom - 75) {
        document.addPage();
      }
      const lines = [
        `${booking.trackingNumber} · ${booking.status}`,
        `${booking.serviceType} · ${reportDate(booking.scheduledAt)}`,
        `Customer: ${booking.customer?.username || "—"} (${booking.customer?.email || "—"})`,
        `Provider: ${booking.provider?.username || "Unassigned"}${booking.provider?.email ? ` (${booking.provider.email})` : ""}`,
        `Location: ${booking.area || ""}${booking.address ? ` · ${booking.address}` : ""}`,
        `Payment: ${booking.paymentStatus || "Unpaid"} · PKR ${Number(booking.paymentAmount || 0).toLocaleString()}`
      ];
      document.fontSize(9).text(lines.join("\n"), { width: 510 });
      document.moveDown(0.7);
    }

    document.end();
  } catch (error) {
    console.error("Admin booking report export error:", error);
    if (res.headersSent) {
      res.destroy(error);
    } else {
      return res.status(500).json({ message: "Could not export booking report" });
    }
  }
}

async function listPendingProviders(req, res) {
  try {
    const providers = await userModel.find({
      role: "provider",
      "providerProfile.verificationStatus": "pending"
    }).select("username email providerProfile");
    return res.status(200).json({ providers });
  } catch (error) {
    console.error("List pending providers error:", error);
    return res.status(500).json({ message: "Could not load provider applications" });
  }
}

async function verifyProvider(req, res) {
  const { status } = req.body;
  if (!["verified", "rejected"].includes(status)) {
    return res.status(400).json({ message: "Status must be verified or rejected" });
  }

  const provider = await userModel.findById(req.params.id);
  if (!provider || provider.role !== "provider") {
    return res.status(404).json({ message: "Provider not found" });
  }
  if (status === "verified" && provider.providerProfile.documents.length === 0) {
    return res.status(409).json({ message: "A verification document is required before approving this provider" });
  }
  provider.providerProfile.verificationStatus = status;
  await provider.save();
  await recordAuditLog({
    actor: req.user.id,
    action: `provider.${status}`,
    targetType: "user",
    targetId: provider._id,
    details: { username: provider.username }
  });

  const realtime = req.app.get("realtime");
  await createNotification({
    realtime,
    recipient: provider._id,
    type: "provider_verified",
    message: status === "verified"
      ? "Your provider profile has been verified."
      : "Your provider application was not approved. Update your documents and reapply."
  });
  realtime?.to(`user:${provider._id}`).emit("provider:verified", {
    id: provider._id,
    status
  });
  realtime?.to("admins").emit("provider:application", { id: provider.id, status });
  return res.status(200).json({ provider });
}

export {
  createBooking,
  listBookings,
  updateBookingStatus,
  acceptBooking,
  rejectBooking,
  requestBookingReschedule,
  respondToRescheduleRequest,
  payForBooking,
  getBookingReceipt,
  getPublicBookingTracking,
  listBookingMessages,
  sendBookingMessage,
  createBookingReview,
  exportAdminBookings,
  getAdminDashboard,
  listPendingProviders,
  verifyProvider
};
