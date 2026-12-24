/**
 * Load an encrypted backup into an EMPTY database.
 *
 *   RESTORE_URI="mongodb+srv://…/new-database" node scripts/restore.js <backup.hbk> <private-key-file>
 *
 * Uses RESTORE_URI on purpose, not MONGODB_URI, and stops when the target holds data.
 */
import fs from 'node:fs/promises';
import mongoose from 'mongoose';
import { decrypt, load } from './lib/bundle.js';

const [backupFile, keyFile] = process.argv.slice(2);
if (!backupFile || !keyFile || !process.env.RESTORE_URI) {
  console.error('Usage: RESTORE_URI=<empty database> node scripts/restore.js <backup.hbk> <private-key-file>');
  process.exit(1);
}

const text = decrypt(await fs.readFile(backupFile), await fs.readFile(keyFile, 'utf8')).toString('utf8');
await mongoose.connect(process.env.RESTORE_URI);
try {
  for (const [name, n] of Object.entries(await load(mongoose.connection.db, text))) console.log(`${name}: ${n} documents`);
} finally {
  await mongoose.disconnect();
}
