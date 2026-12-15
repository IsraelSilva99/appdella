import axios from 'axios';

const TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY;

export async function verifyTurnstileToken(token: string): Promise<boolean> {
    if (!TURNSTILE_SECRET_KEY) {
        throw new Error('FATAL ERROR: TURNSTILE_SECRET_KEY is not defined in environment variables.');
    }

    // Bypass em desenvolvimento para permitir testes locais e APIs
    if (process.env.NODE_ENV === 'development' && (!token || token === 'test-token' || token === 'bypass' || token === 'development')) {
        return true;
    }

    if (!token) return false;

    try {
        const response = await axios.post(
            'https://challenges.cloudflare.com/turnstile/v0/siteverify',
            new URLSearchParams({
                secret: TURNSTILE_SECRET_KEY,
                response: token,
            }),
            {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
            }
        );

        const { success } = response.data;
        return !!success;
    } catch (error) {
        console.error('Turnstile verification error:', error);
        return false;
    }
}
