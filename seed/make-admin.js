/*
 * Promotes an existing account to administrator.
 *
 * Admin accounts are never created through public registration. Sign up
 * normally, then run:
 *   npm run make-admin -- owner@example.com
 */
require("dotenv").config();
const { connectDB, closeDB, isDBReady } = require("../config/db");
const User = require("../models/User");

async function run() {
  const email = String(process.argv[2] || "")
    .trim()
    .toLowerCase();

  if (!email) {
    console.error("Usage: npm run make-admin -- owner@example.com");
    process.exitCode = 1;
    return;
  }

  await connectDB();
  if (!isDBReady()) {
    console.error("Cannot update the account: MongoDB is not connected.");
    process.exitCode = 1;
    return;
  }

  const user = await User.findOneAndUpdate(
    { email },
    { $set: { role: "admin", isBlocked: false } },
    { returnDocument: "after" },
  );

  if (!user) {
    console.error(`No account found for ${email}. Sign up first, then run again.`);
    process.exitCode = 1;
    return;
  }

  console.log(`${user.email} is now an administrator.`);
}

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDB();
  });
