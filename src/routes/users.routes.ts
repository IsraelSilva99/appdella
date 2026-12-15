import { Router } from 'express';
import { updateSlug, updateUser, updatePassword, updateProfileImage, checkSlug, getUserStatus, completeTour, deleteAccount } from '../controllers/users.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.get('/status', authenticateToken, getUserStatus);
router.put('/slug', authenticateToken, updateSlug);
router.post('/complete-tour', authenticateToken, completeTour);
router.put('/:id', authenticateToken, updateUser);
router.put('/:id/password', authenticateToken, updatePassword);
router.put('/:id/profile-image', authenticateToken, updateProfileImage);
router.get('/check-slug/:slug', authenticateToken, checkSlug);
router.delete('/delete-account', authenticateToken, deleteAccount);

export default router;
