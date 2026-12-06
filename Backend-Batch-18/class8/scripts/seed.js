import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import connectDB from "../src/db/db.js";
import userModel from "../src/models/users.model.js";
import bookingModel from "../src/models/booking.model.js";

async function seed() {
  const mongoUri = process.env.MONGODB_URI || "";
  let mongoHost = "";
  try {
    mongoHost = new URL(mongoUri).hostname.toLowerCase();
  } catch {
    throw new Error("Set MONGODB_URI to a local MongoDB instance before seeding demo data.");
  }
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(mongoHost)) {
    throw new Error("Demo seeding is restricted to local MongoDB. Update MONGODB_URI before running it.");
  }

  const password = process.env.SEED_PASSWORD;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || password;
  if (!password || password.length < 8) {
    throw new Error("Set SEED_PASSWORD to a private password of at least 8 characters.");
  }
  if (!adminPassword || adminPassword.length < 8) {
    throw new Error("Set SEED_ADMIN_PASSWORD to a private password of at least 8 characters.");
  }

  await connectDB();
  const [hashedPassword, hashedAdminPassword] = await Promise.all([
    bcrypt.hash(password, 12),
    bcrypt.hash(adminPassword, 12)
  ]);
  const adminUsername = process.env.SEED_ADMIN_USERNAME || "admin";
  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@gmail.com";
  const accounts = {};

  for (const account of [
    { key: "customer", username: "Demo Customer", email: "customer@sahulat.demo", role: "customer" },
    {
      key: "provider",
      username: "Demo Provider",
      email: "provider@sahulat.demo",
      role: "provider",
      providerProfile: {
        serviceType: "Home service",
        city: "Karachi",
        documents: [],
        verificationStatus: "verified"
      }
    },
    { key: "admin", username: adminUsername, email: adminEmail, role: "admin" }
  ]) {
    const set = {
      username: account.username,
      password: account.key === "admin" ? hashedAdminPassword : hashedPassword,
      role: account.role
    };
    if (account.providerProfile) set.providerProfile = account.providerProfile;

    accounts[account.key] = await userModel.findOneAndUpdate(
      { email: account.email },
      {
        $set: set,
        $setOnInsert: {
          walletBalance: account.role === "customer" ? 5000 : 0,
          walletTransactions: [],
          unreadNotificationCount: 0
        }
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
  }

  const now = Date.now();
  const samples = [
    {
      trackingNumber: "DEMO-SH-0001",
      customer: accounts.customer._id,
      provider: null,
      serviceType: "Home service",
      address: "Gulshan-e-Iqbal, Karachi",
      area: "Karachi",
      scheduledAt: new Date(now + 2 * 86400000),
      status: "Requested",
      statusHistory: [{ status: "Requested", changedAt: new Date(now - 3600000) }],
      paymentAmount: 2500,
      paymentStatus: "Unpaid"
    },
    {
      trackingNumber: "DEMO-SH-0002",
      customer: accounts.customer._id,
      provider: accounts.provider._id,
      serviceType: "Electrical work",
      address: "Clifton, Karachi",
      area: "Karachi",
      scheduledAt: new Date(now + 86400000),
      status: "Accepted",
      statusHistory: [
        { status: "Requested", changedAt: new Date(now - 7200000) },
        { status: "Accepted", changedAt: new Date(now - 3600000) }
      ],
      paymentAmount: 2200,
      paymentStatus: "Unpaid"
    },
    {
      trackingNumber: "DEMO-SH-0003",
      customer: accounts.customer._id,
      provider: accounts.provider._id,
      serviceType: "Cleaning",
      address: "PECHS, Karachi",
      area: "Karachi",
      scheduledAt: new Date(now - 86400000),
      status: "Completed",
      statusHistory: [
        { status: "Requested", changedAt: new Date(now - 172800000) },
        { status: "Accepted", changedAt: new Date(now - 160000000) },
        { status: "On the way", changedAt: new Date(now - 150000000) },
        { status: "In Progress", changedAt: new Date(now - 140000000) },
        { status: "Completed", changedAt: new Date(now - 130000000) }
      ],
      paymentAmount: 1800,
      paymentStatus: "Unpaid"
    }
  ];

  for (const booking of samples) {
    await bookingModel.updateOne(
      { trackingNumber: booking.trackingNumber },
      { $setOnInsert: booking },
      { upsert: true, runValidators: true }
    );
  }

  console.log("Seed data is ready:");
  console.log("  customer@sahulat.demo");
  console.log("  provider@sahulat.demo");
  console.log(`  ${accounts.admin.email}`);
  console.log("Use SEED_ADMIN_PASSWORD for admin sign-in and SEED_PASSWORD for customer/provider sign-in.");
}

seed()
  .catch((error) => {
    console.error("Could not seed Sahulat demo data:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
