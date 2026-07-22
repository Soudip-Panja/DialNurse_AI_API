const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const nurseSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please enter a valid email"],
    },
    phone: {
      type: String,
      trim: true,
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"],
      select: false,
    },

    // ── Nurse-specific fields ──────────────────────────────────────────────────
    licenseNumber: {
      type: String,
      trim: true,
    },
    specialization: {
      type: String,
      trim: true,
    },
    yearsOfExperience: {
      type: Number,
      min: 0,
    },
    hospital: {
      type: String,
      trim: true,
    },
    availability: {
      type: String,
      enum: ["available", "busy", "off_duty"],
      default: "available",
    },
    isVerified: {
      type: Boolean,
      default: false, // admin verifies nurses
    },
    rating: {
      type: Number,
      min: 0,
      max: 5,
      default: 0,
    },

    // ── Password Reset ─────────────────────────────────────────────────────────
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

// ── Hash password before saving ───────────────────────────────────────────────
nurseSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 12);
});

// ── Instance method: compare passwords ───────────────────────────────────────
nurseSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model("Nurse", nurseSchema);
