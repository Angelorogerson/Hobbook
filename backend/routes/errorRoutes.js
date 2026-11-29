import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  createErrorReport,
  createErrorSchema,
  deleteErrorReport,
  listErrorReports,
  listErrorsQuerySchema,
  updateErrorReport,
  updateErrorSchema,
} from '../controllers/errorController.js';
import protect from '../middleware/auth.js';
import isAdmin from '../middleware/isAdmin.js';
import { validate, validateObjectId } from '../middleware/validate.js';

// Same skip rule as the limiters in middleware/rateLimits.js.
const skip = () => process.env.NODE_ENV === 'test' || process.env.DISABLE_RATE_LIMIT === 'true';

// 20 reports per 15 minutes per IP: enough for a real crash, too few to flood the list.
const errorReportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skip,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Zu viele Fehlermeldungen. Bitte versuche es später erneut.' },
});

// Error reports from the app and the moderation view: mounted at /api/errors.
const router = express.Router();

router.post('/', errorReportLimiter, validate(createErrorSchema), createErrorReport);
router.get('/', protect, isAdmin, validate(listErrorsQuerySchema, 'query'), listErrorReports);
router.patch('/:id', validateObjectId(), protect, isAdmin, validate(updateErrorSchema), updateErrorReport);
router.delete('/:id', validateObjectId(), protect, isAdmin, deleteErrorReport);

export default router;
