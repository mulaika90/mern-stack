import jwt from "jsonwebtoken";
import userModel from "../models/users.model.js";

export async function authenticateToken(req, res, next) {
    const token = req.cookies?.token;

    if (!token) {
        return res.status(401).json({ message: "Unauthorized" });
    }

    let claims;
    try {
        claims = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return res.status(401).json({ message: "Invalid token" });
    }

    if (typeof claims.id !== "string" || !claims.id) {
        return res.status(401).json({ message: "Invalid token" });
    }

    try {
        const account = await userModel.findById(claims.id).select("role isBlocked").lean();
        if (!account) {
            return res.status(401).json({ message: "User account not found" });
        }
        if (account.isBlocked) {
            return res.status(403).json({ message: "This account has been blocked. Contact Sahulat support." });
        }

        req.user = {
            ...claims,
            role: typeof account.role === "string" ? account.role.trim().toLowerCase() : ""
        };
        return next();
    } catch (error) {
        if (error?.name === "CastError") {
            return res.status(401).json({ message: "Invalid token" });
        }
        console.error("Authentication account lookup error:", error);
        return res.status(500).json({ message: "Could not authenticate request" });
    }
}
export function requireAdmin(req,res,next){
    if( req.user.role !== "admin"){
        return res.status(403).json({
            message:"Forbidden"
        })
    }
    next()
}
