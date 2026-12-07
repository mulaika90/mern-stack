import mongoose from "mongoose"
import userModel from "../models/users.model.js";
import productModel from "../models/products.model.js";
import bookingModel from "../models/booking.model.js";
import bookingCounterModel from "../models/booking-counter.model.js";
import notificationModel from "../models/notification.model.js";
import availabilitySlotModel from "../models/availability-slot.model.js";

let connectionPromise;

async function connectDB() {
  if (!connectionPromise) {
    connectionPromise = (async () => {
      await mongoose.connect(process.env.MONGODB_URI);
      console.log("Connected to DB");

      await Promise.all([
        userModel.init(),
        productModel.init(),
        bookingModel.init(),
        bookingCounterModel.init(),
        notificationModel.init(),
        availabilitySlotModel.init()
      ]);
      await Promise.all([
        userModel.updateMany(
          { role: "customer", walletBalance: { $exists: false } },
          { $set: { walletBalance: 5000 } }
        ),
        userModel.updateMany(
          { role: { $ne: "customer" }, walletBalance: { $exists: false } },
          { $set: { walletBalance: 0 } }
        ),
        bookingModel.updateMany(
          { paymentStatus: { $exists: false } },
          { $set: { paymentStatus: "Unpaid", paymentAmount: 0, paidAt: null, receiptNumber: null } }
        )
      ]);
      console.log("MongoDB collections and indexes initialized");
    })();
  }

  try {
    await connectionPromise;
  } catch (error) {
    connectionPromise = undefined;
    throw error;
  }
}

export default connectDB;