import { Router } from 'express';
import { register, login, getMe, googleLogin, forgotPassword, resetPassword, verifyEmail, resendVerificationCode, getGoogleConfig } from '../controllers/auth.controller';
import { authenticateToken } from '../middlewares/auth.middleware';
import { authLimiter } from '../middlewares/rateLimit.middleware';

const router = Router();

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.get('/google/config', getGoogleConfig);
router.post('/google', authLimiter, googleLogin);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.post('/verify-email', authLimiter, verifyEmail);
router.post('/resend-verification', authLimiter, resendVerificationCode);
router.get('/me', authenticateToken, getMe);

export default router;
