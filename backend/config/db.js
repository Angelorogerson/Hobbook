import mongoose from 'mongoose';

/** Connect to MongoDB. Throws when that is not possible. */
export async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) throw new Error('MONGODB_URI is not defined in environment variables');
  mongoose.connection.on('error', (err) => console.error('[db] error:', err.message));
  mongoose.connection.on('disconnected', () => console.warn('[db] disconnected'));
  mongoose.connection.on('reconnected', () => console.log('[db] reconnected'));
  await mongoose.connect(uri, { retryWrites: true, w: 'majority', serverSelectionTimeoutMS: 5000, socketTimeoutMS: 45000 });
  console.log('[db] connected');
}

export const closeDB = () => mongoose.disconnect();
