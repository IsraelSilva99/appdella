import rateLimit from 'express-rate-limit';

export const orderLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: 5, // limite de 5 pedidos por IP a cada 15 minutos
    message: {
        error: 'Muitos pedidos enviados deste endereço IP. Por favor, tente novamente após 15 minutos.'
    },
    standardHeaders: true,
    legacyHeaders: false,
});

export const authLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hora
    max: 30, // limite temporário de 30 para testes (antes era 10)
    message: {
        error: 'Muitas tentativas de acesso. Por favor, tente novamente em uma hora.'
    },
    standardHeaders: true,
    legacyHeaders: false,
});
