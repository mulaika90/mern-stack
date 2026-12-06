import express from "express";
import { authenticateToken } from "../middlewares/auth.middleware.js";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from "../controllers/notification.controller.js";

const router = express.Router();
router.use(authenticateToken);
router.get("/", listNotifications);
router.patch("/read", markAllNotificationsRead);
router.patch("/:id/read", markNotificationRead);

export default router;
