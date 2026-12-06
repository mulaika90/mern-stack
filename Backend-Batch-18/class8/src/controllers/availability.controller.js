import mongoose from "mongoose";
import availabilitySlotModel from "../models/availability-slot.model.js";
import userModel from "../models/users.model.js";

const slotDurationMs = 60 * 60 * 1000;
const availabilityWindowMs = 90 * 24 * slotDurationMs;

async function createAvailabilitySlot(req, res) {
  try {
    const provider = await userModel.findById(req.user.id)
      .select("role providerProfile.verificationStatus");
    if (provider?.role !== "provider") {
      return res.status(403).json({ message: "Only providers can publish availability" });
    }
    if (provider.providerProfile?.verificationStatus !== "verified") {
      return res.status(403).json({ message: "Provider verification is required to publish availability" });
    }

    const startsAt = new Date(req.body.startsAt);
    const startsAtMs = startsAt.getTime();
    const now = Date.now();
    if (
      !req.body.startsAt ||
      Number.isNaN(startsAtMs) ||
      startsAt.getUTCMinutes() !== 0 ||
      startsAt.getUTCSeconds() !== 0 ||
      startsAt.getUTCMilliseconds() !== 0 ||
      startsAtMs < now + 60 * 60 * 1000 ||
      startsAtMs > now + availabilityWindowMs
    ) {
      return res.status(400).json({ message: "Choose an available whole-hour slot from one hour to 90 days ahead" });
    }

    const slot = await availabilitySlotModel.create({
      provider: req.user.id,
      startsAt,
      endsAt: new Date(startsAtMs + slotDurationMs)
    });
    return res.status(201).json({ slot });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: "You already have an availability slot at this time" });
    }
    console.error("Create provider availability error:", error);
    return res.status(500).json({ message: "Could not publish availability" });
  }
}

async function listMyAvailability(req, res) {
  try {
    const slots = await availabilitySlotModel.find({
      provider: req.user.id,
      startsAt: { $gte: new Date() }
    }).sort({ startsAt: 1 }).limit(100);
    return res.status(200).json({ slots });
  } catch (error) {
    console.error("List provider availability error:", error);
    return res.status(500).json({ message: "Could not load availability" });
  }
}

async function listProviderAvailability(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid provider id" });
  }
  try {
    const provider = await userModel.findOne({
      _id: req.params.id,
      role: "provider",
      isBlocked: { $ne: true },
      "providerProfile.verificationStatus": "verified"
    }).select("_id");
    if (!provider) {
      return res.status(404).json({ message: "Verified provider not found" });
    }

    const slots = await availabilitySlotModel.find({
      provider: provider._id,
      status: "available",
      startsAt: { $gte: new Date(), $lte: new Date(Date.now() + availabilityWindowMs) }
    }).select("_id startsAt endsAt").sort({ startsAt: 1 });
    return res.status(200).json({ slots });
  } catch (error) {
    console.error("List available provider slots error:", error);
    return res.status(500).json({ message: "Could not load provider availability" });
  }
}

async function deleteAvailabilitySlot(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid availability slot id" });
  }
  try {
    const result = await availabilitySlotModel.deleteOne({
      _id: req.params.id,
      provider: req.user.id,
      status: "available",
      startsAt: { $gt: new Date() }
    });
    if (!result.deletedCount) {
      return res.status(409).json({ message: "This slot is booked, expired, or no longer available" });
    }
    return res.status(200).json({ message: "Availability slot removed" });
  } catch (error) {
    console.error("Delete provider availability error:", error);
    return res.status(500).json({ message: "Could not remove availability" });
  }
}

export {
  createAvailabilitySlot,
  deleteAvailabilitySlot,
  listMyAvailability,
  listProviderAvailability
};
