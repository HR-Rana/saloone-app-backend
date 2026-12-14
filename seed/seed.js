/* Seeds the starter service catalogue. Safe to run more than once. */
require("dotenv").config();
const { connectDB, closeDB, isDBReady } = require("../config/db");
const Service = require("../models/Service");
const seedServices = require("../data/services");

async function run() {
  await connectDB();
  if (!isDBReady()) {
    console.error("Cannot seed: MongoDB is not connected.");
    process.exitCode = 1;
    return;
  }

  let created = 0;
  let updated = 0;

  for (const service of seedServices) {
    const existing = await Service.findOne({ serviceName: service.serviceName });
    if (existing) {
      await Service.updateOne(
        { _id: existing._id },
        {
          $set: {
            category: service.category,
            description: service.description,
            price: service.price,
            duration: service.duration,
            image: service.image,
            status: service.status,
          },
        },
      );
      updated += 1;
    } else {
      await Service.create(service);
      created += 1;
    }
  }

  console.log(`Seed complete: ${created} created, ${updated} updated.`);
}

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDB();
  });
