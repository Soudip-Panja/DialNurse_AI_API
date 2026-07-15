require("./config/env.js");
const { initializeDatabase } = require("./db/db.connect.js");
const { PORT } = require("./config/env.js");
const express = require("express");
const cors = require("cors");


initializeDatabase();

const app = express();

app.use(express.json());
app.use(cors());

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
