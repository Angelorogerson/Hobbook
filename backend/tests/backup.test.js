import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { insertEvent, makeUser } from './helpers.js';
import { ConnectEvent } from '../models/index.js';
import { createKeyPair, decrypt, dump, encrypt, load } from '../scripts/lib/bundle.js';

const { publicKey, privateKey } = createKeyPair();

describe('encrypted backup', () => {
  it('restores every document with its types into an empty database, and refuses a filled one', async () => {
    const { user } = await makeUser({ email: 'geheim@hobbook.test' });
    const event = await insertEvent(user);
    const file = encrypt(await dump(mongoose.connection.db), Buffer.from(publicKey).toString('base64'));
    expect(file.includes('geheim@hobbook.test')).toBe(false);

    const target = mongoose.connection.useDb('restore-test').db;
    try {
      const text = decrypt(file, privateKey).toString('utf8');
      expect(await load(target, text)).toMatchObject({ users: 1, connectevents: 1 });
      const restored = await target.collection('connectevents').findOne({ _id: event._id });
      expect(restored).toEqual(await ConnectEvent.collection.findOne({ _id: event._id }));
      expect(restored.startAt).toBeInstanceOf(Date);

      await expect(load(target, text)).rejects.toThrow(/not empty/);
      expect(await target.collection('users').countDocuments()).toBe(1);
    } finally {
      await target.dropDatabase();
    }
  });

  it('cannot be read with another key or after a change', () => {
    const file = encrypt('Inhalt', publicKey);
    expect(() => decrypt(file, createKeyPair().privateKey)).toThrow();
    file[file.length - 1] ^= 1;
    expect(() => decrypt(file, privateKey)).toThrow();
    expect(() => decrypt(Buffer.from('irgendwas anderes'), privateKey)).toThrow(/not a Hobbook backup/);
  });
});
