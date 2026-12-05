require('dotenv').config();

const app = require('./app');
const connectDB = require('./config/db');

const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, () => {
  console.log(`Appointment Booking API listening on port ${port}.`);

  connectDB().catch((error) => {
    console.error(`MongoDB connection failed: ${error.message}`);
  });
});

async function shutDown() {
  server.close(async () => {
    const mongoose = require('mongoose');
    await mongoose.disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', shutDown);
process.on('SIGTERM', shutDown);
