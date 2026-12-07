
import express from "express";
import authRoutes from "./routes/auth.routes.js";
import productRoutes from "./routes/product.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import cookieParser from "cookie-parser";
import cors from "cors";
import passport from "./config/passport.js";
import bookingRoutes from "./routes/booking.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import { authenticateToken } from "./middlewares/auth.middleware.js";
import realtime from "./services/realtime.service.js";
import { getLiveDashboardStats } from "./services/dashboard-stats.service.js";

const app = express();
app.set("realtime", realtime);

const allowedOrigins = new Set(
  [
    ...(process.env.FRONTEND_URL || "")
      .split(",")
      .map((origin) => origin.trim().replace(/\/+$/, "")),
    "https://h-three-mu.vercel.app",
    "https://h-exdruatg9-mulaikasalman456-7131.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173"
  ].filter(Boolean)
);

if (process.env.NODE_ENV !== "production") {
  allowedOrigins.add("http://localhost:5173");
  allowedOrigins.add("http://127.0.0.1:5173");
}

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      return callback(null, true);
    }

    return callback(new Error("Origin is not allowed by CORS"));
  },
  credentials: true
}));

app.use(express.json());
app.use(cookieParser());
app.use(passport.initialize());

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/product", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/notifications", notificationRoutes);

app.get("/api/events", authenticateToken, (req, res) => {
  const client = realtime.connect(req, res);
  if (client.role === "admin") {
    getLiveDashboardStats()
      .then((stats) => realtime.send(client, "dashboard:stats", stats))
      .catch((error) => console.error("Could not load initial live dashboard stats:", error));
  }
});

export default app;
