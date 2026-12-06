import express from "express";
import passport, { googleOAuthConfigured } from "../config/passport.js";
import {
    completeGoogleSignIn,
    getCurrentUser,
    getFrontendRedirect,
    loginUser,
    registerUser,
    updateProfile
} from "../controllers/auth.controller.js";
import { authenticateToken } from "../middlewares/auth.middleware.js";
import upload from "../middlewares/upload.middleware.js";
import { uploadProviderDocument } from "../controllers/provider.controller.js";
import { requireRole } from "../middlewares/role.middleware.js";
const router = express.Router();
// /api/auth/register
router.post("/register", upload.single("document"), registerUser);
router.post("/login", loginUser);
router.get("/me", authenticateToken, getCurrentUser);
router.put("/profile", authenticateToken, upload.single("avatar"), updateProfile);
router.post(
    "/provider-documents",
    authenticateToken,
    requireRole("provider"),
    upload.single("document"),
    uploadProviderDocument
);

router.get("/google", (req, res, next) => {
    if (!googleOAuthConfigured) {
        return res.redirect(getFrontendRedirect({ oauthError: "google-not-configured" }));
    }
    return passport.authenticate("google")(req, res, next);
});

router.get(
    "/google/callback",
    (req, res, next) => {
        if (!googleOAuthConfigured) {
            return res.redirect(getFrontendRedirect({ oauthError: "google-not-configured" }));
        }
        return next();
    },
    passport.authenticate("google", {
        session: false,
        failureRedirect: getFrontendRedirect({ oauthError: "google" })
    }),
    completeGoogleSignIn
);

export default router;