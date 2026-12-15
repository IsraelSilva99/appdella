import { Router } from 'express';
import { uploadProfileImage, uploadRecipeImage, uploadImage } from '../controllers/upload.controller';
import { authenticateToken } from '../middlewares/auth.middleware';
import { upload } from '../middlewares/upload.middleware';

const router = Router();

router.post('/profile', authenticateToken, upload.single('image'), uploadProfileImage);
router.post('/recipe/:id', authenticateToken, upload.single('image'), uploadRecipeImage);
router.post('/image', authenticateToken, upload.single('image'), uploadImage);

export default router;
