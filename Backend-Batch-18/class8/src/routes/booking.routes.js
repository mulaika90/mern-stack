import express from "express";
import { authenticateToken } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/role.middleware.js";
import {
  acceptBooking,
  createBookingReview,
  createBooking,
  getAdminDashboard,
  getBookingReceipt,
  exportAdminBookings,
  getPublicBookingTracking,
  listBookingMessages,
  listBookings,
  listPendingProviders,
  payForBooking,
  rejectBooking,
  requestBookingReschedule,
  respondToRescheduleRequest,
  sendBookingMessage,
  updateBookingStatus,
  verifyProvider
} from "../controllers/booking.controller.js";
import {
  createProviderByAdmin,
  getProviderEarnings,
  listVerifiedProviders,
  toggleProviderFavorite
} from "../controllers/provider.controller.js";
import {
  createAvailabilitySlot,
  deleteAvailabilitySlot,
  listMyAvailability,
  listProviderAvailability
} from "../controllers/availability.controller.js";
import upload from "../middlewares/upload.middleware.js";
import {
  createServiceCategory,
  listAdminCategories,
  listAdminUsers,
  listAuditLogs,
  listServiceCategories,
  setUserBlockedStatus,
  updateServiceCategory
} from "../controllers/admin.controller.js";

const router = express.Router();

router.get("/public/:token", getPublicBookingTracking);
router.get("/services/categories", listServiceCategories);
router.use(authenticateToken);
router.get("/", listBookings);
router.get("/providers/me/availability", requireRole("provider"), listMyAvailability);
router.get("/providers/me/earnings", requireRole("provider"), getProviderEarnings);
router.post("/providers/me/availability", requireRole("provider"), createAvailabilitySlot);
router.delete("/providers/me/availability/:id", requireRole("provider"), deleteAvailabilitySlot);
router.get("/providers/:id/availability", requireRole("customer"), listProviderAvailability);
router.get("/providers", requireRole("customer"), listVerifiedProviders);
router.put("/providers/:id/favorite", requireRole("customer"), toggleProviderFavorite);
router.get("/admin/dashboard", requireRole("admin"), getAdminDashboard);
router.get("/admin/export", requireRole("admin"), exportAdminBookings);
router.get("/admin/users", requireRole("admin"), listAdminUsers);
router.patch("/admin/users/:id/block", requireRole("admin"), setUserBlockedStatus);
router.get("/admin/audit", requireRole("admin"), listAuditLogs);
router.get("/admin/categories", requireRole("admin"), listAdminCategories);
router.post("/admin/categories", requireRole("admin"), createServiceCategory);
router.patch("/admin/categories/:id", requireRole("admin"), updateServiceCategory);
router.post("/", requireRole("customer"), createBooking);
router.get("/:id/messages", listBookingMessages);
router.post("/:id/messages", sendBookingMessage);
router.post("/:id/accept", requireRole("provider"), acceptBooking);
router.post("/:id/reject", requireRole("provider"), rejectBooking);
router.post("/:id/reschedule", requireRole("customer"), requestBookingReschedule);
router.patch("/:id/reschedule", requireRole("provider"), respondToRescheduleRequest);
router.post("/:id/pay", requireRole("customer"), payForBooking);
router.post("/:id/review", requireRole("customer"), createBookingReview);
router.get("/:id/receipt", requireRole("customer", "admin"), getBookingReceipt);
router.patch("/:id/status", requireRole("customer", "provider", "admin"), updateBookingStatus);
router.get("/admin/providers", requireRole("admin"), listPendingProviders);
router.post("/admin/providers", requireRole("admin"), upload.single("document"), createProviderByAdmin);
router.patch("/admin/providers/:id", requireRole("admin"), verifyProvider);

export default router;
