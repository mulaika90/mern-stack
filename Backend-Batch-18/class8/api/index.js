import "dotenv/config";
import app from "../src/app.js";
import connectDB from "../src/db/db.js";

export default async function handler(req, res) {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be set in the backend environment");
  }

  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be set to at least 32 characters in the backend environment");
  }

  await connectDB();
  return app(req, res);
}
