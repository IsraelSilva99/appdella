import express from 'express';
import helmet from 'helmet';
import pool from './db';
import { schemaGuard } from './src/services/schemaGuard';
import { globalErrorHandler } from './src/middlewares/error.middleware';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs/promises';
import { EventEmitter } from 'events';

// Import Routes
import authRoutes from './src/routes/auth.routes';
import usersRoutes from './src/routes/users.routes';
import ingredientsRoutes from './src/routes/ingredients.routes';
import categoriesRoutes from './src/routes/categories.routes';
import recipesRoutes from './src/routes/recipes.routes';
import stockRoutes from './src/routes/stock.routes';
import shoppingListRoutes from './src/routes/shoppingList.routes';
import productionRoutes from './src/routes/production.routes';
import financialRoutes from './src/routes/financial.routes';
import dashboardRoutes from './src/routes/dashboard.routes';
import clientsRoutes from './src/routes/clients.routes';
import ordersRoutes from './src/routes/orders.routes';
import menusRoutes from './src/routes/menus.routes';
import menuUserRoutes from './src/routes/menuUser.routes';
import aiRoutes from './src/routes/ai.routes';
import onlineOrdersRoutes from './src/routes/onlineOrders.routes';
import deliverySettingsRoutes from './src/routes/deliverySettings.routes';
import storeSettingsRoutes from './src/routes/storeSettings.routes';
import couponsRoutes from './src/routes/coupons.routes';
import uploadRoutes from './src/routes/upload.routes';
import publicRoutes from './src/routes/public.routes';
import paymentRoutes from './src/routes/payment.routes';
import dataRoutes from './src/routes/data.routes';
import communityRoutes from './src/routes/community.routes';
import adminRoutes from './src/routes/admin.routes';
import costsRoutes from './src/routes/costs.routes';
import { telegramService } from './src/services/telegram.service.js';
import { authenticateToken } from './src/middlewares/auth.middleware';
import { query } from './db';
import { generateSseToken } from './src/utils/sseAuth';

if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: '.env' });
  dotenv.config({ path: '.env.local', override: true });
}

function validateProductionConfig() {
  const required = ['JWT_SECRET', 'ENCRYPTION_KEY', 'APP_URL', 'DB_HOST', 'DB_USER', 'DB_NAME'];
  const missing = required.filter((key) => !process.env[key] || String(process.env[key]).trim() === '');

  if (missing.length > 0) {
    throw new Error(`Configuração inválida para produção. Variáveis ausentes: ${missing.join(', ')}`);
  }

  if ((process.env.APP_URL || '').includes('localhost')) {
    throw new Error('APP_URL não pode usar localhost em produção. Use o domínio HTTPS público.');
  }
}

// ─── EventBus: Coração do sistema de tempo real ───────────────────────────────
// Cada usuário tem um canal isolado. Quando algo acontece (novo pedido,
// nova notificação), emitimos um evento nesse canal. Conexões SSE abertas
// para esse usuário recebem a mensagem instantaneamente. Zero polling.
class EventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(500); // Suporta até 500 conexões simultâneas
  }

  /** Emite um evento para um usuário específico */
  emitToUser(userId: number, event: string, data: object) {
    this.emit(`user:${userId}`, { event, data });
  }
}

export const eventBus = new EventBus();

// Starting server with migrations
async function startServer() {
  const app = express();
  const PORT = 3000;
  const isDevelopment = process.env.NODE_ENV !== 'production';

  if (!isDevelopment) {
    validateProductionConfig();
    await schemaGuard(pool);
  }

  telegramService.start();

  // Trust proxy for rate limiting (ngrok, cloudflare, etc)
  app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use((req, res, next) => {
    if (process.env.NODE_ENV === 'development' && req.path.startsWith('/api') && !req.path.startsWith('/api/realtime')) {
      const sensitivePaths = ['/api/auth', '/api/payments'];
      const shouldMaskBody = sensitivePaths.some((basePath) => req.path.startsWith(basePath));

      if (shouldMaskBody) {
        const bodyKeys = req.body && typeof req.body === 'object' ? Object.keys(req.body) : [];
        console.log(`[DEBUG] ${req.method} ${req.path}`, { bodyKeys, masked: true });
      } else {
        console.log(`[DEBUG] ${req.method} ${req.path}`, req.body);
      }
    }
    next();
  });

  // Static files for uploads
  const uploadsDir = path.join(process.cwd(), 'uploads');
  app.use('/uploads', express.static(uploadsDir));

  // ─── SSE: Endpoint de Eventos em Tempo Real ────────────────────────────────
  // O cliente abre UMA conexão aqui e fica "ouvindo". Quando algo acontece,
  // o servidor empurra a mensagem. Não há mais "fica me perguntando se tem algo novo".
  app.get('/api/realtime/token', authenticateToken, (req: any, res) => {
    const userId: number = req.user.id;
    const sseToken = generateSseToken(userId);
    res.json({ sseToken, expiresInMs: 60 * 1000 });
  });

  app.get('/api/realtime/events', authenticateToken, (req: any, res) => {
    const userId: number = req.user.id;

    // Configurar headers para SSE
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // Importante para nginx/proxies
    res.flushHeaders();

    // Heartbeat a cada 25s para manter a conexão viva através de proxies
    const heartbeat = setInterval(() => {
      try {
        res.write(':heartbeat\n\n');
      } catch (_e) {
        clearInterval(heartbeat);
      }
    }, 25000);

    // Função que envia eventos quando o EventBus os emite
    const onEvent = (payload: { event: string; data: object }) => {
      try {
        res.write(`event: ${payload.event}\n`);
        res.write(`data: ${JSON.stringify(payload.data)}\n\n`);
      } catch (_e) {
        eventBus.off(`user:${userId}`, onEvent);
      }
    };

    eventBus.on(`user:${userId}`, onEvent);

    // Limpeza ao desconectar
    req.on('close', () => {
      clearInterval(heartbeat);
      eventBus.off(`user:${userId}`, onEvent);
    });
  });

  // --- REGISTER ROUTES ---
  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/ingredients', ingredientsRoutes);
  app.use('/api/categories', categoriesRoutes);
  app.use('/api/recipes', recipesRoutes);
  app.use('/api/stock', stockRoutes);
  app.use('/api/shopping-list', shoppingListRoutes);
  app.use('/api/production', productionRoutes);
  app.use('/api/financial', financialRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/clients', clientsRoutes);
  app.use('/api/orders', ordersRoutes);

  // Menus
  app.use('/api/menu', menuUserRoutes);
  app.use('/api/menus', menusRoutes);

  app.use('/api/ai-chef', aiRoutes);
  app.use('/api/online-orders', onlineOrdersRoutes);
  app.use('/api/delivery-settings', deliverySettingsRoutes);
  app.use('/api/store-settings', storeSettingsRoutes);
  app.use('/api/coupons', couponsRoutes);
  app.use('/api/upload', uploadRoutes);

  // Public endpoints (e.g., /api/public/orders, /api/public/menus/:slug)
  app.use('/api/public', publicRoutes);

  // Admin
  app.use('/api/admin', adminRoutes);

  // Payments
  app.use('/api/payments', paymentRoutes);

  // Data management (backup, restore, reset)
  app.use('/api/data', dataRoutes);

  // Community
  app.use('/api/community', communityRoutes);

  // Costs Module
  app.use('/api/costs', costsRoutes);

  // Notifications REST endpoints
  app.get('/api/notifications', authenticateToken, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const notifications = await query(
        'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
        [userId]
      );
      res.json(notifications);
    } catch (_err: any) {
      res.status(500).json({ error: 'Erro ao buscar notificações' });
    }
  });

  app.put('/api/notifications/:id/read', authenticateToken, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      await query(
        'UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ?',
        [id, userId]
      );
      res.json({ success: true });
    } catch (_err: any) {
      res.status(500).json({ error: 'Erro ao atualizar notificação' });
    }
  });

  app.put('/api/notifications/read-all', authenticateToken, async (req: any, res) => {
    try {
      const userId = req.user.id;
      await query(
        'UPDATE notifications SET is_read = TRUE WHERE user_id = ?',
        [userId]
      );
      res.json({ success: true });
    } catch (_err: any) {
      res.status(500).json({ error: 'Erro ao atualizar notificações' });
    }
  });

  // System Version Endpoint (Public)
  app.get('/api/system/version', async (_req, res) => {
    try {
      const packageJson = JSON.parse(await fs.readFile(path.join(process.cwd(), 'package.json'), 'utf-8'));
      res.json({ version: packageJson.version });
    } catch (err) {
      res.status(500).json({ error: 'Failed to read version' });
    }
  });

  // Telegram Status Endpoint
  app.get('/api/system/telegram-status', authenticateToken, async (_req, res) => {
    res.json(telegramService.getStatus());
  });

  if (isDevelopment) {
    // Development: Vite middleware for hot reload.
    console.log('🔄 Criando servidor Vite...');
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom'
    });
    console.log('✅ Vite middleware configurado!');

    app.use(vite.middlewares);

    app.use('*', async (req, res) => {
      try {
        const template = await fs.readFile(path.join(process.cwd(), 'index.html'), 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        res.status(500).end((e as Error).message);
      }
    });
  } else {
    // Production: serve pre-built frontend from dist.
    const distDir = path.join(process.cwd(), 'dist');
    const distIndex = path.join(distDir, 'index.html');

    try {
      await fs.access(distIndex);
    } catch {
      throw new Error('Build não encontrado. Rode "npm run build" antes de iniciar em produção.');
    }

    app.use(express.static(distDir, { index: false, maxAge: '1h' }));

    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Global Error Handler
  app.use(globalErrorHandler);

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

// Helper para criar notificações e emitir eventos SSE em tempo real
export async function createNotification(userId: number, type: 'stock' | 'order' | 'system', title: string, message: string, link?: string) {
  try {
    const result = await query(
      'INSERT INTO notifications (user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?)',
      [userId, type, title, message, link || null]
    ) as any;

    // Emitir evento SSE: qualquer painel aberto para este usuário vai receber
    // a notificação instantaneamente, sem necessidade de polling
    const newNotif = {
      id: result.insertId,
      user_id: userId,
      type,
      title,
      message,
      link: link || null,
      is_read: false,
      created_at: new Date().toISOString()
    };
    eventBus.emitToUser(userId, 'notification', newNotif);
  } catch (err) {
    console.error('Erro ao criar notificação:', err);
  }
}

if (process.env.NODE_ENV !== 'test') startServer().catch(err => { console.error(err.message); process.exit(1); });
