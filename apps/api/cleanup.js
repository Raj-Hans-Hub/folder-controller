import mongoose from 'mongoose';
import dns from 'node:dns';
import { env } from './src/config/env.js';
import logger from './src/config/logger.js';
dns.setServers(['8.8.8.8', '1.1.1.1']);
async function cleanup() {
  await mongoose.connect(env.MONGODB_URI);
  logger.info('Connected');

  const db = mongoose.connection.db;
  
  // Show current state
  const folders = await db.collection('monitoredfolders').find({}).toArray();
  const files = await db.collection('filemetadata').countDocuments();
  
  console.log('');
  console.log('📊 Current state:');
  console.log(`   Folders: ${folders.length}`);
  console.log(`   Files:   ${files}`);
  console.log('');
  
  folders.forEach((f) => {
    console.log(`   - ${f.label}: status=${f.status}, path=${f.path}`);
  });
  console.log('');

  if (process.argv.includes('--force')) {
    console.log('🧹 Deleting all monitored folders and files...');
    
    await db.collection('monitoredfolders').deleteMany({});
    await db.collection('filemetadata').deleteMany({});
    
    console.log('✅ Cleanup complete');
  } else {
    console.log('ℹ️  Run with --force to delete all');
  }

  await mongoose.disconnect();
}

cleanup().catch(console.error);