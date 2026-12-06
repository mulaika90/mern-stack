import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import bookingCounterModel from "./booking-counter.model.js";

const reviewSchema = new mongoose.Schema({
  rating: {
    type: Number,
    min: 1,
    max: 5,
    required: true
  },
  comment: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ""
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const chatMessageSchema = new mongoose.Schema({
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true
  },
  text: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1000
  },
  sentAt: {
    type: Date,
    default: Date.now
  }
}, { timestamps: false });

const jobRejectionSchema = new mongoose.Schema({
  provider: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true
  },
  reason: {
    type: String,
    required: true,
    trim: true,
    maxlength: 500
  },
  rejectedAt: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const rescheduleRequestSchema = new mongoose.Schema({
  scheduledAt: {
    type: Date,
    required: true
  },
  availabilitySlot: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "availabilitySlot",
    default: null
  },
  status: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "pending"
  },
  requestedAt: {
    type: Date,
    default: Date.now
  },
  respondedAt: {
    type: Date,
    default: null
  },
  providerMessage: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ""
  }
}, { _id: false });

const bookingSchema = new mongoose.Schema({
  trackingNumber: {
    type: String,
    required: true,
    unique: true
  },
  publicTrackingToken: {
    type: String,
    unique: true,
    sparse: true,
    default: () => randomBytes(32).toString("hex")
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true
  },
  provider: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    default: null
  },
  availabilitySlot: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "availabilitySlot",
    default: null
  },
  serviceType: {
    type: String,
    required: true,
    trim: true
  },
  address: {
    type: String,
    required: true,
    trim: true
  },
  scheduledAt: {
    type: Date,
    required: true
  },
  notes: {
    type: String,
    default: ""
  },
  status: {
    type: String,
    enum: ["Requested", "Accepted", "On the way", "In Progress", "Completed", "Cancelled"],
    default: "Requested"
  },
  statusHistory: [{
    status: String,
    changedAt: {
      type: Date,
      default: Date.now
    }
  }],
  area: {
    type: String,
    trim: true,
    default: ""
  },
  paymentStatus: {
    type: String,
    enum: ["Unpaid", "Paid"],
    default: "Unpaid"
  },
  paymentAmount: {
    type: Number,
    min: 0,
    default: 0
  },
  paidAt: {
    type: Date,
    default: null
  },
  receiptNumber: {
    type: String,
    default: null
  },
  review: {
    type: reviewSchema,
    default: undefined
  },
  messages: {
    type: [chatMessageSchema],
    default: []
  },
  rejectionHistory: {
    type: [jobRejectionSchema],
    default: []
  },
  rescheduleRequest: {
    type: rescheduleRequestSchema,
    default: undefined
  }
}, { timestamps: true });

bookingSchema.pre("validate", async function () {
  if (!this.trackingNumber) {
  const year = new Date().getFullYear();
  const counter = await bookingCounterModel.findOneAndUpdate(
    { _id: year },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true }
  );
  this.trackingNumber = `SH-${year}-${String(counter.sequence).padStart(4, "0")}`;
  }
});

export default mongoose.model("booking", bookingSchema);
