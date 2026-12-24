/**
 * Create the key pair for encrypted backups.
 *
 *   node scripts/backup-keygen.js <private-key-file>
 *
 * Keep the private key file somewhere safe outside the repository (for example a
 * password manager). Without it no backup can be read. The printed public key is
 * not secret: it goes into the repository variable BACKUP_PUBLIC_KEY.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createKeyPair } from './lib/bundle.js';

const target = process.argv[2];
if (!target) {
  console.error('Usage: node scripts/backup-keygen.js <private-key-file>');
  process.exit(1);
}
const { publicKey, privateKey } = createKeyPair();
// "wx": never overwrite an existing key, older backups would become unreadable.
await fs.writeFile(path.resolve(target), privateKey, { flag: 'wx', mode: 0o600 });
console.log(`Private key written to ${path.resolve(target)}. Keep it safe and never commit it.\n`);
console.log(`BACKUP_PUBLIC_KEY=${Buffer.from(publicKey).toString('base64')}`);
