const mongoose = require("mongoose");

const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || "saloone";

let connected = false;
let connecting = null;

/**
 * Connects Mongoose to the shared SalonBook database.
 *
 * Better Auth (inside the Next.js app) owns the `users`, `sessions`,
 * `accounts`, `verifications` and `jwks` collections in the same database.
 * The Express API reads `users` for role/blocked checks and owns the
 * `services`, `appointments` and `transactions` collections.
 */
async function connectDB() {
  if (!MONGODB_URI) {
    console.warn("MONGODB_URI is not set. Database-backed routes will fail.");
    return null;
  }

  if (connected) return mongoose.connection;
  if (connecting) return connecting;

  connecting = (async () => {
    try {
      mongoose.set("strictQuery", true);
      await mongoose.connect(MONGODB_URI, {
        dbName: DB_NAME,
        serverSelectionTimeoutMS: 10000,
      });
      connected = true;
      console.log(`MongoDB connected: ${DB_NAME}`);
      return mongoose.connection;
    } catch (error) {
      connected = false;
      console.error(`MongoDB connection failed: ${error.message}`);
      console.error("The API will keep running, but database routes will return 503.");
      return null;
    } finally {
      connecting = null;
    }
  })();

  return connecting;
}

function isDBReady() {
  return connected && mongoose.connection.readyState === 1;
}

async function closeDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
  connected = false;
}

module.exports = { connectDB, closeDB, isDBReady, DB_NAME };
