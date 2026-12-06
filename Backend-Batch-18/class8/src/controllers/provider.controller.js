import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import userModel from "../models/users.model.js";
import bookingModel from "../models/booking.model.js";
import uploadFile from "../../services/storage.service.js";
import { recordAuditLog } from "../services/audit-log.service.js";

const allowedDocumentTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png"
]);

async function createProviderByAdmin(req, res) {
  try {
    const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const serviceType = typeof req.body.serviceType === "string" ? req.body.serviceType.trim() : "";
    const city = typeof req.body.city === "string" ? req.body.city.trim() : "";
    const password = req.body.password;

    if (!username || username.length < 2 || !email || !serviceType || !city) {
      return res.status(400).json({ message: "Name, email, service, and city are required" });
    }
    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({ message: "Initial password must be at least 8 characters" });
    }
    if (!req.file || !allowedDocumentTypes.has(req.file.mimetype)) {
      return res.status(400).json({ message: "Upload a PDF, JPG or PNG verification document" });
    }

    const existingUser = await userModel.findOne({
      $or: [{ username }, { email }]
    }).select("_id");
    if (existingUser) {
      return res.status(409).json({ message: "Username or email is already in use" });
    }

    const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uploaded = await uploadFile(
      req.file.buffer,
      `provider-${Date.now()}-${safeName}`,
      "provider-documents"
    );
    const provider = await userModel.create({
      username,
      email,
      password: await bcrypt.hash(password, 10),
      role: "provider",
      walletBalance: 0,
      providerProfile: {
        serviceType,
        city,
        documents: [{
          name: req.file.originalname,
          url: uploaded.url,
          mimeType: req.file.mimetype
        }],
        verificationStatus: "pending"
      }
    });
    await recordAuditLog({
      actor: req.user.id,
      action: "provider.created",
      targetType: "user",
      targetId: provider._id,
      details: { username: provider.username, email: provider.email }
    });

    req.app.get("realtime")?.to("admins").emit("provider:application", {
      id: provider.id,
      username: provider.username
    });

    return res.status(201).json({
      message: "Provider account created and submitted for verification",
      provider: {
        id: provider.id,
        username: provider.username,
        email: provider.email,
        providerProfile: provider.providerProfile
      }
    });
  } catch (error) {
    console.error("Admin provider creation error:", error);
    if (error?.code === 11000) {
      return res.status(409).json({ message: "Username or email is already in use" });
    }
    return res.status(500).json({ message: "Could not create provider account" });
  }
}

async function uploadProviderDocument(req, res) {
  try {
    if (!req.file || !allowedDocumentTypes.has(req.file.mimetype)) {
      return res.status(400).json({ message: "Upload a PDF, JPG or PNG verification document" });
    }

    const provider = await userModel.findById(req.user.id);
    if (!provider || provider.role !== "provider") {
      return res.status(404).json({ message: "Provider account not found" });
    }

    const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uploaded = await uploadFile(
      req.file.buffer,
      `provider-${provider.id}-${Date.now()}-${safeName}`,
      "provider-documents"
    );

    provider.providerProfile.documents.push({
      name: req.file.originalname,
      url: uploaded.url,
      mimeType: req.file.mimetype
    });
    provider.providerProfile.verificationStatus = "pending";
    await provider.save();

    req.app.get("realtime")?.to("admins").emit("provider:application", {
      id: provider.id,
      username: provider.username
    });

    return res.status(201).json({
      message: "Document uploaded for verification",
      provider: {
        id: provider.id,
        providerProfile: provider.providerProfile
      }
    });
  } catch (error) {
    console.error("Provider document upload error:", error);
    return res.status(500).json({ message: "Could not upload provider document" });
  }
}

async function listVerifiedProviders(req, res) {
  try {
    const { service, city } = req.query;
    const query = {
      role: "provider",
      isBlocked: { $ne: true },
      "providerProfile.verificationStatus": "verified"
    };
    if (typeof service === "string" && service.trim()) {
      query["providerProfile.serviceType"] = new RegExp(service.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    }
    if (typeof city === "string" && city.trim()) {
      query["providerProfile.city"] = new RegExp(city.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    }

    const providers = await userModel.find(query)
      .select("username avatarUrl providerProfile.serviceType providerProfile.city providerProfile.verificationStatus")
      .sort({ username: 1 });
    const ratings = providers.length
      ? await bookingModel.aggregate([
        {
          $match: {
            provider: { $in: providers.map((provider) => provider._id) },
            status: "Completed",
            "review.rating": { $gte: 1 }
          }
        },
        {
          $group: {
            _id: "$provider",
            averageRating: { $avg: "$review.rating" },
            reviewCount: { $sum: 1 }
          }
        }
      ])
      : [];
    const ratingByProvider = new Map(
      ratings.map((rating) => [
        String(rating._id),
        {
          averageRating: Math.round(rating.averageRating * 10) / 10,
          reviewCount: rating.reviewCount
        }
      ])
    );
    const customer = await userModel.findById(req.user.id).select("favoriteProviders");
    const favoriteIds = new Set((customer?.favoriteProviders || []).map(String));
    return res.status(200).json({
      providers: providers.map((provider) => ({
        ...provider.toObject(),
        isFavorite: favoriteIds.has(String(provider._id)),
        ...(ratingByProvider.get(String(provider._id)) || { averageRating: 0, reviewCount: 0 })
      }))
    });
  } catch (error) {
    console.error("List verified providers error:", error);
    return res.status(500).json({ message: "Could not load verified providers" });
  }
}

async function toggleProviderFavorite(req, res) {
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
    if (!provider) return res.status(404).json({ message: "Verified provider not found" });

    const customer = await userModel.findById(req.user.id).select("favoriteProviders");
    if (!customer) return res.status(404).json({ message: "Customer account not found" });
    const isFavorite = customer.favoriteProviders.some((id) => String(id) === String(provider._id));
    await userModel.updateOne(
      { _id: customer._id },
      isFavorite
        ? { $pull: { favoriteProviders: provider._id } }
        : { $addToSet: { favoriteProviders: provider._id } }
    );
    return res.status(200).json({ providerId: provider.id, isFavorite: !isFavorite });
  } catch (error) {
    console.error("Toggle provider favorite error:", error);
    return res.status(500).json({ message: "Could not update favorite provider" });
  }
}

async function getProviderEarnings(req, res) {
  try {
    const now = new Date();
    const todayStart = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate()
    ));
    const weekStart = new Date(todayStart);
    weekStart.setUTCDate(weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7));
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const providerId = new mongoose.Types.ObjectId(req.user.id);
    const periodTotal = async (startsAt) => {
      const [result] = await bookingModel.aggregate([
        {
          $match: {
            provider: providerId,
            status: "Completed",
            paymentStatus: "Paid",
            paidAt: { $gte: startsAt }
          }
        },
        {
          $group: {
            _id: null,
            amount: { $sum: "$paymentAmount" },
            bookings: { $sum: 1 }
          }
        }
      ]);
      return { amount: result?.amount || 0, bookings: result?.bookings || 0 };
    };
    const [today, thisWeek, thisMonth] = await Promise.all([
      periodTotal(todayStart),
      periodTotal(weekStart),
      periodTotal(monthStart)
    ]);
    return res.status(200).json({ currency: "PKR", today, thisWeek, thisMonth });
  } catch (error) {
    console.error("Provider earnings summary error:", error);
    return res.status(500).json({ message: "Could not load earnings summary" });
  }
}

export {
  createProviderByAdmin,
  uploadProviderDocument,
  listVerifiedProviders,
  toggleProviderFavorite,
  getProviderEarnings
};
