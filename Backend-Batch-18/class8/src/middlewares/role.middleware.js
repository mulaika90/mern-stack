export function requireRole(...roles) {
  return (req, res, next) => {
    const role = typeof req.user?.role === "string" ? req.user.role.trim().toLowerCase() : "";
    if (!roles.some((allowedRole) => allowedRole.toLowerCase() === role)) {
      console.warn("Role authorization denied:", {
        method: req.method,
        path: req.originalUrl,
        role: role || "unknown",
        requiredRoles: roles
      });
      return res.status(403).json({ message: "Your account does not have permission to perform this action" });
    }
    next();
  };
}
