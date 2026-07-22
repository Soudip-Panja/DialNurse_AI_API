const MedicalRecord = require("../models/medicalRecord.model");

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Get ALL medical records for the logged-in patient
// @route   GET /api/patient/records
// @access  Private — patient JWT only
// ═══════════════════════════════════════════════════════════════════════════════
const getMyRecords = async (req, res) => {
  try {
    // req.user.id is the patient's ID — patients can ONLY see their own records
    const records = await MedicalRecord.find({ patientId: req.user.id })
      .populate("attendedBy", "name specialization hospital")
      .sort({ visitDate: -1 }); // newest first

    res.status(200).json({
      success: true,
      count: records.length,
      records,
    });
  } catch (error) {
    console.error("getMyRecords error:", error);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Get a single medical record by ID (patient can only access their own)
// @route   GET /api/patient/records/:id
// @access  Private — patient JWT only
// ═══════════════════════════════════════════════════════════════════════════════
const getRecordById = async (req, res) => {
  try {
    const record = await MedicalRecord.findOne({
      _id: req.params.id,
      patientId: req.user.id, // enforce ownership
    }).populate("attendedBy", "name specialization hospital");

    if (!record) {
      return res.status(404).json({ success: false, message: "Medical record not found." });
    }

    res.status(200).json({ success: true, record });
  } catch (error) {
    console.error("getRecordById error:", error);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Add a new medical record for the logged-in patient
// @route   POST /api/patient/records
// @access  Private — patient JWT only
// ═══════════════════════════════════════════════════════════════════════════════
const addRecord = async (req, res) => {
  try {
    const {
      vitals,
      diagnoses,
      medications,
      allergies,
      visitDate,
      visitType,
      chiefComplaint,
      notes,
      attendedBy,
    } = req.body;

    const record = await MedicalRecord.create({
      patientId: req.user.id, // always comes from JWT, never from body
      vitals,
      diagnoses,
      medications,
      allergies,
      visitDate,
      visitType,
      chiefComplaint,
      notes,
      attendedBy,
    });

    res.status(201).json({ success: true, record });
  } catch (error) {
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(". ") });
    }
    console.error("addRecord error:", error);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Update a medical record (patient can only update their own)
// @route   PUT /api/patient/records/:id
// @access  Private — patient JWT only
// ═══════════════════════════════════════════════════════════════════════════════
const updateRecord = async (req, res) => {
  try {
    const record = await MedicalRecord.findOneAndUpdate(
      { _id: req.params.id, patientId: req.user.id }, // ownership check
      req.body,
      { new: true, runValidators: true }
    );

    if (!record) {
      return res.status(404).json({ success: false, message: "Medical record not found." });
    }

    res.status(200).json({ success: true, record });
  } catch (error) {
    console.error("updateRecord error:", error);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// @desc    Delete a medical record (patient can only delete their own)
// @route   DELETE /api/patient/records/:id
// @access  Private — patient JWT only
// ═══════════════════════════════════════════════════════════════════════════════
const deleteRecord = async (req, res) => {
  try {
    const record = await MedicalRecord.findOneAndDelete({
      _id: req.params.id,
      patientId: req.user.id, // ownership check
    });

    if (!record) {
      return res.status(404).json({ success: false, message: "Medical record not found." });
    }

    res.status(200).json({ success: true, message: "Medical record deleted successfully." });
  } catch (error) {
    console.error("deleteRecord error:", error);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

module.exports = { getMyRecords, getRecordById, addRecord, updateRecord, deleteRecord };
