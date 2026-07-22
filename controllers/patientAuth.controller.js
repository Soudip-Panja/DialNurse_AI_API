const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const Patient = require("../models/patient.model");
const Otp = require("../models/otp.model");
const { JWT_SECRET, JWT_EXPIRES_IN } = require("../config/env");
const { sendEmailOtp, sendResetEmail } = require("../utils/sendEmail");

// ─── Helpers ──────────────────────────────────────────────────────────────────
const signToken = (id) =>
  jwt.sign({ id, role: "patient" }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

const sendTokenResponse = (patient, statusCode, res) => {
  const token = signToken(patient._id);
  const patientObj = patient.toObject();
  delete patientObj.password;
  delete patientObj.resetPasswordToken;
  delete patientObj.resetPasswordExpires;

  res.status(statusCode).json({ success: true, token, role: "patient", user: patientObj });
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Send OTP to email for patient signup
// @route   POST /api/patient/auth/send-otp
// @access  Public
// ═══════════════════════════════════════════════════════════════════════════════
const sendSignupOtp = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: "Email is required." });
    }

    const existing = await Patient.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ success: false, message: "A patient account with this email already exists." });
    }

    // Generate 6 digit numeric OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();

    // Store in DB (removes old OTP for this email first)
    await Otp.deleteMany({ email: email.toLowerCase() });
    await Otp.create({ email: email.toLowerCase(), otp: otpCode });

    console.log(`🔑 [EMAIL OTP] Verification code for ${email}: ${otpCode}`);

    let previewUrl;
    try {
      const emailRes = await sendEmailOtp(email.toLowerCase(), otpCode, false);
      previewUrl = emailRes.previewUrl;
    } catch (err) {
      console.warn("Could not dispatch email via SMTP:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "Verification OTP sent to your email.",
    });
  } catch (error) {
    console.error("Send signup OTP error:", error);
    res.status(500).json({ success: false, message: "Error sending verification code." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Register new Patient (requires valid OTP)
// @route   POST /api/patient/auth/signup
// @access  Public
// ═══════════════════════════════════════════════════════════════════════════════
const signup = async (req, res) => {
  try {
    const { name, email, phone, password, dateOfBirth, gender, address, bloodGroup, emergencyContact, otp } = req.body;

    if (!otp) {
      return res.status(400).json({ success: false, message: "Email verification OTP code is required." });
    }

    // Verify OTP from DB
    const storedOtp = await Otp.findOne({ email: email?.toLowerCase(), otp: otp.trim() });
    if (!storedOtp) {
      return res.status(400).json({ success: false, message: "Invalid or expired verification OTP. Please request a new code." });
    }

    const existing = await Patient.findOne({ email: email?.toLowerCase() });
    if (existing) {
      return res.status(409).json({ success: false, message: "A patient account with this email already exists." });
    }

    const patient = await Patient.create({ name, email, phone, password, dateOfBirth, gender, address, bloodGroup, emergencyContact });
    
    // Clear used OTP
    await Otp.deleteMany({ email: email.toLowerCase() });

    sendTokenResponse(patient, 201, res);
  } catch (error) {
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(". ") });
    }
    console.error("Patient signup error:", error);
    res.status(500).json({ success: false, message: "Server error during signup." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Login Patient
// @route   POST /api/patient/auth/login
// @access  Public
// ═══════════════════════════════════════════════════════════════════════════════
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Email and password are required." });
    }

    const patient = await Patient.findOne({ email: email.toLowerCase() }).select("+password");
    if (!patient || !(await patient.comparePassword(password))) {
      return res.status(401).json({ success: false, message: "Invalid email or password." });
    }

    sendTokenResponse(patient, 200, res);
  } catch (error) {
    console.error("Patient login error:", error);
    res.status(500).json({ success: false, message: "Server error during login." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Get logged-in Patient profile
// @route   GET /api/patient/auth/me
// @access  Private (patient JWT)
// ═══════════════════════════════════════════════════════════════════════════════
const getMe = async (req, res) => {
  try {
    const patient = await Patient.findById(req.user.id);
    res.status(200).json({ success: true, user: patient });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server error." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Forgot Password — send reset link to patient email
// @route   POST /api/patient/auth/forgot-password
// @access  Public
// ═══════════════════════════════════════════════════════════════════════════════
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: "Email is required." });

    const patient = await Patient.findOne({ email: email.toLowerCase() }).select("+resetPasswordToken +resetPasswordExpires");

    if (!patient) {
      return res.status(200).json({ success: true, message: "If a patient account with that email exists, a reset link has been sent." });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    patient.resetPasswordToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    patient.resetPasswordExpires = Date.now() + 15 * 60 * 1000;
    await patient.save({ validateBeforeSave: false });

    let emailSent = false;
    try {
      await sendResetEmail(patient.email, rawToken, req.headers.origin, false);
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
    console.error("Patient forgotPassword error:", error);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Reset Patient Password via token
// @route   POST /api/patient/auth/reset-password/:token
// @access  Public
// ═══════════════════════════════════════════════════════════════════════════════
const resetPassword = async (req, res) => {
  try {
    const { password } = req.body;
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, message: "Password must be at least 6 characters." });
    }

    const hashedToken = crypto.createHash("sha256").update(req.params.token).digest("hex");

    const patient = await Patient.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
    }).select("+resetPasswordToken +resetPasswordExpires +password");

    if (!patient) {
      return res.status(400).json({ success: false, message: "Token is invalid or expired." });
    }

    patient.password = password;
    patient.resetPasswordToken = undefined;
    patient.resetPasswordExpires = undefined;
    await patient.save();

    sendTokenResponse(patient, 200, res);
  } catch (error) {
    console.error("Patient resetPassword error:", error);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

module.exports = { sendSignupOtp, signup, login, getMe, forgotPassword, resetPassword };
