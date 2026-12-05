require('dotenv').config();

const bcrypt = require('bcrypt');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const Slot = require('../src/models/Slot');
const mongoose = require('mongoose');

const providersToSeed = [
  { name: 'Dr. Alex Morgan', email: 'alex.morgan@example.com' },
  { name: 'Dr. Jamie Chen', email: 'jamie.chen@example.com' },
  { name: 'Dr. Taylor Rivera', email: 'taylor.rivera@example.com' }
];

async function seed() {
  const seedPassword = process.env.SEED_PROVIDER_PASSWORD;
  if (!seedPassword || Buffer.byteLength(seedPassword, 'utf8') < 8 || Buffer.byteLength(seedPassword, 'utf8') > 72) {
    throw new Error('Set SEED_PROVIDER_PASSWORD to a value between 8 and 72 UTF-8 bytes in .env.');
  }

  const passwordHash = await bcrypt.hash(seedPassword, 12);
  await connectDB();

  for (const providerData of providersToSeed) {
    const provider = await User.findOneAndUpdate(
      { email: providerData.email },
      {
        $set: { name: providerData.name, role: 'provider' },
        $setOnInsert: { email: providerData.email, passwordHash }
      },
      { new: true, upsert: true, runValidators: true }
    );

    await User.updateOne(
      { _id: provider._id, passwordHash: { $exists: false } },
      { $set: { passwordHash } }
    );

    for (let dayOffset = 1; dayOffset <= 7; dayOffset += 1) {
      for (const hour of [9, 10, 11]) {
        const startTime = new Date();
        startTime.setUTCDate(startTime.getUTCDate() + dayOffset);
        startTime.setUTCHours(hour, 0, 0, 0);

        const endTime = new Date(startTime);
        endTime.setUTCHours(endTime.getUTCHours() + 1);

        await Slot.updateOne(
          { provider: provider._id, startTime, endTime },
          { $setOnInsert: { provider: provider._id, startTime, endTime } },
          { upsert: true, runValidators: true }
        );
      }
    }
  }

  console.log('Seed complete: 3 providers and 63 future slots are available.');
}

seed()
  .catch((error) => {
    console.error(`Seed failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
