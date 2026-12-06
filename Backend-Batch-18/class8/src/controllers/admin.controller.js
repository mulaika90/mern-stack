import mongoose from "mongoose";
import auditLogModel from "../models/audit-log.model.js";
import serviceCategoryModel from "../models/service-category.model.js";
import userModel from "../models/users.model.js";
import { recordAuditLog } from "../services/audit-log.service.js";
import { emitLiveDashboardStats } from "../services/dashboard-stats.service.js";

const defaultCategories = [
  { name: "Home service", icon: "⌂", description: "Repairs, maintenance and help around the home." },
  { name: "Health appointment", icon: "✚", description: "Find care and book a health appointment." },
  { name: "Tuition", icon: "✎", description: "Connect with tutors for everyday learning." },
  { name: "Cleaning", icon: "✳", description: "Make more room in your day with cleaning help." },
  { name: "Electrical work", icon: "ϟ", description: "Get help with electrical repairs and fittings." }
];

async function ensureDefaultCategories() {
  await serviceCategoryModel.bulkWrite(defaultCategories.map((category) => ({
    updateOne: {
      filter: { name: category.name },
      update: { $setOnInsert: category },
      upsert: true
    }
  })));
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function listServiceCategories(req, res) {
  try {
    const storedCount = await serviceCategoryModel.countDocuments();
    const categories = await serviceCategoryModel.find({ isActive: true })
      .sort({ name: 1 })
      .lean();
    return res.status(200).json({ categories: storedCount ? categories : defaultCategories });
  } catch (error) {
    console.error("List service categories error:", error);
    return res.status(500).json({ message: "Could not load service categories" });
  }
}

async function listAdminCategories(req, res) {
  try {
    let stored = await serviceCategoryModel.find().sort({ name: 1 }).lean();
    if (!stored.length) {
      await ensureDefaultCategories();
      stored = await serviceCategoryModel.find().sort({ name: 1 }).lean();
    }
    const categories = stored;
    return res.status(200).json({ categories });
  } catch (error) {
    console.error("List admin categories error:", error);
    return res.status(500).json({ message: "Could not load service categories" });
  }
}

async function createServiceCategory(req, res) {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const icon = typeof req.body?.icon === "string" ? req.body.icon.trim() : "✳";
  const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
  if (!name || name.length > 80 || icon.length > 8 || description.length > 240) {
    return res.status(400).json({ message: "Enter a category name and keep its description within 240 characters" });
  }

  try {
    await ensureDefaultCategories();
    const duplicate = await serviceCategoryModel.exists({
      name: { $regex: `^${escapeRegex(name)}$`, $options: "i" }
    });
    if (duplicate) return res.status(409).json({ message: "A category with this name already exists" });
    const category = await serviceCategoryModel.create({ name, icon: icon || "✳", description });
    await recordAuditLog({
      actor: req.user.id,
      action: "service_category.created",
      targetType: "service_category",
      targetId: category._id,
      details: { name: category.name }
    });
    return res.status(201).json({ category });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: "A category with this name already exists" });
    }
    console.error("Create service category error:", error);
    return res.status(500).json({ message: "Could not create service category" });
  }
}

async function updateServiceCategory(req, res) {
  const { id } = req.params;
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
  const icon = typeof req.body?.icon === "string" ? req.body.icon.trim() : "✳";
  const isActive = req.body?.isActive;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid category id" });
  if (!name || name.length > 80 || description.length > 240 || icon.length > 8 || typeof isActive !== "boolean") {
    return res.status(400).json({ message: "Provide a valid name, description, icon, and active state" });
  }

  try {
    const duplicate = await serviceCategoryModel.exists({
      _id: { $ne: id },
      name: { $regex: `^${escapeRegex(name)}$`, $options: "i" }
    });
    if (duplicate) return res.status(409).json({ message: "A category with this name already exists" });
    const category = await serviceCategoryModel.findByIdAndUpdate(
      id,
      { $set: { name, description, icon: icon || "✳", isActive } },
      { new: true, runValidators: true }
    );
    if (!category) return res.status(404).json({ message: "Category not found" });
    await recordAuditLog({
      actor: req.user.id,
      action: isActive ? "service_category.updated" : "service_category.disabled",
      targetType: "service_category",
      targetId: category._id,
      details: { name: category.name, isActive }
    });
    return res.status(200).json({ category });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: "A category with this name already exists" });
    }
    console.error("Update service category error:", error);
    return res.status(500).json({ message: "Could not update service category" });
  }
}

async function listAdminUsers(req, res) {
  const filter = {};
  const { role, status } = req.query;
  filter.role = ["customer", "provider"].includes(role) ? role : { $in: ["customer", "provider"] };
  if (status === "blocked") filter.isBlocked = true;
  if (status === "active") filter.isBlocked = { $ne: true };
  if (typeof req.query.search === "string" && req.query.search.trim()) {
    const search = escapeRegex(req.query.search.trim());
    filter.$or = [
      { username: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } }
    ];
  }

  try {
    const users = await userModel.find(filter)
      .select("username email role avatarUrl isBlocked providerProfile.serviceType providerProfile.city providerProfile.verificationStatus")
      .sort({ _id: -1 })
      .limit(100)
      .lean();
    return res.status(200).json({ users });
  } catch (error) {
    console.error("List admin users error:", error);
    return res.status(500).json({ message: "Could not load users" });
  }
}

async function setUserBlockedStatus(req, res) {
  const { id } = req.params;
  const { isBlocked } = req.body || {};
  if (!mongoose.isValidObjectId(id) || typeof isBlocked !== "boolean") {
    return res.status(400).json({ message: "Provide a valid user id and blocked state" });
  }
  if (id === req.user.id) return res.status(400).json({ message: "You cannot block your own admin account" });

  try {
    const user = await userModel.findOne({ _id: id, role: { $in: ["customer", "provider"] } })
      .select("username email role isBlocked");
    if (!user) return res.status(404).json({ message: "Customer or provider not found" });
    user.isBlocked = isBlocked;
    await user.save();
    await recordAuditLog({
      actor: req.user.id,
      action: isBlocked ? "user.blocked" : "user.unblocked",
      targetType: "user",
      targetId: user._id,
      details: { username: user.username, role: user.role }
    });

    const realtime = req.app.get("realtime");
    if (isBlocked) realtime?.disconnectUser(user.id);
    realtime?.to("admins").emit("user:status", { userId: user.id, isBlocked });
    emitLiveDashboardStats(realtime).catch((error) => {
      console.error("Could not publish admin counts after user status update:", error);
    });
    return res.status(200).json({ user });
  } catch (error) {
    console.error("Update user block status error:", error);
    return res.status(500).json({ message: "Could not update user status" });
  }
}

async function listAuditLogs(req, res) {
  try {
    const logs = await auditLogModel.find()
      .populate("actor", "username email")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return res.status(200).json({ logs });
  } catch (error) {
    console.error("List audit logs error:", error);
    return res.status(500).json({ message: "Could not load the audit log" });
  }
}

export {
  createServiceCategory,
  listAdminCategories,
  listAdminUsers,
  listAuditLogs,
  listServiceCategories,
  setUserBlockedStatus,
  updateServiceCategory
};
