// Cleanup utility — deletes stale folder records
// Usage: node scripts/cleanup-folders.js <userEmail>

import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import User from '../src/models/User.js';
import MonitoredFolder from '../src/models/MonitoredFolder.js';
import FileMetadata from '../src/models/FileMetadata.js';

async function cleanup(userEmail) {
  await mongoose.connect(env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const user = await User.findOne({ email: userEmail });
  if (!user) {
    console.error('User not found:', userEmail);
    process.exit(1);
  }
  console.log('User:', user.email, '(', user._id.toString(), ')');

  const folders = await MonitoredFolder.find({ ownerId: user._id });
  console.log(`\nFound ${folders.length} folder records:`);
  for (const f of folders) {
    console.log(`  [${f.status}] ${f.path}  (${f.label})`);
  }

  const removed = await MonitoredFolder.deleteMany({ ownerId: user._id });
  console.log(`\n✅ Deleted ${removed.deletedCount} folder records`);

  const files = await FileMetadata.deleteMany({ ownerId: user._id });
  console.log(`✅ Deleted ${files.deletedCount} file records`);

  await mongoose.disconnect();
  console.log('\nDone.');
}

const email = process.argv[2];
if (!email) {
  console.error('Usage: node scripts/cleanup-folders.js <userEmail>');
  process.exit(1);
}

cleanup(email).catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});