import { Response } from 'express';
import pool from '../../db';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import type { RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';
import crypto from 'crypto';

export const uploadProfileImage = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (!req.file) {
            res.status(400).json({ error: 'Nenhum arquivo enviado' });
            return;
        }

        const userId = req.user.id;
        const uniqueSuffix = Date.now() + '-' + crypto.randomBytes(8).toString('hex');
        const filename = `${uniqueSuffix}.webp`;
        const imageUrl = `/uploads/${filename}`;
        const uploadPath = path.join(process.cwd(), 'uploads', filename);

        // Processamento seguro com 'sharp':
        // 1. Converte para webp (sanitização implícita)
        // 2. Remove metadados (GPS, Exif, etc)
        // 3. Otimiza qualidade
        await sharp(req.file.buffer)
            .webp({ quality: 80 })
            .toFile(uploadPath);

        // Buscar imagem anterior para limpeza
        const [users] = await pool.execute<RowDataPacket[]>(
            'SELECT profile_image_url FROM users WHERE id = ?',
            [userId]
        );
        const oldImage = users[0]?.profile_image_url;

        await pool.execute(
            'UPDATE users SET profile_image_url = ? WHERE id = ?',
            [imageUrl, userId]
        );

        // Limpar arquivo antigo se for local
        if (oldImage && oldImage.startsWith('/uploads/')) {
            const oldPath = path.join(process.cwd(), oldImage);
            if (fs.existsSync(oldPath)) {
                fs.unlink(oldPath, (err) => {
                    if (err) console.error(`[FS] Erro ao deletar imagem antiga: ${oldPath}`, err);
                });
            }
        }

        res.json({ imageUrl });
    } catch (error) {
        console.error('Profile upload error:', error);
        res.status(500).json({ error: 'Erro ao fazer upload da imagem' });
    }
};

export const uploadRecipeImage = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (!req.file) {
            res.status(400).json({ error: 'Nenhum arquivo enviado' });
            return;
        }

        const userId = req.user.id;
        const recipeId = req.params.id;
        const uniqueSuffix = Date.now() + '-' + crypto.randomBytes(8).toString('hex');
        const filename = `${uniqueSuffix}.webp`;
        const imageUrl = `/uploads/${filename}`;
        const uploadPath = path.join(process.cwd(), 'uploads', filename);

        const [recipes] = await pool.execute<RowDataPacket[]>(
            'SELECT id, image_url FROM recipes WHERE id = ? AND user_id = ?',
            [recipeId, userId]
        );

        if (recipes.length === 0) {
            res.status(404).json({ error: 'Receita não encontrada' });
            return;
        }

        await sharp(req.file.buffer)
            .webp({ quality: 80 })
            .toFile(uploadPath);

        const oldImage = recipes[0]?.image_url;

        await pool.execute(
            'UPDATE recipes SET image_url = ? WHERE id = ?',
            [imageUrl, recipeId]
        );

        // Limpar arquivo antigo se for local
        if (oldImage && oldImage.startsWith('/uploads/')) {
            const oldPath = path.join(process.cwd(), oldImage);
            if (fs.existsSync(oldPath)) {
                fs.unlink(oldPath, (err) => {
                    if (err) console.error(`[FS] Erro ao deletar imagem antiga da receita: ${oldPath}`, err);
                });
            }
        }

        res.json({ imageUrl });
    } catch (error) {
        console.error('Recipe upload error:', error);
        res.status(500).json({ error: 'Erro ao fazer upload da imagem' });
    }
};

export const uploadImage = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (!req.file) {
            res.status(400).json({ error: 'Nenhum arquivo enviado' });
            return;
        }

        const uniqueSuffix = Date.now() + '-' + crypto.randomBytes(8).toString('hex');
        const filename = `${uniqueSuffix}.webp`;
        const imageUrl = `/uploads/${filename}`;
        const uploadPath = path.join(process.cwd(), 'uploads', filename);

        await sharp(req.file.buffer)
            .webp({ quality: 80 })
            .toFile(uploadPath);

        res.json({ imageUrl });
    } catch (error) {
        console.error('Generic upload error:', error);
        res.status(500).json({ error: 'Erro ao fazer upload da imagem' });
    }
};
