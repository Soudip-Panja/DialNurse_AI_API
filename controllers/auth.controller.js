const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const Nurse = require("../models/nurse.model");
const Otp = require("../models/otp.model");
const { JWT_SECRET, JWT_EXPIRES_IN } = require("../config/env");
const { sendEmailOtp, sendResetEmail } = require("../utils/sendEmail");

// ─── Helpers ──────────────────────────────────────────────────────────────────
const signToken = (id) =>
  jwt.sign({ id, role: "nurse" }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

const sendTokenResponse = (nurse, statusCode, res) => {
  const token = signToken(nurse._id);
  const nurseObj = nurse.toObject();
  delete nurseObj.password;
  delete nurseObj.resetPasswordToken;
  delete nurseObj.resetPasswordExpires;

  res.status(statusCode).json({ success: true, token, role: "nurse", user: nurseObj });
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Send OTP to email for nurse signup
// @route   POST /api/nurse/auth/send-otp
// @access  Public
// ═══════════════════════════════════════════════════════════════════════════════
const sendSignupOtp = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: "Email is required." });
    }

    const existing = await Nurse.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ success: false, message: "A nurse account with this email already exists." });
    }

    // Generate 6 digit numeric OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();

    // Store in DB
    await Otp.deleteMany({ email: email.toLowerCase() });
    await Otp.create({ email: email.toLowerCase(), otp: otpCode });

    console.log(`🔑 [EMAIL OTP] Verification code for nurse ${email}: ${otpCode}`);

    let previewUrl;
    try {
      const emailRes = await sendEmailOtp(email.toLowerCase(), otpCode, true);
      previewUrl = emailRes.previewUrl;
    } catch (err) {
      console.warn("Could not dispatch nurse email via SMTP:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "Verification OTP sent to your email.",
    });
  } catch (error) {
    console.error("Send nurse signup OTP error:", error);
    res.status(500).json({ success: false, message: "Error sending verification code." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Register new Nurse (requires valid OTP)
// @route   POST /api/nurse/auth/signup
// @access  Public
// ═══════════════════════════════════════════════════════════════════════════════
const signup = async (req, res) => {
  try {
    const { name, email, phone, password, licenseNumber, specialization, yearsOfExperience, hospital, otp } = req.body;

    if (!otp) {
      return res.status(400).json({ success: false, message: "Email verification OTP code is required." });
    }

    const storedOtp = await Otp.findOne({ email: email?.toLowerCase(), otp: otp.trim() });
    if (!storedOtp) {
      return res.status(400).json({ success: false, message: "Invalid or expired verification OTP code." });
    }

    const existing = await Nurse.findOne({ email: email?.toLowerCase() });
    if (existing) {
      return res.status(409).json({ success: false, message: "A nurse account with this email already exists." });
    }

    const nurse = await Nurse.create({ name, email, phone, password, licenseNumber, specialization, yearsOfExperience, hospital });
    
    // Clear used OTP
    await Otp.deleteMany({ email: email.toLowerCase() });

    sendTokenResponse(nurse, 201, res);
  } catch (error) {
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(". ") });
    }
    console.error("Nurse signup error:", error);
    res.status(500).json({ success: false, message: "Server error during signup." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Login Nurse
// @route   POST /api/nurse/auth/login
// @access  Public
// ═══════════════════════════════════════════════════════════════════════════════
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Email and password are required." });
    }

    const nurse = await Nurse.findOne({ email: email.toLowerCase() }).select("+password");
    if (!nurse || !(await nurse.comparePassword(password))) {
      return res.status(401).json({ success: false, message: "Invalid email or password." });
    }

    sendTokenResponse(nurse, 200, res);
  } catch (error) {
    console.error("Nurse login error:", error);
    res.status(500).json({ success: false, message: "Server error during login." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Get logged-in Nurse profile
// @route   GET /api/nurse/auth/me
// @access  Private (nurse JWT)
// ═══════════════════════════════════════════════════════════════════════════════
const getMe = async (req, res) => {
  try {
    const nurse = await Nurse.findById(req.user.id);
    res.status(200).json({ success: true, user: nurse });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server error." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Forgot Password — send reset link to nurse email
// @route   POST /api/nurse/auth/forgot-password
// @access  Public
// ═══════════════════════════════════════════════════════════════════════════════
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: "Email is required." });

    const nurse = await Nurse.findOne({ email: email.toLowerCase() }).select("+resetPasswordToken +resetPasswordExpires");

    // Always respond the same to avoid user enumeration
    if (!nurse) {
      return res.status(200).json({ success: true, message: "If a nurse account with that email exists, a reset link has been sent." });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    nurse.resetPasswordToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    nurse.resetPasswordExpires = Date.now() + 15 * 60 * 1000;
    await nurse.save({ validateBeforeSave: false });

    let emailSent = false;
    try {
      await sendResetEmail(nurse.email, rawToken, req.headers.origin, true);
      emailSent = true;
    } catch (emailErr) {
      console.warn("Email send failed:", emailErr.message);
    }

    const isDev = process.env.NODE_ENV !== "production";
    res.status(200).json({
      success: true,
      message: emailSent ? "Password reset link sent to your email." : "Email failed — use devResetToken below.",
      ...(isDev && !emailSent && { devResetToken: rawToken }),
    });
  } catch (error) {
    console.error("Nurse forgotPassword error:", error);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Reset Nurse Password via token
// @route   POST /api/nurse/auth/reset-password/:token
// @access  Public
// ═══════════════════════════════════════════════════════════════════════════════
const resetPassword = async (req, res) => {
  try {
    const { password } = req.body;
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, message: "Password must be at least 6 characters." });
    }

    const hashedToken = crypto.createHash("sha256").update(req.params.token).digest("hex");

    const nurse = await Nurse.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
    }).select("+resetPasswordToken +resetPasswordExpires +password");

    if (!nurse) {
      return res.status(400).json({ success: false, message: "Token is invalid or expired." });
    }

    nurse.password = password;
    nurse.resetPasswordToken = undefined;
    nurse.resetPasswordExpires = undefined;
    await nurse.save();

    sendTokenResponse(nurse, 200, res);
  } catch (error) {
    console.error("Nurse resetPassword error:", error);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

module.exports = { sendSignupOtp, signup, login, getMe, forgotPassword, resetPassword };
