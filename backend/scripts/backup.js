/**
 * Encrypted export of the whole database into one file.
 *
 *   node scripts/backup.js [output-file]     (default: data_dump/<timestamp>.hbk)
 *
 * Needs MONGODB_URI and BACKUP_PUBLIC_KEY (from scripts/backup-keygen.js), from
 * the environment or backend/.env. Never writes unencrypted data to disk.
 * Read it back with scripts/restore.js.
 */
import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { dump, encrypt } from './lib/bundle.js';

for (const name of ['MONGODB_URI', 'BACKUP_PUBLIC_KEY']) {
  if (!process.env[name]) {
    console.error(`${name} is not set.`);
    process.exit(1);
  }
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const file = path.resolve(process.argv[2] || path.join('data_dump', `${stamp}.hbk`));

await mongoose.connect(process.env.MONGODB_URI);
try {
  const data = encrypt(await dump(mongoose.connection.db), process.env.BACKUP_PUBLIC_KEY);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, data);
  console.log(`Encrypted backup written to ${file} (${Math.ceil(data.length / 1024)} KB).`);
} finally {
  await mongoose.disconnect();
}
