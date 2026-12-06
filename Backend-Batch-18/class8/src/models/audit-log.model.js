import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema({
  actor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true
  },
  action: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  targetType: {
    type: String,
    required: true,
    trim: true,
    maxlength: 50
  },
  targetId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  details: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }
}, { timestamps: true });

auditLogSchema.index({ createdAt: -1 });

export default mongoose.model("auditLog", auditLogSchema);
