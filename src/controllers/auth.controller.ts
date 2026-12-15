import { Request, Response } from 'express';
import pool, { query } from '../../db';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import * as validation from '../utils/validation.js';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';

import { OAuth2Client } from 'google-auth-library';
import crypto from 'crypto';
import * as mailService from '../services/mail.service';
import { verifyTurnstileToken } from '../utils/turnstile';
import { getSubscriptionState } from '../utils/subscription.js';

type SubscriptionLikeUser = {
    is_pro?: boolean | number | null;
    pro_expires_at?: string | Date | null;
};

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
    throw new Error('FATAL ERROR: JWT_SECRET is not defined in environment variables.');
}
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

export const register = async (req: Request, res: Response): Promise<void> => {
    // ... (rest of registration logic)
    const errors = validation.validateUserRegistration(req.body);
    if (errors.length > 0) {
        res.status(400).json({ error: 'Validation failed', details: errors });
        return;
    }

    const { name, password, turnstileToken } = req.body;
    const email = req.body.email?.trim();

    // Verificar Turnstile
    const isHuman = await verifyTurnstileToken(turnstileToken);
    if (!isHuman) {
        res.status(400).json({ error: 'Falha na verificação de segurança (CAPTCHA). Tente novamente.' });
        return;
    }

    try {
        // Verificar se já existe um usuário com este email
        const existingUsers = await query('SELECT id, name, is_verified FROM users WHERE email = ?', [email]) as RowDataPacket[];
        const existingUser = existingUsers[0];

        if (existingUser) {
            if (existingUser.is_verified) {
                // Conta já existe e está verificada
                res.status(409).json({ error: 'Email already exists' });
                return;
            }

            // Conta existe mas não foi verificada: reenviar o código
            const verificationCode = crypto.randomInt(100000, 1000000).toString();
            await query(
                'UPDATE users SET verification_code = ?, verification_code_expires = DATE_ADD(NOW(), INTERVAL 10 MINUTE) WHERE id = ?',
                [verificationCode, existingUser.id]
            );
            mailService.sendVerificationCodeEmail(email, existingUser.name, verificationCode).catch(console.error);

            res.json({
                message: 'Código de verificação reenviado!',
                email,
                unverified: true
            });
            return;
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const emailSlug = email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '-');
        const timestamp = Date.now().toString(36);
        const slug = `${emailSlug}-${timestamp}`;

        // Gerar código de 6 dígitos
        const verificationCode = crypto.randomInt(100000, 1000000).toString();

        await query(
            'INSERT INTO users (name, email, password, slug, is_verified, verification_code, verification_code_expires) VALUES (?, ?, ?, ?, 0, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE))',
            [name, email, hashedPassword, slug, verificationCode]
        ) as ResultSetHeader;

        // Enviar código de verificação
        mailService.sendVerificationCodeEmail(email, name, verificationCode).catch(console.error);

        res.json({
            message: 'Código de verificação enviado!',
            email,
            unverified: true
        });
    } catch (err: any) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const login = async (req: Request, res: Response): Promise<void> => {
    const { password, turnstileToken } = req.body;
    const email = req.body.email?.trim();

    // Verificar Turnstile
    const isHuman = await verifyTurnstileToken(turnstileToken);
    if (!isHuman) {
        res.status(400).json({ error: 'Falha na verificação de segurança (CAPTCHA). Tente novamente.' });
        return;
    }

    try {
        const users = await query('SELECT * FROM users WHERE email = ?', [email]) as RowDataPacket[];
        const user = users[0];
        const subscription = getSubscriptionState(user as SubscriptionLikeUser);

        if (!user || !(await bcrypt.compare(password, user.password))) {
            res.status(401).json({ error: 'Invalid credentials' });
            return;
        }

        if (user.is_active === 0) {
            res.status(403).json({ error: 'Sua conta foi desativada. Entre em contato com o suporte.' });
            return;
        }

        if (user.is_active === 0) {
            res.status(403).json({ error: 'Sua conta foi desativada. Entre em contato com o suporte.' });
            return;
        }

        if (!user.is_verified) {
            res.status(403).json({
                error: 'Sua conta ainda não foi verificada.',
                unverified: true,
                email: user.email
            });
            return;
        }

        const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '30d' });
        res.json({
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                slug: user.slug,
                profile_image_url: user.profile_image_url,
                is_pro: subscription.isActive,
                pro_status: subscription.status,
                pro_expires_at: user.pro_expires_at,
                is_admin: !!user.is_admin,
                has_seen_tour: !!user.has_seen_tour,
                is_google: !!user.google_id
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const googleLogin = async (req: Request, res: Response): Promise<void> => {
    const { credential } = req.body;

    try {
        const ticket = await googleClient.verifyIdToken({
            idToken: credential,
            audience: GOOGLE_CLIENT_ID,
        });

        const payload = ticket.getPayload();
        if (!payload || !payload.email) {
            res.status(400).json({ error: 'Invalid Google token' });
            return;
        }

        const { email, name, picture, sub: googleId } = payload;

        // Verificar se o usuário já existe
        const users = await query('SELECT * FROM users WHERE email = ?', [email]) as RowDataPacket[];
        let user = users[0];

        if (user && user.is_active === 0) {
            res.status(403).json({ error: 'Sua conta foi desativada. Entre em contato com o suporte.' });
            return;
        }

        if (!user) {
            // Criar novo usuário
            const emailSlug = email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '-');
            const timestamp = Date.now().toString(36);
            const slug = `${emailSlug}-${timestamp}`;
            const randomPass = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);

            const result = await query(
                'INSERT INTO users (name, email, password, slug, profile_image_url, google_id) VALUES (?, ?, ?, ?, ?, ?)',
                [name, email, randomPass, slug, picture, googleId]
            ) as ResultSetHeader;

            user = { id: result.insertId, name, email, slug, profile_image_url: picture, google_id: googleId } as any;

            // Enviar email de boas-vindas para novos usuários Google
            mailService.sendWelcomeEmail(email, name).catch(console.error);
        } else {
            // Criar uma cópia para garantir mutabilidade total
            user = { ...user } as any;

            // Sincronizar dados do Google se houver mudanças (nome, foto ou se o google_id ainda não estiver salvo)
            if (user.name !== name || user.profile_image_url !== picture || user.google_id !== googleId) {
                await query(
                    'UPDATE users SET name = ?, profile_image_url = ?, google_id = ? WHERE id = ?',
                    [name, picture, googleId, user.id]
                );
                // Atualizar o objeto user local para retornar os dados novos no JSON
                user.name = name;
                user.profile_image_url = picture;
                user.google_id = googleId;
            }
        }

        const subscription = getSubscriptionState(user as SubscriptionLikeUser);

        const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '30d' });
        res.json({
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                profile_image_url: user.profile_image_url,
                is_pro: subscription.isActive,
                pro_status: subscription.status,
                pro_expires_at: user.pro_expires_at,
                is_admin: !!user.is_admin,
                is_verified: true,
                has_seen_tour: !!user.has_seen_tour,
                is_google: true
            }
        });
    } catch (err) {
        console.error('Google login error:', err);
        res.status(500).json({ error: 'Internal server error during Google login' });
    }
};

export const getMe = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const users = await query('SELECT id, name, email, slug, profile_image_url, is_pro, is_admin, pro_expires_at, has_seen_tour, google_id, is_active FROM users WHERE id = ?', [req.user.id]) as RowDataPacket[];
        const user = users[0];
        if (!user) {
            res.sendStatus(404);
            return;
        }
        
        if (user.is_active === 0) {
            res.status(403).json({ error: 'Sua conta foi desativada.' });
            return;
        }

        const subscription = getSubscriptionState(user as SubscriptionLikeUser);

        res.json({
            ...user,
            is_pro: subscription.isActive,
            pro_status: subscription.status,
            is_google: !!user.google_id
        });
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
    const email = req.body.email?.trim();

    try {
        const users = await query(
            'SELECT id, name, google_id, TIMESTAMPDIFF(SECOND, DATE_SUB(reset_token_expires, INTERVAL 10 MINUTE), NOW()) as seconds_since_last_sent FROM users WHERE email = ?', 
            [email]
        ) as RowDataPacket[];
        const user = users[0];

        if (!user) {
            res.json({ message: 'Se este email estiver cadastrado, um link de recuperação será enviado.' });
            return;
        }

        if (user.google_id) {
            res.status(400).json({ error: 'Esta conta é vinculada ao Google. Por favor, utilize o botão "Entrar com Google".' });
            return;
        }

        if (user.seconds_since_last_sent !== null && user.seconds_since_last_sent >= 0 && user.seconds_since_last_sent < 60) {
            res.status(429).json({ error: `Aguarde ${60 - user.seconds_since_last_sent} segundos antes de solicitar um novo link.` });
            return;
        }

        const resetToken = crypto.randomBytes(32).toString('hex');

        await query(
            'UPDATE users SET reset_token = ?, reset_token_expires = DATE_ADD(NOW(), INTERVAL 10 MINUTE) WHERE id = ?',
            [resetToken, user.id]
        );

        const appUrl = process.env.APP_URL || (() => {
            const protocol = req.headers['x-forwarded-proto'] || req.protocol;
            return `${protocol}://${req.get('host')}`;
        })();
        await mailService.sendPasswordResetEmail(email, resetToken, appUrl);

        res.json({ message: 'Se este email estiver cadastrado, um link de recuperação será enviado.' });
    } catch (err) {
        console.error('Forgot password error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const resetPassword = async (req: Request, res: Response): Promise<void> => {
    const { token, password } = req.body;

    if (!password || password.length < 6) {
        res.status(400).json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' });
        return;
    }

    try {
        const users = await query(
            'SELECT id FROM users WHERE reset_token = ? AND reset_token_expires > NOW()',
            [token]
        ) as RowDataPacket[];
        const user = users[0];

        if (!user) {
            res.status(400).json({ error: 'Token inválido ou expirado.' });
            return;
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await query(
            'UPDATE users SET password = ?, reset_token = NULL, reset_token_expires = NULL WHERE id = ?',
            [hashedPassword, user.id]
        );

        res.json({ message: 'Senha atualizada com sucesso!' });
    } catch (err) {
        console.error('Reset password error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const verifyEmail = async (req: Request, res: Response): Promise<void> => {
    const { code } = req.body;
    const email = req.body.email?.trim();

    try {
        const allUsersWithEmail = await query('SELECT id, verification_code, verification_code_expires FROM users WHERE email = ?', [email]) as RowDataPacket[];
        if (allUsersWithEmail.length === 0) {
            res.status(400).json({ error: 'Usuário não encontrado.' });
            return;
        }

        const userInDb = allUsersWithEmail[0];

        const users = await query(
            'SELECT * FROM users WHERE email = ? AND verification_code = ? AND verification_code_expires > NOW()',
            [email, code]
        ) as RowDataPacket[];
        const user = users[0];

        if (!user) {
            if (userInDb.verification_code !== code) {
                res.status(400).json({ error: 'Código inválido.' });
            } else {
                res.status(400).json({ error: 'O código expirou. Solicite um novo.' });
            }
            return;
        }

        await query(
            'UPDATE users SET is_verified = 1, verification_code = NULL, verification_code_expires = NULL WHERE id = ?',
            [user.id]
        );

        // Enviar email de boas-vindas após verificação
        mailService.sendWelcomeEmail(email, user.name).catch(console.error);

        const subscription = getSubscriptionState(user as SubscriptionLikeUser);
        
        // Gerar token de acesso
        const token = jwt.sign({ id: user.id, email }, JWT_SECRET, { expiresIn: '30d' });

        res.json({
            message: 'Email verificado com sucesso!',
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                slug: user.slug,
                profile_image_url: user.profile_image_url,
                is_pro: subscription.isActive,
                pro_status: subscription.status,
                pro_expires_at: user.pro_expires_at,
                is_admin: !!user.is_admin,
                has_seen_tour: !!user.has_seen_tour,
                is_google: !!user.google_id,
                is_verified: true
            }
        });
    } catch (err) {
        console.error('Verify email error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const resendVerificationCode = async (req: Request, res: Response): Promise<void> => {
    const email = req.body.email?.trim();

    try {
        const users = await query(
            'SELECT id, name, is_verified, TIMESTAMPDIFF(SECOND, DATE_SUB(verification_code_expires, INTERVAL 10 MINUTE), NOW()) as seconds_since_last_sent FROM users WHERE email = ?', 
            [email]
        ) as RowDataPacket[];
        const user = users[0];

        if (!user) {
            res.status(404).json({ error: 'Usuário não encontrado.' });
            return;
        }

        if (user.is_verified) {
            res.status(400).json({ error: 'Este email já está verificado.' });
            return;
        }

        if (user.seconds_since_last_sent !== null && user.seconds_since_last_sent >= 0 && user.seconds_since_last_sent < 60) {
            res.status(429).json({ error: `Aguarde ${60 - user.seconds_since_last_sent} segundos antes de solicitar um novo código.` });
            return;
        }

        const verificationCode = crypto.randomInt(100000, 1000000).toString();

        await query(
            'UPDATE users SET verification_code = ?, verification_code_expires = DATE_ADD(NOW(), INTERVAL 10 MINUTE) WHERE id = ?',
            [verificationCode, user.id]
        );

        await mailService.sendVerificationCodeEmail(email, user.name, verificationCode);

        res.json({ message: 'Novo código enviado com sucesso!' });
    } catch (err) {
        console.error('Resend verification error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getGoogleConfig = async (req: Request, res: Response): Promise<void> => {
    res.json({ clientId: GOOGLE_CLIENT_ID });
};
