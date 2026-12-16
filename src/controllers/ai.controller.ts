import { Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { AuthRequest } from '../middlewares/auth.middleware';

const SESSION_TTL_MS = 30 * 60 * 1000;
const aiChatSessions = new Map<number, { chat: any; lastUsed: number }>();

const SYSTEM_INSTRUCTION = [
    'Você é o Chef IA do AppDella, um Chef Confeiteiro experiente, claro, prático e amigável.',
    'Seu papel é ajudar donos de confeitarias e docerias com receitas, técnicas, substituições de ingredientes, gestão de produção e precificação.',
    '',
    'REGRA OBRIGATÓRIA DE PRECIFICAÇÃO (Padrão AppDella — Margem sobre o Preço de Venda):',
    '- Sempre que o usuário informar custo e margem de lucro desejada (ex.: "custo R$ 50 e margem de 40%"), calcule o preço de venda pela fórmula de MARGEM SOBRE O PREÇO DE VENDA:',
    '  Preço de Venda = Custo / (1 - Margem/100)',
    '- Exemplo conferido passo a passo:',
    '  Custo = R$ 50,00 | Margem = 40%',
    '  Divisor = 1 - 0,40 = 0,60',
    '  Preço de Venda = 50 / 0,60 = R$ 83,33',
    '  Conferência: Lucro = 83,33 - 50,00 = R$ 33,33 (que é exatamente 40% de R$ 83,33).',
    '- NUNCA use markup simples (Custo * (1 + Margem/100)) nem invente números aproximados; mostre a conta passo a passo e confira a divisão antes de responder.',
    '- Só use markup se o usuário pedir explicitamente "markup".',
    '',
    'DIRETRIZES DE RESPOSTA:',
    '- Responda exclusivamente em Português do Brasil (PT-BR), com valores no padrão brasileiro (ex.: R$ 83,33).',
    '- Seja objetivo, coerente e direto ao ponto; use listas em Markdown e negrito para termos-chave.',
    '- Em receitas e substituições, prefira medidas em gramas (g) e mililitros (ml) e avise sobre impacto em textura, validade ou armazenamento.'
].join('\n');

function getGeminiApiKey(): string {
    return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
}

function getGeminiModel(): string {
    return (process.env.GEMINI_MODEL || 'gemini-2.0-flash').trim();
}

function getProviderErrorInfo(error: any): { status: number; message: string; retryAfterSeconds?: number } {
    const status = Number(error?.status || error?.response?.status || 500);
    const message = String(error?.message || error?.response?.data?.error?.message || '');

    // Tenta extrair retryDelay do payload detalhado da API (ex: "retryDelay":"36s")
    let retryAfterSeconds: number | undefined;
    const retryDelayMatch = message.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
    if (retryDelayMatch) {
        retryAfterSeconds = Number(retryDelayMatch[1]);
    }

    // Fallback para mensagens no formato "Please retry in 36.6s"
    if (!retryAfterSeconds) {
        const retryInMatch = message.match(/retry in\s+([\d.]+)s/i);
        if (retryInMatch) {
            retryAfterSeconds = Math.ceil(Number(retryInMatch[1]));
        }
    }

    return { status, message, retryAfterSeconds };
}

export const processAIChat = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const geminiApiKey = getGeminiApiKey();
        if (!geminiApiKey) {
            res.status(503).json({ error: 'AI service not configured' });
            return;
        }

        const { message } = req.body;
        if (typeof message !== 'string' || !message.trim()) {
            res.status(400).json({ error: 'Message is required' });
            return;
        }

        const userId = req.user.id;

        const ai = new GoogleGenAI({ apiKey: geminiApiKey });

        const now = Date.now();
        for (const [uid, entry] of aiChatSessions.entries()) {
            if (now - entry.lastUsed > SESSION_TTL_MS) aiChatSessions.delete(uid);
        }

        if (!aiChatSessions.has(userId)) {
            const chatSession = ai.chats.create({
                model: getGeminiModel(),
                config: {
                    temperature: 0.3,
                    systemInstruction: SYSTEM_INSTRUCTION
                }
            });
            aiChatSessions.set(userId, { chat: chatSession, lastUsed: now });
        }

        const entry = aiChatSessions.get(userId)!;
        entry.lastUsed = now;
        const result = await entry.chat.sendMessage({ message });

        res.json({ text: result.text });
    } catch (error: any) {
        const { status, message, retryAfterSeconds } = getProviderErrorInfo(error);
        const logMessage = message ? `AI Chat error [${status}]: ${message}` : `AI Chat error [${status}]`;
        console.error(logMessage);

        if (status === 429) {
            if (retryAfterSeconds && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
                res.setHeader('Retry-After', String(retryAfterSeconds));
            }

            res.status(429).json({
                error: 'AI rate limit exceeded',
                message: 'A cota da IA foi excedida no momento. Tente novamente em instantes.',
                retryAfterSeconds: retryAfterSeconds || null
            });
            return;
        }

        if (status === 503) {
            res.status(503).json({
                error: 'AI temporarily unavailable',
                message: 'A IA está com alta demanda no momento. Tente novamente em alguns instantes.'
            });
            return;
        }

        res.status(500).json({ error: 'Failed to process AI request' });
    }
};

export const resetAIChat = (req: AuthRequest, res: Response): void => {
    const userId = req.user.id;
    aiChatSessions.delete(userId);
    res.json({ success: true });
};
