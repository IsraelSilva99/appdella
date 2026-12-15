import { Request, Response } from 'express';
import { validateStoreSettings } from '../utils/settingsValidation';
import pool from '../../db';
import type { RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';
import axios from 'axios';
import { encrypt } from '../utils/crypto';
import crypto from 'crypto';

export const getStoreSettingsPublic = async (req: Request, res: Response): Promise<void> => {
    try {
        const { userSlug } = req.params;

        const [users] = await pool.execute<RowDataPacket[]>(
            'SELECT id FROM users WHERE slug = ?',
            [userSlug]
        );

        let userId: number | null = users.length > 0 ? users[0].id : null;

        if (!userId) {
            const [menus] = await pool.execute<RowDataPacket[]>(
                'SELECT user_id FROM menus WHERE slug = ? AND is_active = 1 LIMIT 1',
                [userSlug]
            );

            if (menus.length > 0) {
                userId = menus[0].user_id;
            }
        }

        if (!userId) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        const [settings] = await pool.execute<RowDataPacket[]>(
            `SELECT loja_online, mensagem_offline, mostrar_aviso, titulo_aviso, texto_aviso,
                horario_abertura, horario_fechamento, dias_funcionamento, endereco_completo,
                cidade, estado, cep, whatsapp, instagram, imagem_capa, imagem_perfil,
                descricao_loja, titulo_loja, cor_tema, fonte, aceita_dinheiro, aceita_debito,
                aceita_credito, aceita_pix, aceita_vale, tempo_preparo_min, tempo_preparo_max,
                mp_public_key, (COALESCE(mp_access_token, '') <> '' AND COALESCE(mp_user_id, '') <> '') AS mp_configured
            FROM store_settings WHERE user_id = ?`,
            [userId]
        );

        if (settings.length === 0) {
            res.json({
                loja_online: true, horario_abertura: '08:00', horario_fechamento: '18:00',
                dias_funcionamento: 'Segunda a Sexta', aceita_dinheiro: true,
                aceita_debito: true, aceita_credito: true, aceita_pix: true,
                aceita_vale: false, tempo_preparo_min: 30, tempo_preparo_max: 45
            });
            return;
        }

        res.json(settings[0]);
    } catch (error) {
        console.error('Get store settings error:', error);
        res.status(500).json({ error: 'Failed to fetch store settings' });
    }
};

export const getStoreSettings = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const userId = req.user.id;

        const [settings] = await pool.execute<RowDataPacket[]>(
            `SELECT ss.*, u.telegram_token 
             FROM store_settings ss 
             JOIN users u ON ss.user_id = u.id 
             WHERE ss.user_id = ?`,
            [userId]
        );

        if (settings.length === 0) {
            await pool.execute(`INSERT INTO store_settings (user_id) VALUES (?)`, [userId]);

            const [newSettings] = await pool.execute<RowDataPacket[]>(
                `SELECT ss.*, u.telegram_token 
                 FROM store_settings ss 
                 JOIN users u ON ss.user_id = u.id 
                 WHERE ss.user_id = ?`,
                [userId]
            );



            const { mp_access_token: _omit, ...safeSettings } = newSettings[0];
            res.json({ ...safeSettings, mp_configured: Boolean(newSettings[0].mp_access_token && newSettings[0].mp_user_id) });
            return;
        }



        // Gerar token telegram se não existir
        if (!settings[0].telegram_token && !settings[0].telegram_authorized) {
            const newToken = crypto.randomBytes(32).toString('hex');
            await pool.execute('UPDATE users SET telegram_token = ? WHERE id = ?', [newToken, userId]);
            settings[0].telegram_token = newToken;
        }

        // Nunca expor o token ao frontend (mesmo criptografado)
        const { mp_access_token: _omit, ...safeSettings } = settings[0] as any;
        safeSettings.mp_configured = Boolean(settings[0].mp_access_token && settings[0].mp_user_id);
        res.json(safeSettings);
    } catch (error) {
        console.error('Get store settings error:', error);
        res.status(500).json({ error: 'Failed to fetch settings' });
    }
};

export const updateStoreSettings = async (req: AuthRequest, res: Response): Promise<void> => {
    const validationError = validateStoreSettings(req.body);
    if (validationError) { res.status(400).json({ error: validationError }); return; }
    try {
        const userId = req.user.id;
        const {
            loja_online, mensagem_offline, mostrar_aviso, titulo_aviso, texto_aviso,
            horario_abertura, horario_fechamento, dias_funcionamento, endereco_completo,
            cidade, estado, cep, whatsapp, instagram, imagem_capa, imagem_perfil,
            descricao_loja, titulo_loja, cor_tema, fonte, aceita_dinheiro, aceita_debito,
            aceita_credito, aceita_pix, aceita_vale, tempo_preparo_min, tempo_preparo_max
        } = req.body;

        await pool.execute(
            `UPDATE store_settings SET
        loja_online = ?, mensagem_offline = ?, mostrar_aviso = ?, titulo_aviso = ?,
        texto_aviso = ?, horario_abertura = ?, horario_fechamento = ?, dias_funcionamento = ?,
        endereco_completo = ?, cidade = ?, estado = ?, cep = ?, whatsapp = ?, instagram = ?,
        imagem_capa = ?, imagem_perfil = ?, descricao_loja = ?, titulo_loja = ?, cor_tema = ?,
        fonte = ?, aceita_dinheiro = ?, aceita_debito = ?, aceita_credito = ?, aceita_pix = ?,
        aceita_vale = ?, tempo_preparo_min = ?, tempo_preparo_max = ?
      WHERE user_id = ?`,
            [
                loja_online, mensagem_offline || null, mostrar_aviso || false, titulo_aviso || null,
                texto_aviso || null, horario_abertura, horario_fechamento, dias_funcionamento.trim(),
                endereco_completo || null, cidade || null, estado || null, cep || null, whatsapp || null,
                instagram || null, imagem_capa || null, imagem_perfil || null, descricao_loja || null,
                titulo_loja || null, cor_tema || '#F772A3', fonte || 'sans', aceita_dinheiro,
                aceita_debito, aceita_credito, aceita_pix, aceita_vale, tempo_preparo_min, tempo_preparo_max,
                userId
            ]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Update store settings error:', error);
        res.status(500).json({ error: 'Failed to update settings' });
    }
};

export const updateMercadoPagoSettings = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const userId = req.user.id;
        const { mp_public_key, mp_access_token } = req.body;

        if ((mp_access_token != null && typeof mp_access_token !== 'string') || (mp_public_key != null && typeof mp_public_key !== 'string')) {
            res.status(400).json({ error: 'Credenciais inválidas.' }); return;
        }
        const token = mp_access_token?.trim();
        let mpUserId: string | null = null;
        if (token) {
            try {
                const response = await axios.get('https://api.mercadopago.com/users/me', {
                    headers: { Authorization: `Bearer ${token}` }
                });
                if (!response.data?.id) throw new Error('Identificação do vendedor ausente');
                mpUserId = String(response.data.id);
            } catch {
                res.status(400).json({ error: 'Token do Mercado Pago inválido ou sem permissão. Verifique sua chave e tente novamente.' });
                return;
            }
        }
        const fields: string[] = [];
        const values: any[] = [];
        if (mp_public_key !== undefined) { fields.push('mp_public_key = ?'); values.push(mp_public_key || null); }
        if (token) { fields.push('mp_access_token = ?', 'mp_user_id = ?'); values.push(encrypt(token), mpUserId); }
        if (fields.length) await pool.query(`UPDATE store_settings SET ${fields.join(', ')} WHERE user_id = ?`, [...values, userId]);
        const [rows] = await pool.query<RowDataPacket[]>(`SELECT mp_user_id, (COALESCE(mp_access_token, '') <> '' AND COALESCE(mp_user_id, '') <> '') AS mp_configured FROM store_settings WHERE user_id = ?`, [userId]);
        res.json({ success: true, mp_user_id: rows[0]?.mp_user_id ?? null, mp_configured: Boolean(rows[0]?.mp_configured) });

    } catch (error) {
        console.error('Update Mercado Pago settings error:', error);
        res.status(500).json({ error: 'Failed to update Mercado Pago settings' });
    }
};



export const disableTelegramNotifications = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const userId = req.user.id;

        // Desautorizar na store_settings
        await pool.execute(
            'UPDATE store_settings SET telegram_authorized = 0, telegram_chat_id = NULL WHERE user_id = ?',
            [userId]
        );

        // Gerar um novo token para re-ativação futura
        const newToken = crypto.randomBytes(32).toString('hex');
        await pool.execute(
            'UPDATE users SET telegram_token = ? WHERE id = ?',
            [newToken, userId]
        );

        res.json({ success: true, newToken });
    } catch (error) {
        console.error('Disable Telegram notifications error:', error);
        res.status(500).json({ error: 'Failed to disable notifications' });
    }
};
