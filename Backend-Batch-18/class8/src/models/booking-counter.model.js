import mongoose from "mongoose";

const bookingCounterSchema = new mongoose.Schema({
  _id: Number,
  sequence: {
    type: Number,
    default: 0
  }
});

export default mongoose.model("bookingCounter", bookingCounterSchema);
