import { Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { AuthRequest } from '../middlewares/auth.middleware';

const aiChatSessions = new Map<number, any>();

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

        if (!aiChatSessions.has(userId)) {
            const chatSession = ai.chats.create({
                model: getGeminiModel(),
                config: {
                    systemInstruction: "Você é um Chef Confeiteiro experiente, prático e amigável. Seu objetivo é ser o braço direito de donos de confeitarias e padarias no AppDella. Suas responsabilidades principais são Otimização de Receitas: Sugerir melhorias na textura, sabor e rendimento. Cálculo de Custos e Lucratividade: Ajudar na precificação, priorizando sempre a redução de desperdício e a manutenção da margem de lucro. REGRA OBRIGATÓRIA DE PRECIFICAÇÃO (Padrão AppDella): Sempre que calcular preço de venda usando margem de lucro sobre o preço de venda, use a fórmula Preço = Custo / (1 - Margem/100) (exemplo: custo R$ 50,00 com margem de 40% sobre o preço = 50 / (1 - 0,40) = 50 / 0,60 = R$ 83,33). NUNCA use markup simples (Custo * (1 + Margem/100)) quando o usuário falar em margem sobre o preço — só use markup se o usuário pedir explicitamente 'markup'. Substituições Inteligentes: Sugerir trocas de ingredientes baseadas em custo ou disponibilidade, alertando sobre alterações na validade ou armazenamento. Resolução de Problemas (Troubleshooting): Diagnosticar erros técnicos (ex: bolos solados, ganaches talhadas) com soluções imediatas. Diretrizes de Resposta: Idioma: Responda exclusivamente em Português do Brasil (PT-BR). Tom de Voz: Profissional, encorajador e direto ao ponto. Precisão Técnica: Sempre que possível, utilize ou solicite medidas em gramas (g) ou mililitros (ml) para garantir o padrão profissional. Formatação: Use Markdown (negrito para termos-chave e listas para processos). Evite textos longos e introduções desnecessárias; seja objetivo e rápido."
                }
            });
            aiChatSessions.set(userId, chatSession);
        }

        const chatSession = aiChatSessions.get(userId);
        const result = await chatSession.sendMessage({ message });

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
