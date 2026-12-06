import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
    index: true
  },
  booking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "booking",
    default: null
  },
  type: {
    type: String,
    enum: ["booking_created", "booking_updated", "provider_application", "provider_verified"],
    required: true
  },
  message: {
    type: String,
    required: true
  },
  readAt: {
    type: Date,
    default: null
  }
}, { timestamps: true });

notificationSchema.index({ recipient: 1, createdAt: -1 });

export default mongoose.model("notification", notificationSchema);
