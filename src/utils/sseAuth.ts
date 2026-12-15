import crypto from 'crypto';

interface SseTokenData {
    userId: number;
    expiresAt: number;
}

const sseTokens = new Map<string, SseTokenData>();
const DEFAULT_TTL_MS = 60 * 1000; // 1 minuto

export function generateSseToken(userId: number, ttlMs: number = DEFAULT_TTL_MS): string {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + ttlMs;

    sseTokens.set(token, { userId, expiresAt });
    cleanupExpiredSseTokens();

    return token;
}

export function consumeSseToken(token: string): number | null {
    const tokenData = sseTokens.get(token);

    if (!tokenData) return null;

    if (Date.now() > tokenData.expiresAt) {
        sseTokens.delete(token);
        return null;
    }

    // Token de uso único para reduzir risco de replay
    sseTokens.delete(token);
    return tokenData.userId;
}

function cleanupExpiredSseTokens() {
    const now = Date.now();
    for (const [token, data] of sseTokens.entries()) {
        if (now > data.expiresAt) {
            sseTokens.delete(token);
        }
    }
}
