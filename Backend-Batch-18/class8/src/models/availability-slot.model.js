import mongoose from "mongoose";

const availabilitySlotSchema = new mongoose.Schema({
  provider: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true
  },
  startsAt: {
    type: Date,
    required: true
  },
  endsAt: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ["available", "booked"],
    default: "available"
  },
  booking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "booking",
    default: null
  }
}, { timestamps: true });

availabilitySlotSchema.index({ provider: 1, startsAt: 1 }, { unique: true });
availabilitySlotSchema.index({ provider: 1, status: 1, startsAt: 1 });

export default mongoose.model("availabilitySlot", availabilitySlotSchema);
