import { Router, Request, Response } from 'express';
import { authenticateToken } from '../middlewares/auth.middleware';
import { getConnection } from '../../db';
import { resetUserData } from '../services/userDataCleanup.service';

const router = Router();
export async function resetData(req: Request, res: Response) {
  const userId = (req as any).user?.id;
  if (!userId) return res.status(401).json({ error: 'Não autenticado' });
  if (req.body?.confirm !== 'RESETAR TUDO') return res.status(400).json({ error: 'Frase de confirmação incorreta' });
  let conn;
  try {
    conn = await getConnection();
    const counts = await resetUserData(conn, userId);
    res.json({ success: true, message: 'Dados operacionais apagados.', counts, preserved: ['conta', 'assinatura', 'privilégios administrativos', 'store_settings', 'delivery_settings'] });
  } catch (error) {
    console.error('Erro no reset:', error);
    res.status(500).json({ error: 'Erro ao resetar dados. Operação não concluída.' });
  } finally {
    conn?.release();
  }
}
router.post('/reset', authenticateToken, resetData);
export default router;
