import crypto from 'node:crypto';
import zlib from 'node:zlib';
import mongoose from 'mongoose';

// A backup holds email addresses and password hashes, and artifacts of a public
// repository can be downloaded by others. So it is encrypted with a public key:
// whoever makes the backup cannot read it, only the owner of the private key can.
//
// File layout: "HBK1" | key length (2 bytes) | AES key, RSA-OAEP encrypted | IV (12) | tag (16) | AES-256-GCM data

const MAGIC = Buffer.from('HBK1');
const OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' };

/** Keys may be given as PEM or, easier to paste into settings, as one base64 line of the PEM. */
const pem = (key) => (key.includes('-----BEGIN') ? key : Buffer.from(key, 'base64').toString('utf8'));

export function createKeyPair() {
  return crypto.generateKeyPairSync('rsa', {
    modulusLength: 3072,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

export function encrypt(data, publicKey) {
  const key = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const wrapped = crypto.publicEncrypt({ key: pem(publicKey), ...OAEP }, key);
  const length = Buffer.alloc(2);
  length.writeUInt16BE(wrapped.length);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(zlib.gzipSync(data)), cipher.final()]);
  return Buffer.concat([MAGIC, length, wrapped, iv, cipher.getAuthTag(), body]);
}

export function decrypt(file, privateKey) {
  if (!file.subarray(0, 4).equals(MAGIC)) throw new Error('This is not a Hobbook backup file.');
  const keyEnd = 6 + file.readUInt16BE(4);
  const key = crypto.privateDecrypt({ key: pem(privateKey), ...OAEP }, file.subarray(6, keyEnd));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, file.subarray(keyEnd, keyEnd + 12), { authTagLength: 16 });
  decipher.setAuthTag(file.subarray(keyEnd + 12, keyEnd + 28));
  return zlib.gunzipSync(Buffer.concat([decipher.update(file.subarray(keyEnd + 28)), decipher.final()]));
}

/** Every collection as MongoDB Extended JSON, so ObjectIds and dates survive. */
export async function dump(db) {
  const { EJSON } = mongoose.mongo.BSON;
  const collections = {};
  for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
    if (!name.startsWith('system.')) collections[name] = await db.collection(name).find({}).toArray();
  }
  return EJSON.stringify({ createdAt: new Date(), collections }, { relaxed: false });
}

/** Load a dump into an EMPTY database. Indexes are rebuilt by the app when it starts. */
export async function load(db, text) {
  const { collections } = mongoose.mongo.BSON.EJSON.parse(text);
  for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
    if (await db.collection(name).findOne()) throw new Error(`The target database is not empty (${name}). Nothing was changed.`);
  }
  const counts = {};
  for (const [name, docs] of Object.entries(collections)) {
    if (docs.length) await db.collection(name).insertMany(docs);
    counts[name] = docs.length;
  }
  return counts;
}
