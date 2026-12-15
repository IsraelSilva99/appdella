import express from 'express';
import pool from '../../db';
import { authenticateToken } from '../middlewares/auth.middleware';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import xss from 'xss';
import sharp from 'sharp';
import { eventBus } from '../../server';
import crypto from 'crypto';

const router = express.Router();

const storage = multer.memoryStorage();


const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Apenas imagens são permitidas.'));
    }
  },
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB
});

// GET /api/community/feed - Buscar posts do feed (com paginação simples)
router.get('/feed', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const page = parseInt(req.query.page as string) || 1;
    const limit = 20;
    const offset = (page - 1) * limit;

    const query = `
      SELECT 
        p.id, p.description, p.image_url, p.created_at,
        u.id as author_id, u.name as author_name, u.profile_image_url as author_image,
        (SELECT COUNT(*) FROM community_likes WHERE post_id = p.id) as likes_count,
        (SELECT COUNT(*) FROM community_comments WHERE post_id = p.id) as comments_count,
        EXISTS(SELECT 1 FROM community_likes WHERE post_id = p.id AND user_id = ?) as is_liked,
        EXISTS(SELECT 1 FROM community_saved_posts WHERE post_id = p.id AND user_id = ?) as is_saved,
        (SELECT reaction_type FROM community_likes WHERE post_id = p.id AND user_id = ? LIMIT 1) as active_reaction,
        (SELECT GROUP_CONCAT(DISTINCT reaction_type) FROM community_likes WHERE post_id = p.id) as reaction_summary
      FROM community_posts p
      JOIN users u ON p.user_id = u.id
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `;

    const [posts] = await pool.query(query, [userId, userId, userId, limit, offset]) as any[];

    if (posts.length > 0) {
      const postIds = posts.map((p: any) => p.id);

      // Buscar imagens para todos os posts desta página
      const [images] = await pool.query(
        'SELECT post_id, image_url FROM community_post_images WHERE post_id IN (?) ORDER BY sort_order ASC',
        [postIds]
      ) as any[];

      // Buscar os 2 comentários mais recentes para cada post
      const [recentComments] = await pool.query(`
        SELECT c.id, c.post_id, c.comment_text, c.created_at, uc.name as author_name, uc.profile_image_url as author_image
        FROM community_comments c
        JOIN users uc ON c.user_id = uc.id
        WHERE c.post_id IN (?)
        AND (
          SELECT COUNT(*) 
          FROM community_comments c2 
          WHERE c2.post_id = c.post_id AND c2.created_at > c.created_at
        ) < 2
        ORDER BY c.created_at DESC
      `, [postIds]) as any[];

      // Agrupar dados
      posts.forEach((post: any) => {
        post.images = images
          .filter((img: any) => img.post_id === post.id)
          .map((img: any) => img.image_url);

        post.recent_comments = recentComments
          .filter((comment: any) => comment.post_id === post.id);
      });
    }

    res.json(posts);
  } catch (error) {
    console.error('Erro ao buscar feed:', error);
    res.status(500).json({ error: 'Erro ao buscar feed da comunidade' });
  }
});

// POST /api/community/posts/:id/like - Curtir post
router.post('/posts/:id/like', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const postId = req.params.id;

    if (!postId || isNaN(Number(postId))) {
      return res.status(400).json({ error: 'Post ID inválido ou não informado na URL', received: postId });
    }

    // Verificar se o usuário já reagiu a este post
    const [existing] = await pool.query(
      'SELECT id FROM community_likes WHERE post_id = ? AND user_id = ?',
      [postId, userId]
    );

    const rows = existing as any[];
    let liked = false;

    if (rows.length > 0) {
      // Já curtiu, então descurte (Unlike)
      await pool.query(
        'DELETE FROM community_likes WHERE post_id = ? AND user_id = ?',
        [postId, userId]
      );
      liked = false;
    } else {
      // Não existia, insere novo (Like)
      await pool.query(
        'INSERT INTO community_likes (post_id, user_id, reaction_type) VALUES (?, ?, ?)',
        [postId, userId, 'love']
      );
      liked = true;

      // Notificação de Curtida
      const [author] = await pool.query('SELECT user_id FROM community_posts WHERE id = ?', [postId]) as any[];
      if (author && author.length > 0 && author[0].user_id !== userId) {
        await pool.query(
          'INSERT INTO community_notifications (user_id, actor_id, post_id, type) VALUES (?, ?, ?, ?)',
          [author[0].user_id, userId, postId, 'like']
        );

        // Emitir SSE para o autor do post
        eventBus.emitToUser(author[0].user_id, 'community_notification', {
          type: 'like',
          actor_id: userId,
          post_id: postId
        });
      }
    }

    res.json({ liked });
  } catch (error: any) {
    console.error('Erro ao curtir post:', error);
    res.status(500).json({ error: 'Erro na ação de curtir', message: error.message });
  }
});

// POST /api/community/posts - Criar um novo post
router.post('/posts', authenticateToken, upload.array('images', 5), async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const { description } = req.body;
    const files = req.files as Express.Multer.File[];

    const now = new Date();
    const [result] = await pool.query(
      'INSERT INTO community_posts (user_id, description, created_at) VALUES (?, ?, ?)',
      [userId, xss(description), now]
    );
    const postId = (result as any).insertId;

    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const uniqueSuffix = Date.now() + '-' + crypto.randomBytes(8).toString('hex');
        const filename = `${uniqueSuffix}.webp`;
        const imageUrl = `/uploads/${filename}`;
        const uploadPath = path.join(process.cwd(), 'uploads', filename);

        await sharp(files[i].buffer)
          .webp({ quality: 80 })
          .toFile(uploadPath);

        await pool.query(
          'INSERT INTO community_post_images (post_id, image_url, sort_order) VALUES (?, ?, ?)',
          [postId, imageUrl, i]
        );
        if (i === 0) {
          await pool.query('UPDATE community_posts SET image_url = ? WHERE id = ?', [imageUrl, postId]);
        }
      }
    }

    res.status(201).json({ id: postId, message: 'Post criado com sucesso' });
  } catch (error) {
    console.error('Erro ao criar post:', error);
    res.status(500).json({ error: 'Erro ao criar post' });
  }
});

// POST /api/community/posts/:id/save - Salvar post
router.post('/posts/:id/save', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const postId = req.params.id;

    const [existing] = await pool.query(
      'SELECT id FROM community_saved_posts WHERE post_id = ? AND user_id = ?',
      [postId, userId]
    );

    const rows = existing as any[];
    let saved = false;

    if (rows.length > 0) {
      await pool.query(
        'DELETE FROM community_saved_posts WHERE post_id = ? AND user_id = ?',
        [postId, userId]
      );
    } else {
      await pool.query(
        'INSERT INTO community_saved_posts (post_id, user_id) VALUES (?, ?)',
        [postId, userId]
      );
      saved = true;
    }

    res.json({ saved });
  } catch (error) {
    console.error('Erro ao salvar post:', error);
    res.status(500).json({ error: 'Erro na ação de salvar' });
  }
});

// GET /api/community/saved - Buscar salvos
router.get('/saved', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const page = parseInt(req.query.page as string) || 1;
    const limit = 20;
    const offset = (page - 1) * limit;

    const query = `
      SELECT 
        p.id, p.description, p.image_url, p.created_at,
        u.id as author_id, u.name as author_name, u.profile_image_url as author_image,
        (SELECT COUNT(*) FROM community_likes WHERE post_id = p.id) as likes_count,
        (SELECT COUNT(*) FROM community_comments WHERE post_id = p.id) as comments_count,
        EXISTS(SELECT 1 FROM community_likes WHERE post_id = p.id AND user_id = ?) as is_liked,
        1 as is_saved,
        (SELECT reaction_type FROM community_likes WHERE post_id = p.id AND user_id = ? LIMIT 1) as active_reaction,
        (SELECT GROUP_CONCAT(DISTINCT reaction_type) FROM community_likes WHERE post_id = p.id) as reaction_summary
      FROM community_saved_posts csp
      JOIN community_posts p ON csp.post_id = p.id
      JOIN users u ON p.user_id = u.id
      WHERE csp.user_id = ?
      ORDER BY csp.saved_at DESC
      LIMIT ? OFFSET ?
    `;

    const [posts] = await pool.query(query, [userId, userId, userId, limit, offset]) as any[];

    if (posts.length > 0) {
      const postIds = posts.map((p: any) => p.id);

      const [images] = await pool.query(
        'SELECT post_id, image_url FROM community_post_images WHERE post_id IN (?) ORDER BY sort_order ASC',
        [postIds]
      ) as any[];

      const [recentComments] = await pool.query(`
        SELECT c.id, c.post_id, c.comment_text, c.created_at, uc.name as author_name, uc.profile_image_url as author_image
        FROM community_comments c
        JOIN users uc ON c.user_id = uc.id
        WHERE c.post_id IN (?)
        AND (
          SELECT COUNT(*) 
          FROM community_comments c2 
          WHERE c2.post_id = c.post_id AND c2.created_at > c.created_at
        ) < 2
        ORDER BY c.created_at DESC
      `, [postIds]) as any[];

      posts.forEach((post: any) => {
        post.images = images
          .filter((img: any) => img.post_id === post.id)
          .map((img: any) => img.image_url);

        post.recent_comments = recentComments
          .filter((comment: any) => comment.post_id === post.id);
      });
    }

    res.json(posts);
  } catch (error) {
    console.error('Erro ao buscar salvos:', error);
    res.status(500).json({ error: 'Erro ao buscar posts salvos' });
  }
});

// DELETE /api/community/posts/:id - Apagar post
router.delete('/posts/:id', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const postId = req.params.id;

    // Buscar URLs das imagens ANTES de apagar do banco
    const [posts] = await pool.query('SELECT user_id, image_url FROM community_posts WHERE id = ?', [postId]) as any[];

    if (!posts || posts.length === 0) {
      return res.status(404).json({ error: 'Post não encontrado' });
    }

    if (posts[0].user_id !== userId) {
      return res.status(403).json({ error: 'Você não tem permissão para apagar este post' });
    }

    const [extraImages] = await pool.query('SELECT image_url FROM community_post_images WHERE post_id = ?', [postId]) as any[];
    const imagesToDelete = [posts[0].image_url, ...extraImages.map((img: any) => img.image_url)].filter(Boolean);

    // Limpar banco (em cascata manual)
    await pool.query('DELETE FROM community_comments WHERE post_id = ?', [postId]);
    await pool.query('DELETE FROM community_likes WHERE post_id = ?', [postId]);
    await pool.query('DELETE FROM community_post_images WHERE post_id = ?', [postId]);
    await pool.query('DELETE FROM community_posts WHERE id = ?', [postId]);

    // Apagar arquivos do disco
    imagesToDelete.forEach(imgUrl => {
      try {
        const fileName = imgUrl.split('/').pop();
        if (fileName) {
          const filePath = path.join('uploads', fileName);
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
        }
      } catch (err) {
        console.error('Erro ao deletar arquivo de imagem do post:', err);
      }
    });

    res.json({ success: true, message: 'Post apagado com sucesso e arquivos removidos' });
  } catch (error) {
    console.error('Erro ao apagar post:', error);
    res.status(500).json({ error: 'Erro ao apagar post' });
  }
});

// PUT /api/community/posts/:id - Editar post
router.put('/posts/:id', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const postId = req.params.id;
    const { description } = req.body;

    const [posts] = await pool.query('SELECT user_id FROM community_posts WHERE id = ?', [postId]) as any[];

    if (!posts || posts.length === 0) {
      return res.status(404).json({ error: 'Post não encontrado' });
    }

    if (posts[0].user_id !== userId) {
      return res.status(403).json({ error: 'Permissão negada' });
    }

    await pool.query('UPDATE community_posts SET description = ? WHERE id = ?', [xss(description), postId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Erro ao editar post:', error);
    res.status(500).json({ error: 'Erro ao editar post' });
  }
});

// POST /api/community/posts/:id/report - Report
router.post('/posts/:id/report', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const postId = req.params.id;
    const { reason } = req.body;

    await pool.query(
      'INSERT INTO community_reports (reporter_id, post_id, reason) VALUES (?, ?, ?)',
      [userId, postId, reason || 'Inadequado']
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Erro ao reportar post:', error);
    res.status(500).json({ error: 'Erro ao reportar' });
  }
});

// GET /api/community/posts/:id/comments - Comentários
router.get('/posts/:id/comments', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const postId = req.params.id;
    const query = `
      SELECT c.id, c.comment_text, c.created_at, u.name as author_name, u.id as author_id, u.profile_image_url as author_image,
             c.parent_id, c.gif_url,
             (SELECT COUNT(*) FROM community_comment_likes WHERE comment_id = c.id) as likes_count,
             EXISTS(SELECT 1 FROM community_comment_likes WHERE comment_id = c.id AND user_id = ?) as is_liked
      FROM community_comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.post_id = ?
      ORDER BY c.created_at ASC
    `;
    const [comments] = await pool.query(query, [userId, postId]);
    res.json(comments);
  } catch (error) {
    console.error('Erro ao buscar comentários:', error);
    res.status(500).json({ error: 'Erro ao buscar comentários' });
  }
});

// POST /api/community/posts/:id/comments - Comentar
router.post('/posts/:id/comments', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const postId = req.params.id;
    const { text, parent_id, gif_url } = req.body;

    const now = new Date();
    const [result] = await pool.query(
      'INSERT INTO community_comments (post_id, user_id, comment_text, parent_id, gif_url, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [postId, userId, xss(text || ''), parent_id || null, gif_url || null, now]
    );

    const newCommentId = (result as any).insertId;

    // Notificações
    try {
      if (parent_id) {
        // Notificar o autor do comentário pai (resposta)
        const [parentComment] = await pool.query('SELECT user_id FROM community_comments WHERE id = ?', [parent_id]) as any[];
        if (parentComment && parentComment.length > 0 && parentComment[0].user_id !== userId) {
          await pool.query(
            'INSERT INTO community_notifications (user_id, actor_id, post_id, comment_id, type) VALUES (?, ?, ?, ?, ?)',
            [parentComment[0].user_id, userId, postId, newCommentId, 'reply']
          );

          // Emitir SSE para o autor do comentário pai
          eventBus.emitToUser(parentComment[0].user_id, 'community_notification', {
            type: 'reply',
            actor_id: userId,
            post_id: postId,
            comment_id: newCommentId
          });
        }
      } else {
        // Notificar o autor do post
        const [postAuthor] = await pool.query('SELECT user_id FROM community_posts WHERE id = ?', [postId]) as any[];
        if (postAuthor && postAuthor.length > 0 && postAuthor[0].user_id !== userId) {
          await pool.query(
            'INSERT INTO community_notifications (user_id, actor_id, post_id, comment_id, type) VALUES (?, ?, ?, ?, ?)',
            [postAuthor[0].user_id, userId, postId, newCommentId, 'comment']
          );

          // Emitir SSE para o autor do post
          eventBus.emitToUser(postAuthor[0].user_id, 'community_notification', {
            type: 'comment',
            actor_id: userId,
            post_id: postId,
            comment_id: newCommentId
          });
        }
      }
    } catch (notifError) {
      console.error('Erro ao gerar notificação de comentário:', notifError);
      // Não trava o comentário se a notificação falhar
    }

    // Buscar os dados do comentário recém-criado com os dados do autor
    const query = `
      SELECT c.id, c.comment_text, c.created_at, u.name as author_name, u.id as author_id, u.profile_image_url as author_image,
             c.parent_id, c.gif_url,
             0 as likes_count,
             0 as is_liked
      FROM community_comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.id = ?
    `;
    const [newComment] = await pool.query(query, [newCommentId]) as any[];

    res.status(201).json(newComment[0]);
  } catch (error) {
    console.error('Erro ao comentar:', error);
    res.status(500).json({ error: 'Erro ao comentar' });
  }
});

// POST /api/community/comments/:id/like - Like comentário
router.post('/comments/:id/like', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const commentId = req.params.id;

    const [result] = await pool.query(
      'DELETE FROM community_comment_likes WHERE comment_id = ? AND user_id = ?',
      [commentId, userId]
    );

    let liked = false;
    if ((result as any).affectedRows === 0) {
      await pool.query(
        'INSERT INTO community_comment_likes (comment_id, user_id) VALUES (?, ?)',
        [commentId, userId]
      );
      liked = true;
    }

    res.json({ liked });
  } catch (error) {
    console.error('Erro ao curtir comentário:', error);
    res.status(500).json({ error: 'Erro ao curtir comentário' });
  }
});

// GET /api/community/notifications - Notificações
router.get('/notifications', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const query = `
      SELECT n.id, n.type, n.is_read, n.created_at, n.post_id,
             u.name as actor_name, u.profile_image_url as actor_image,
             p.image_url as post_image
      FROM community_notifications n
      LEFT JOIN users u ON n.actor_id = u.id
      LEFT JOIN community_posts p ON n.post_id = p.id
      WHERE n.user_id = ?
      ORDER BY n.created_at DESC
      LIMIT 50
    `;
    const [notifications] = await pool.query(query, [userId]);
    res.json(notifications);
  } catch (error) {
    console.error('Erro ao buscar notificações:', error);
    res.status(500).json({ error: 'Erro ao buscar notificações' });
  }
});

// POST /api/community/notifications/read - Lidas
router.post('/notifications/read', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    await pool.query('UPDATE community_notifications SET is_read = TRUE WHERE user_id = ?', [userId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Erro ao ler notificações:', error);
    res.status(500).json({ error: 'Erro ao ler notificações' });
  }
});

export default router;
