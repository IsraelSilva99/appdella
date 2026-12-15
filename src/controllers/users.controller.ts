import { clearUserData } from '../services/userDataCleanup.service';
import { Response } from 'express';
import { query, getConnection } from '../../db';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import type { RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';
import { FREE_LIMITS, getSubscriptionState } from '../utils/subscription.js';

export const updateSlug = async (req: AuthRequest, res: Response): Promise<void> => {
    const { slug } = req.body;

    try {
        if (!slug || slug.length < 3) {
            res.status(400).json({ error: 'Slug deve ter no mínimo 3 caracteres' });
            return;
        }
        if (!/^[a-z0-9-]+$/.test(slug)) {
            res.status(400).json({ error: 'Slug inválido. Use apenas letras minúsculas, números e hífens' });
            return;
        }

        const existingUsers = await query(
            'SELECT id FROM users WHERE slug = ? AND id != ?',
            [slug, req.user.id]
        ) as RowDataPacket[];

        if (existingUsers.length > 0) {
            res.status(409).json({ error: 'Este link já está em uso' });
            return;
        }

        await query('UPDATE users SET slug = ? WHERE id = ?', [slug, req.user.id]);
        res.json({ success: true, message: 'Link personalizado atualizado com sucesso', slug });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao atualizar link' });
    }
};

export const updateUser = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const { name, email } = req.body;

    if (parseInt(id) !== req.user.id) {
        res.status(403).json({ error: 'Forbidden' });
        return;
    }

    try {
        if (!name || name.trim().length === 0) {
            res.status(400).json({ error: 'Nome é obrigatório' });
            return;
        }
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            res.status(400).json({ error: 'Email inválido' });
            return;
        }

        const existingUsers = await query(
            'SELECT id FROM users WHERE email = ? AND id != ?',
            [email, id]
        ) as RowDataPacket[];

        if (existingUsers.length > 0) {
            res.status(409).json({ error: 'Email já está em uso' });
            return;
        }

        await query(
            'UPDATE users SET name = ?, email = ? WHERE id = ?',
            [name.trim(), email.trim(), id]
        );

        res.json({ success: true, message: 'Perfil atualizado com sucesso' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao atualizar perfil' });
    }
};

export const updatePassword = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const { currentPassword, newPassword } = req.body;

    if (parseInt(id) !== req.user.id) {
        res.status(403).json({ error: 'Forbidden' });
        return;
    }

    try {
        if (!currentPassword || !newPassword) {
            res.status(400).json({ error: 'Senhas são obrigatórias' });
            return;
        }
        if (newPassword.length < 6) {
            res.status(400).json({ error: 'Nova senha deve ter no mínimo 6 caracteres' });
            return;
        }

        const users = await query('SELECT password, google_id FROM users WHERE id = ?', [id]) as RowDataPacket[];
        const user = users[0];

        if (!user) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        if (user.google_id) {
            res.status(400).json({ error: 'Contas vinculadas ao Google não podem alterar a senha manualmente' });
            return;
        }

        if (!(await bcrypt.compare(currentPassword, user.password))) {
            res.status(401).json({ error: 'Senha atual incorreta' });
            return;
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await query('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, id]);

        res.json({ success: true, message: 'Senha alterada com sucesso' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao alterar senha' });
    }
};

export const updateProfileImage = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const { profile_image_url } = req.body;

    if (parseInt(id) !== req.user.id) {
        res.status(403).json({ error: 'Forbidden' });
        return;
    }

    try {
        if (profile_image_url && profile_image_url.trim().length > 0) {
            const urlPattern = /^https?:\/\/.+$/i;
            if (!urlPattern.test(profile_image_url.trim())) {
                res.status(400).json({ error: 'URL de imagem inválida. Deve começar com http:// ou https://' });
                return;
            }
        }

        const imageUrl = profile_image_url && profile_image_url.trim().length > 0 ? profile_image_url.trim() : null;

        // Buscar imagem anterior para limpeza ANTES de atualizar
        const currentUsers = await query('SELECT profile_image_url FROM users WHERE id = ?', [id]) as RowDataPacket[];
        const oldImage = currentUsers[0]?.profile_image_url;

        await query(
            'UPDATE users SET profile_image_url = ? WHERE id = ?',
            [imageUrl, id]
        );

        // Limpar arquivo antigo se for local e diferente da nova imagem
        if (oldImage && oldImage.startsWith('/uploads/') && oldImage !== imageUrl) {
            const oldPath = path.join(process.cwd(), oldImage);
            if (fs.existsSync(oldPath)) {
                fs.unlink(oldPath, (err) => {
                    if (err) console.error(`[FS] Erro ao deletar imagem de perfil órfã: ${oldPath}`, err);
                });
            }
        }

        res.json({ success: true, message: 'Foto de perfil atualizada com sucesso' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao atualizar foto de perfil' });
    }
};

export const checkSlug = async (req: AuthRequest, res: Response): Promise<void> => {
    const { slug } = req.params;

    try {
        const existingUsers = await query(
            'SELECT id FROM users WHERE slug = ? AND id != ?',
            [slug, req.user.id]
        ) as RowDataPacket[];

        res.json({
            available: existingUsers.length === 0,
            slug
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao verificar slug' });
    }
};

export const getUserStatus = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const userId = req.user.id;

        const userRows = await query('SELECT is_pro, pro_expires_at, is_admin, google_id FROM users WHERE id = ?', [userId]) as any[];
        const user = userRows[0];
        const subscription = getSubscriptionState(user);

        const recipesCount = await query('SELECT COUNT(*) as count FROM recipes WHERE user_id = ?', [userId]) as any[];
        const productionCount = await query('SELECT COUNT(*) as count FROM production_batches WHERE user_id = ?', [userId]) as any[];
        const ingredientsCount = await query('SELECT COUNT(*) as count FROM ingredients WHERE user_id = ?', [userId]) as any[];

        res.json({
            is_pro: subscription.isActive,
            pro_status: subscription.status,
            pro_expires_at: user.pro_expires_at,
            is_admin: !!user.is_admin,
            isGoogle: !!user.google_id,
            usage: {
                recipes: recipesCount[0].count,
                production: productionCount[0].count,
                ingredients: ingredientsCount[0].count
            },
            limits: {
                recipes: subscription.isActive ? 999999 : FREE_LIMITS.recipes,
                production: subscription.isActive ? 999999 : FREE_LIMITS.production,
                ingredients: subscription.isActive ? 999999 : FREE_LIMITS.ingredients
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao buscar status do usuário' });
    }
};

export const completeTour = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        await query('UPDATE users SET has_seen_tour = 1 WHERE id = ?', [req.user.id]);
        res.json({ success: true, message: 'Tour marcado como concluído' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao concluir tour' });
    }
};

export const deleteAccount = async (req: AuthRequest, res: Response): Promise<void> => {
    const { password, confirmationPhrase } = req.body;
    const userId = req.user.id;

    const conn = await getConnection();
let transactionActive = false;
    try {
        // 1. Verificar usuário e tipo de conta
        const userRows = await query('SELECT password, google_id FROM users WHERE id = ?', [userId]) as any[];
        const user = userRows[0];

        if (!user) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        const isGoogleUser = !!user.google_id;

        if (isGoogleUser) {
            // Para usuários Google, exigimos uma frase de confirmação específica
            if (confirmationPhrase !== 'EXCLUIR MINHA CONTA') {
                res.status(400).json({ error: 'Frase de confirmação incorreta' });
                return;
            }
        } else {
            // Para usuários normais, exigimos a senha
            if (!password || !(await bcrypt.compare(password, user.password))) {
                res.status(401).json({ error: 'Senha incorreta' });
                return;
            }
        }

        await conn.beginTransaction();
        transactionActive = true;

        await clearUserData(conn, userId, true);

        // 3. Deletar o usuário por último
        await conn.execute('DELETE FROM users WHERE id = ?', [userId]);

        await conn.commit();
        transactionActive = false;
        res.json({ success: true, message: 'Conta e todos os dados foram apagados permanentemente.' });
    } catch (err) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error('Erro ao deletar conta:', err);
        res.status(500).json({ error: 'Erro ao deletar conta' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};
