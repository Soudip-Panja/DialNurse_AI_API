const express = require("express");
const router = express.Router();

const { sendSignupOtp, signup, login, getMe, forgotPassword, resetPassword } = require("../controllers/auth.controller");
const { protect, restrictTo } = require("../middleware/auth.middleware");

// ── Public ────────────────────────────────────────────────────────────────────
router.post("/send-otp", sendSignupOtp);                  // POST /api/nurse/auth/send-otp
router.post("/signup", signup);                         // POST /api/nurse/auth/signup
router.post("/login", login);                           // POST /api/nurse/auth/login
router.post("/forgot-password", forgotPassword);        // POST /api/nurse/auth/forgot-password
router.post("/reset-password/:token", resetPassword);   // POST /api/nurse/auth/reset-password/:token

// ── Protected (nurse JWT required) ───────────────────────────────────────────
router.get("/me", protect, restrictTo("nurse"), getMe); // GET  /api/nurse/auth/me

module.exports = router;
