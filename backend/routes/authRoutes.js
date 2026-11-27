import express from 'express';
import {
  register,
  login,
  getMe,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  requestLoginLink,
  useLoginLink,
} from '../controllers/authController.js';
import protect from '../middleware/auth.js';
import optionalAuth from '../middleware/optionalAuth.js';
import { authLimiter } from '../middleware/rateLimits.js';
import { validate } from '../middleware/validate.js';
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  loginLinkSchema,
  consumeLoginLinkSchema,
} from '../validation/authSchemas.js';

const router = express.Router();

router.post('/register', authLimiter, validate(registerSchema), register);
router.post('/login', authLimiter, validate(loginSchema), login);
router.get('/me', protect, getMe);

// Password reset by email
router.post('/forgot', authLimiter, validate(forgotPasswordSchema), forgotPassword);
router.post('/reset', authLimiter, validate(resetPasswordSchema), resetPassword);

// Email confirmation (soft: nothing is blocked without it)
router.post('/verify', authLimiter, validate(verifyEmailSchema), optionalAuth, verifyEmail);
router.post('/verify/resend', authLimiter, protect, resendVerification);

// Sign-in by email link (accounts without a password, or by choice)
router.post('/link', authLimiter, validate(loginLinkSchema), requestLoginLink);
router.post('/link/consume', authLimiter, validate(consumeLoginLinkSchema), useLoginLink);

export default router;
