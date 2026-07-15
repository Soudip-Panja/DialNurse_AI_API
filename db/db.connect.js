const mongoose = require("mongoose");
require("dotenv").config();

const MongoURL = process.env.MONGO_URL;

const initializeDatabase = async () => {
  try {
    await mongoose.connect(MongoURL);
    console.log("Connected to databse.");
  } catch (error) {
    console.log("Databse connection failed!", error);
    process.exit(1);
  }
};

module.exports = { initializeDatabase };
