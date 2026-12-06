import mongoose from "mongoose";

const serviceCategorySchema = new mongoose.Schema({
  name: {
    type: String,
    trim: true,
    required: true,
    unique: true,
    maxlength: 80
  },
  icon: {
    type: String,
    trim: true,
    maxlength: 8,
    default: "✳"
  },
  description: {
    type: String,
    trim: true,
    maxlength: 240,
    default: ""
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

export default mongoose.model("serviceCategory", serviceCategorySchema);
