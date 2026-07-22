const jwt = require("jsonwebtoken");
const Nurse = require("../models/nurse.model");
const Patient = require("../models/patient.model");
const { JWT_SECRET } = require("../config/env");

/**
 * protect
 * ─────────────────────────────────────────────────────────────────────────────
 * Verifies the JWT from `Authorization: Bearer <token>`.
 * Looks up the user in the correct collection based on the `role` field
 * embedded in the token payload.
 * Attaches `req.user` for downstream controllers.
 */
const protect = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization?.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return res.status(401).json({ success: false, message: "Access denied. No token provided." });
    }

    const decoded = jwt.verify(token, JWT_SECRET);

    // Fetch user from the correct collection based on role in token
    let currentUser;
    if (decoded.role === "nurse") {
      currentUser = await Nurse.findById(decoded.id);
    } else if (decoded.role === "patient") {
      currentUser = await Patient.findById(decoded.id);
    }

    if (!currentUser) {
      return res.status(401).json({ success: false, message: "The account for this token no longer exists." });
    }

    req.user = currentUser;
    req.user.role = decoded.role; // ensure role is always available
    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({ success: false, message: "Invalid token." });
    }
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({ success: false, message: "Token expired. Please log in again." });
    }
    return res.status(500).json({ success: false, message: "Server error." });
  }
};

/**
 * restrictTo(...roles)
 * ─────────────────────────────────────────────────────────────────────────────
 * Role-based guard. Call AFTER protect.
 *
 * Usage:
 *   router.get("/records", protect, restrictTo("patient"), handler)
 *   router.get("/nurse-panel", protect, restrictTo("nurse"), handler)
 */
const restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Only ${roles.join(" or ")} can access this route.`,
      });
    }
    next();
  };
};

module.exports = { protect, restrictTo };
