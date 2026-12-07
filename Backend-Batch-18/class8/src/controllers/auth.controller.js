
import userModel from "../models/users.model.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import uploadFile from "../../services/storage.service.js";

const allowedAvatarTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function createAuthToken(user) {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET is missing in environment variables");
    }

    return jwt.sign(
        {
            id: user._id,
            role: user.role
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );
}

function setAuthCookie(res, token) {
    const isProduction = process.env.NODE_ENV === "production";

    res.cookie("token", token, {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60 * 1000
    });
}

function publicUser(user) {
    return {
        id: user._id,
        username: user.username,
        email: user.email,
        avatarUrl: user.avatarUrl || "",
        role: typeof user.role === "string" ? user.role.trim().toLowerCase() : "",
        providerProfile: user.providerProfile,
        walletBalance: user.walletBalance,
        unreadNotificationCount: user.unreadNotificationCount
    };
}

function getFrontendRedirect(query = {}) {
    const frontendURL =
        process.env.FRONTEND_URL?.split(",")[0].trim() || "http://localhost:5173";

    const redirectUrl = new URL("/", frontendURL);

    for (const [key, value] of Object.entries(query)) {
        redirectUrl.searchParams.set(key, value);
    }

    return redirectUrl.toString();
}

// Google Login success
function completeGoogleSignIn(req, res) {
    try {
        if (!req.user) {
            return res.redirect(
                getFrontendRedirect({ oauthError: "google" })
            );
        }
        if (req.user.isBlocked) {
            return res.redirect(getFrontendRedirect({ oauthError: "account-blocked" }));
        }

        const token = createAuthToken(req.user);

        setAuthCookie(res, token);

        return res.redirect(
            getFrontendRedirect({ auth: "google-success" })
        );

    } catch (error) {
        console.error("Google login error:", error);

        return res.redirect(
            getFrontendRedirect({ oauthError: "google" })
        );
    }
}

// Get logged-in user
async function getCurrentUser(req, res) {
    try {
        const user = await userModel.findById(req.user.id);

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }
        if (user.isBlocked) {
            return res.status(403).json({
                message: "This account has been blocked. Contact Sahulat support."
            });
        }

        return res.status(200).json({
            user: publicUser(user)
        });

    } catch (error) {
        console.error("Get user error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
}

async function updateProfile(req, res) {
    try {
        const body = req.body || {};
        const username = typeof body.username === "string" ? body.username.trim() : "";

        if (Object.keys(body).some((field) => field !== "username")) {
            return res.status(400).json({ message: "Only username and profile image can be changed here" });
        }
        if (!username || username.length < 2 || username.length > 32) {
            return res.status(400).json({ message: "Username must be between 2 and 32 characters" });
        }
        if (req.file && !allowedAvatarTypes.has(req.file.mimetype)) {
            return res.status(400).json({ message: "Profile image must be a JPG, PNG or WebP file" });
        }

        const existingUser = await userModel.findOne({
            _id: { $ne: req.user.id },
            username
        }).select("_id");
        if (existingUser) {
            return res.status(409).json({ message: "Username is already in use" });
        }

        const user = await userModel.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        user.username = username;
        if (req.file) {
            const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
            const uploaded = await uploadFile(
                req.file.buffer,
                `avatar-${user.id}-${Date.now()}-${safeName}`,
                "profile-images"
            );
            user.avatarUrl = uploaded.url;
        }
        await user.save();

        return res.status(200).json({ message: "Profile updated", user: publicUser(user) });
    } catch (error) {
        console.error("Update profile error:", error);

        if (error?.code === 11000) {
            return res.status(409).json({ message: "Username or email is already in use" });
        }

        return res.status(500).json({ message: "Could not update profile" });
    }
}

// Register
async function registerUser(req, res) {
    try {
        const { username, email, password, role, serviceType, city, inviteCode } = req.body;

        const normalizedUsername =
            typeof username === "string" ? username.trim() : "";

        const normalizedEmail =
            typeof email === "string"
                ? email.trim().toLowerCase()
                : "";

        if (
            !normalizedUsername ||
            !normalizedEmail ||
            typeof password !== "string" ||
            password.length < 8
        ) {
            return res.status(400).json({
                message: "Enter username, email and password of at least 8 characters"
            });
        }

        const existingUser = await userModel.findOne({
            $or: [
                { username: normalizedUsername },
                { email: normalizedEmail }
            ]
        });

        if (existingUser) {
            return res.status(409).json({
                message: "Username or email already exists"
            });
        }

        const requestedRole =
            role === "provider" ? "provider" : role === "admin" ? "admin" : "customer";

        if (requestedRole === "provider") {
            if (!req.file) {
                return res.status(400).json({ message: "Upload a provider verification document" });
            }
            if (!["application/pdf", "image/jpeg", "image/png"].includes(req.file.mimetype)) {
                return res.status(400).json({ message: "Document must be a PDF, JPG or PNG file" });
            }
        }

        if (requestedRole === "admin" && inviteCode !== process.env.ADMIN_INVITE_CODE) {
            return res.status(403).json({ message: "A valid admin invite code is required" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const document = requestedRole === "provider"
            ? await uploadFile(
                req.file.buffer,
                `provider-${Date.now()}-${req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`,
                "provider-documents"
            )
            : null;

        const user = await userModel.create({
            username: normalizedUsername,
            email: normalizedEmail,
            password: hashedPassword,
            role: requestedRole,
            walletBalance: requestedRole === "customer" ? 5000 : 0,
            providerProfile: requestedRole === "provider" ? {
                serviceType: typeof serviceType === "string" ? serviceType : "",
                city: typeof city === "string" ? city : "",
                documents: [{
                    name: req.file.originalname,
                    url: document.url,
                    mimeType: req.file.mimetype
                }],
                verificationStatus: "pending"
            } : undefined
        });

        const token = createAuthToken(user);

        setAuthCookie(res, token);

        return res.status(201).json({
            message: "Account created successfully",
            user: publicUser(user),
            token
        });

    } catch (error) {
        console.error("Register error:", error);

        if (error?.code === 11000) {
            return res.status(409).json({
                message: "Username or email already exists"
            });
        }

        return res.status(500).json({
            message: "Internal server error"
        });
    }
}

// Normal Login
async function loginUser(req, res) {
    try {
        const { username, email, password, identity } = req.body;

        const loginIdentity =
            typeof identity === "string"
                ? identity.trim()
                : typeof username === "string"
                    ? username.trim()
                    : typeof email === "string"
                        ? email.trim()
                        : "";

        if (!loginIdentity || typeof password !== "string" || !password) {
            return res.status(400).json({
                message: "Enter username/email and password"
            });
        }

        const user = await userModel.findOne({
            $or: [
                { username: loginIdentity },
                { email: loginIdentity.toLowerCase() }
            ]
        });

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        if (!user.password) {
            return res.status(401).json({
                message: "This account uses Google Login. Please continue with Google."
            });
        }

        const isPasswordValid = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid password"
            });
        }

        const token = createAuthToken(user);

        setAuthCookie(res, token);

        return res.status(200).json({
            message: "Logged in successfully",
            user: publicUser(user),
            token
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
}

export {
    registerUser,
    loginUser,
    completeGoogleSignIn,
    getCurrentUser,
    updateProfile,
    getFrontendRedirect
};
