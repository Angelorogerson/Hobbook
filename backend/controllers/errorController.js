import { z } from 'zod';
import { missingOrInvalid } from '../validation/messages.js';
import { ErrorReport } from '../models/index.js';
import { recordError } from '../services/errorReports.js';

const text = (label, max, min = 0) => {
  let s = z.string(missingOrInvalid(`${label} fehlt`, `${label} ist ungültig`));
  if (min) s = s.min(min, `${label} fehlt`);
  return s.max(max, `${label} ist zu lang`);
};

export const createErrorSchema = z.object({
  message: text('Meldung', 500, 1),
  stack: text('Stack', 4000).optional(),
  path: text('Pfad', 200)
    .refine((p) => p.startsWith('/'), 'Pfad muss mit / beginnen')
    .optional(),
  release: text('Version', 60).optional(),
});

export const listErrorsQuerySchema = z.object({
  status: z.enum(['open', 'resolved'], { error: 'Status ist ungültig' }).optional(),
});

export const updateErrorSchema = z.object({
  resolved: z.boolean(missingOrInvalid('resolved fehlt', 'resolved ist ungültig')),
});

function serialize(e) {
  return {
    _id: e._id.toString(),
    source: e.source,
    message: e.message,
    stack: e.stack || '',
    path: e.path || '',
    userAgent: e.userAgent || '',
    release: e.release || '',
    count: e.count,
    firstSeen: e.firstSeen,
    lastSeen: e.lastSeen,
    resolved: Boolean(e.resolved),
  };
}

/** POST /api/errors: a crash seen in the app. Public, no personal data. */
export const createErrorReport = async (req, res) => {
  const { message, stack, path, release } = req.validated.body;
  await recordError({
    source: 'client',
    message,
    stack: stack || '',
    path: path || '',
    release: release || '',
    userAgent: req.get('user-agent') || '',
  });
  res.status(204).end();
};

/** GET /api/errors?status=open|resolved: admin list, last seen first. */
export const listErrorReports = async (req, res) => {
  const { status } = req.validated.query;
  const filter = status ? { resolved: status === 'resolved' } : {};
  const items = await ErrorReport.find(filter).sort({ lastSeen: -1, _id: -1 }).limit(200).lean();
  res.json({ errors: items.map(serialize) });
};

/** PATCH /api/errors/:id { resolved } */
export const updateErrorReport = async (req, res) => {
  const item = await ErrorReport.findByIdAndUpdate(
    req.params.id,
    { $set: { resolved: req.validated.body.resolved } },
    { returnDocument: 'after' }
  ).lean();
  if (!item) return res.status(404).json({ message: 'Fehlermeldung nicht gefunden' });
  res.json({ error: serialize(item) });
};

/** DELETE /api/errors/:id */
export const deleteErrorReport = async (req, res) => {
  const item = await ErrorReport.findByIdAndDelete(req.params.id).lean();
  if (!item) return res.status(404).json({ message: 'Fehlermeldung nicht gefunden' });
  res.json({ message: 'Fehlermeldung gelöscht' });
};
