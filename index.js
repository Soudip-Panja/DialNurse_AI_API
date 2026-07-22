require("./config/env.js");
const { initializeDatabase } = require("./db/db.connect.js");
const { PORT } = require("./config/env.js");
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const nurseAuthRoutes = require("./routes/auth.routes");   // /api/nurse/auth
const patientRoutes = require("./routes/patient.routes");  // /api/patient/auth + /api/patient/records

initializeDatabase();

const app = express();

// ── Global Middleware ─────────────────────────────────────────────────────────
app.use(express.json());
app.use(cors());
app.use(morgan("dev"));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/nurse/auth", nurseAuthRoutes);   // Nurse auth
app.use("/api/patient", patientRoutes);        // Patient auth + medical records

// ── Health Check ──────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({ success: true, message: "DialNurse API is running 🚀" });
});

// ── 404 Handler ───────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found." });
});

app.listen(PORT, () => {
  console.log(`✅ Server is running on port ${PORT}`);
});


