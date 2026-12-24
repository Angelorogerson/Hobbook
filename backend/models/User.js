import mongoose from 'mongoose';
import { SPORT_KEYS } from '../config/sports.js';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      // Previous pattern rejected valid TLDs longer than 3 chars (e.g. .online, .test).
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Bitte gib eine gültige E-Mail-Adresse ein'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 8,
      select: false,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    sports: {
      type: [String],
      enum: SPORT_KEYS,
      default: [],
    },
    city: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // Events the user bookmarked ("Gemerkt"). Private: never exposed to others.
    savedEvents: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ConnectEvent' }],
    // Made up for the public demo; deleted once expired (services/demo.js).
    isDemo: { type: Boolean },
    expiresAt: { type: Date },
    // Set at sign-up: the person confirmed they are at least 16 years old.
    ageConfirmedAt: { type: Date },
    // Emails for invites, decisions, reminders and changes (in-app notices always).
    emailNotifications: { type: Boolean, default: true },
    // What to be told about beyond your own games (games are always on):
    // questions = "Fragen & Nachrichten" (comments under events),
    // newEvents = "Neue Events" (search alerts, new members of your Stammspiel).
    // digest = less urgent emails come as one summary per day instead of one by one.
    notifyPrefs: {
      questions: { type: Boolean, default: true },
      newEvents: { type: Boolean, default: true },
      digest: { type: Boolean, default: true },
    },
    // When the last daily summary email went out.
    lastDigestAt: { type: Date },
    // Web push subscriptions (one per browser/device). Private.
    pushSubscriptions: {
      type: [
        {
          _id: false,
          endpoint: { type: String, required: true },
          keys: { p256dh: String, auth: String },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      select: false,
      default: [],
    },

    // ── Account security ──
    // Set whenever the password changes; sessions issued before it are no longer valid.
    passwordChangedAt: { type: Date },
    // Raised to end all sessions at once: tokens carry the version they were issued for.
    sessionVersion: { type: Number, default: 0 },
    // Password reset by email: only a hash of the one-time token is stored.
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    // Email confirmation: null/undefined = not confirmed yet.
    emailVerifiedAt: { type: Date },
    emailVerifyTokenHash: { type: String, select: false },
    emailVerifyExpires: { type: Date, select: false },
    // Sign-in by email link: one-time token (hash only), valid for a few minutes.
    loginTokenHash: { type: String, select: false },
    loginTokenExpires: { type: Date, select: false },
    // false for accounts created by joining with name and email only: they sign in
    // by email link until the person sets a password.
    passwordSet: { type: Boolean, default: true },

    // Secret part of the personal calendar feed address (.ics). Replaced to revoke old links.
    calendarKey: { type: String, select: false },

    // Search alerts ("Sag mir Bescheid"): told when a new public event appears
    // in this city (and sport, when set). At most 5 per person.
    alerts: {
      type: [
        {
          city: { type: String, trim: true, required: true, maxlength: 100 },
          cityKey: { type: String, required: true },
          sport: { type: String, enum: [...SPORT_KEYS, null], default: null },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

userSchema.index({ 'alerts.cityKey': 1 });
userSchema.index({ isDemo: 1, expiresAt: 1 }, { sparse: true });

// bcrypt is slow on purpose. Tests create hundreds of accounts and use the fastest setting.
const HASH_ROUNDS = process.env.NODE_ENV === 'test' ? 4 : 12;

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  // One second back, so a session issued right after the change stays valid
  // (JWT "issued at" has whole-second precision).
  if (!this.isNew) this.passwordChangedAt = new Date(Date.now() - 1000);
  this.password = await bcrypt.hash(this.password, HASH_ROUNDS);
});

// Method to compare passwords
userSchema.methods.comparePassword = async function (inputPassword) {
  return await bcrypt.compare(inputPassword, this.password);
};

export default mongoose.model('User', userSchema);
