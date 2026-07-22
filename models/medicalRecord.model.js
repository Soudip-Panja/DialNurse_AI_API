const mongoose = require("mongoose");

/**
 * PatientMedicalRecord
 *
 * This model is ONLY accessible after a patient has logged in.
 * Each record is linked to a Patient via `patientId`.
 * A patient can only read/write their own records (enforced in the controller).
 */
const medicalRecordSchema = new mongoose.Schema(
  {
    // ── Link to Patient ────────────────────────────────────────────────────────
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: [true, "Patient ID is required"],
    },

    // ── Vital Signs ────────────────────────────────────────────────────────────
    vitals: {
      bloodPressure: { type: String, trim: true },   // e.g. "120/80 mmHg"
      heartRate: { type: Number },                   // bpm
      temperature: { type: Number },                 // °C
      oxygenSaturation: { type: Number },            // SpO2 %
      weight: { type: Number },                      // kg
      height: { type: Number },                      // cm
    },

    // ── Diagnoses ──────────────────────────────────────────────────────────────
    diagnoses: [
      {
        condition: { type: String, trim: true },
        diagnosedAt: { type: Date },
        severity: {
          type: String,
          enum: ["mild", "moderate", "severe", "critical"],
        },
        notes: { type: String },
        resolvedAt: { type: Date },                  // null if ongoing
      },
    ],

    // ── Medications ────────────────────────────────────────────────────────────
    medications: [
      {
        name: { type: String, trim: true },
        dosage: { type: String, trim: true },        // e.g. "500mg"
        frequency: { type: String, trim: true },     // e.g. "twice daily"
        startDate: { type: Date },
        endDate: { type: Date },
        prescribedBy: { type: String, trim: true },  // nurse/doctor name
      },
    ],

    // ── Allergies ──────────────────────────────────────────────────────────────
    allergies: [
      {
        allergen: { type: String, trim: true },
        reaction: { type: String, trim: true },
        severity: {
          type: String,
          enum: ["mild", "moderate", "severe"],
        },
      },
    ],

    // ── Visit / Appointment Record ─────────────────────────────────────────────
    visitDate: {
      type: Date,
      default: Date.now,
    },
    visitType: {
      type: String,
      enum: ["routine_checkup", "emergency", "follow_up", "telemedicine", "home_visit"],
      default: "routine_checkup",
    },
    chiefComplaint: {
      type: String,
      trim: true,
    },
    notes: {
      type: String,
      trim: true,
    },

    // ── Nurse who attended ────────────────────────────────────────────────────
    attendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Nurse",
    },
  },
  { timestamps: true }
);

// ── Index for fast patient lookups ────────────────────────────────────────────
medicalRecordSchema.index({ patientId: 1, visitDate: -1 });

module.exports = mongoose.model("MedicalRecord", medicalRecordSchema);
