const express = require("express");
const router = express.Router();

const { sendSignupOtp, signup, login, getMe, forgotPassword, resetPassword } = require("../controllers/patientAuth.controller");
const { getMyRecords, getRecordById, addRecord, updateRecord, deleteRecord } = require("../controllers/medicalRecord.controller");
const { protect, restrictTo } = require("../middleware/auth.middleware");

// ── Public: Auth ──────────────────────────────────────────────────────────────
router.post("/auth/send-otp", sendSignupOtp);                     // POST /api/patient/auth/send-otp
router.post("/auth/signup", signup);                            // POST /api/patient/auth/signup
router.post("/auth/login", login);                              // POST /api/patient/auth/login
router.post("/auth/forgot-password", forgotPassword);           // POST /api/patient/auth/forgot-password
router.post("/auth/reset-password/:token", resetPassword);      // POST /api/patient/auth/reset-password/:token

// ── Protected: Patient Profile ────────────────────────────────────────────────
router.get("/auth/me", protect, restrictTo("patient"), getMe);  // GET  /api/patient/auth/me

// ── Protected: Medical Records (patient JWT REQUIRED) ─────────────────────────
// All routes below require the patient to be logged in.
// req.user.id is always the patient's own ID — no data leakage between patients.
router.get("/records",        protect, restrictTo("patient"), getMyRecords);   // GET    /api/patient/records
router.post("/records",       protect, restrictTo("patient"), addRecord);      // POST   /api/patient/records
router.get("/records/:id",    protect, restrictTo("patient"), getRecordById);  // GET    /api/patient/records/:id
router.put("/records/:id",    protect, restrictTo("patient"), updateRecord);   // PUT    /api/patient/records/:id
router.delete("/records/:id", protect, restrictTo("patient"), deleteRecord);   // DELETE /api/patient/records/:id

module.exports = router;
