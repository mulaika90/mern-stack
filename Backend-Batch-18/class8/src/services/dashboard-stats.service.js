import bookingModel from "../models/booking.model.js";
import userModel from "../models/users.model.js";

async function getLiveDashboardStats() {
  const [activeBookings, totalBookings, verifiedProviders, totalCustomers] = await Promise.all([
    bookingModel.countDocuments({ status: { $nin: ["Completed", "Cancelled"] } }),
    bookingModel.countDocuments(),
    userModel.countDocuments({
      role: "provider",
      isBlocked: { $ne: true },
      "providerProfile.verificationStatus": "verified"
    }),
    userModel.countDocuments({ role: "customer" })
  ]);
  return {
    activeBookings,
    totalBookings,
    verifiedProviders,
    totalCustomers,
    updatedAt: new Date()
  };
}

async function emitLiveDashboardStats(realtime) {
  const stats = await getLiveDashboardStats();
  realtime?.to("admins").emit("dashboard:stats", stats);
  return stats;
}

export { emitLiveDashboardStats, getLiveDashboardStats };
