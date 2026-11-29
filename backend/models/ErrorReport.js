import mongoose from 'mongoose';

/**
 * A crash seen in the app (browser) or a server error, grouped by a fingerprint
 * so the same problem is one entry with a count. No personal data: no user id,
 * no request body; paths without query strings. Entries expire after 30 days.
 */
const errorReportSchema = new mongoose.Schema(
  {
    source: { type: String, enum: ['client', 'server'], required: true },
    fingerprint: { type: String, required: true },
    message: { type: String, required: true, maxlength: 500 },
    stack: { type: String, maxlength: 4000, default: '' },
    path: { type: String, maxlength: 200, default: '' },
    userAgent: { type: String, maxlength: 300, default: '' },
    release: { type: String, maxlength: 60, default: '' },
    count: { type: Number, default: 1 },
    firstSeen: { type: Date, default: Date.now },
    lastSeen: { type: Date, default: Date.now, expires: 30 * 24 * 3600 },
    resolved: { type: Boolean, default: false },
  },
  { versionKey: false }
);

errorReportSchema.index({ fingerprint: 1 }, { unique: true });
errorReportSchema.index({ resolved: 1, lastSeen: -1 });

export default mongoose.model('ErrorReport', errorReportSchema);
