import { createRequire } from 'module';
import type TelegramBot from 'node-telegram-bot-api';
const require = createRequire(import.meta.url);
const TelegramBotConstructor = require('node-telegram-bot-api');
import pool from '../../db';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';

class TelegramService {
    private bot: TelegramBot | null = null;
    private token: string | null = null;
    private botUsername: string | null = null;
    private isInitialized: boolean = false;

    start() {
        this.loadTokenAndInitialize();
    }

    private async loadTokenAndInitialize() {
        try {
            const [rows] = await pool.execute<RowDataPacket[]>(
                "SELECT setting_value FROM system_settings WHERE setting_key = 'telegram_bot_token'"
            );

            if (rows.length > 0 && rows[0].setting_value) {
                this.token = rows[0].setting_value;
                this.initializeBot(this.token);
            } else {
                console.log('⚠️ Telegram Bot Token não configurado no banco de dados.');
            }
        } catch (error) {
            console.error('❌ Erro ao carregar token do Telegram:', error);
        }
    }

    private initializeBot(token: string) {
        try {
            if (this.bot) {
                // Se já existe, tentar fechar antes de reiniciar
                try { (this.bot as any).stopPolling(); } catch (e) { }
            }

            this.bot = new TelegramBotConstructor(token, { polling: true });
            this.isInitialized = true;
            console.log('🤖 Telegram Bot inicializado com sucesso!');

            // Obter informações do bot
            this.bot.getMe().then(me => {
                this.botUsername = me.username || null;
                console.log(`🤖 Bot Username: @${this.botUsername}`);
            });

            this.setupListeners();
        } catch (error) {
            console.error('❌ Erve ao inicializar Telegram Bot:', error);
            this.isInitialized = false;
        }
    }

    private setupListeners() {
        if (!this.bot) return;

        // Comando /start com token: /start TOKEN
        this.bot.onText(/\/start (.+)/, async (msg, match) => {
            const chatId = msg.chat.id;
            const token = match ? match[1] : null;

            if (token) {
                try {
                    const [users] = await pool.execute<RowDataPacket[]>(
                        'SELECT id FROM users WHERE telegram_token = ?',
                        [token]
                    );

                    if (users.length > 0) {
                        const userId = users[0].id;

                        await pool.execute(
                            'UPDATE store_settings SET telegram_authorized = 1, telegram_chat_id = ? WHERE user_id = ?',
                            [chatId.toString(), userId]
                        );

                        await pool.execute(
                            'UPDATE users SET telegram_token = NULL WHERE id = ?',
                            [userId]
                        );

                        await this.bot?.sendMessage(chatId, '✅ *AppDella:* Suas notificações foram ativadas com sucesso! 🧁', { parse_mode: 'Markdown' });
                        console.log(`✅ Usuário ${userId} autorizou Telegram (Chat ID: ${chatId})`);
                    } else {
                        await this.bot?.sendMessage(chatId, '❌ Token inválido ou já utilizado.');
                    }
                } catch (error) {
                    console.error('❌ Erro ao processar opt-in Telegram:', error);
                    await this.bot?.sendMessage(chatId, '❌ Ocorreu um erro ao processar sua ativação.');
                }
            }
        });

        // Caso o usuário mande só /start sem nada
        this.bot.onText(/\/start$/, (msg) => {
            if (msg.text === '/start') {
                this.bot?.sendMessage(msg.chat.id, 'Olá! Para ativar as notificações, por favor use o botão "Ativar no Telegram" dentro do AppDella. 🧁');
            }
        });

        this.bot.on('polling_error', (error) => {
            console.error('❌ Erro de Polling Telegram:', error.message);
        });
    }

    public async updateToken(newToken: string) {
        if (newToken === this.token) return;

        this.token = newToken;
        this.initializeBot(newToken);
    }

    public async sendNotification(userId: number, message: string, userName: string) {
        if (!this.bot || !this.isInitialized) {
            return;
        }

        try {
            const [settings] = await pool.execute<RowDataPacket[]>(
                'SELECT telegram_authorized, telegram_chat_id FROM store_settings WHERE user_id = ?',
                [userId]
            );

            if (settings.length > 0 && settings[0].telegram_authorized && settings[0].telegram_chat_id) {
                const chatId = settings[0].telegram_chat_id;
                const timestamp = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                const dynamicMessage = `🔔 *Notificação AppDella*\n\nOlá ${userName}, às ${timestamp}:\n\n${message}\n\n_🧁 AppDella Pro_`;

                await this.bot.sendMessage(chatId, dynamicMessage, { parse_mode: 'Markdown' });
                console.log(`✉️ Notificação Telegram enviada para ${userName} (Chat ID: ${chatId})`);
            }
        } catch (error) {
            console.error('❌ Erro ao buscar configurações de Telegram do usuário:', error);
        }
    }

    public getStatus() {
        return {
            initialized: this.isInitialized,
            hasToken: !!this.token,
            username: this.botUsername
        };
    }
}

export const telegramService = new TelegramService();
