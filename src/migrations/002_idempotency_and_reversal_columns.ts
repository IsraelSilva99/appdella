import pool from '../../db';

/**
 * Migration 002:
 * Move rastreamento de idempotência e estorno para colunas dedicadas (não-editáveis pela UI):
 * - transactions: order_id, batch_id, idempotency_key + UNIQUE (user_id, idempotency_key)
 * - stock_movements: order_id, batch_id, reversed_at
 * Migra marcadores legados ([ORDER_PAYMENT:...], [estornado], Pedido #N, Lote #N).
 */
async function up() {
  const conn = await pool.getConnection();
  try {
    const addColIfMissing = async (table: string, col: string, def: string) => {
      const [rows] = await conn.query<any[]>(
        'SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?',
        [table, col]
      );
      if (rows.length === 0) {
        await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${col}\` ${def}`);
        console.log(`Coluna ${table}.${col} criada.`);
      }
    };

    const addIndexIfMissing = async (table: string, indexName: string, ddl: string) => {
      const [rows] = await conn.query<any[]>(
        'SELECT INDEX_NAME FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?',
        [table, indexName]
      );
      if (rows.length === 0) {
        await conn.query(`ALTER TABLE \`${table}\` ADD ${ddl}`);
        console.log(`Índice ${table}.${indexName} criado.`);
      }
    };

    // 1. Colunas em transactions
    await addColIfMissing('transactions', 'order_id', 'INT NULL');
    await addColIfMissing('transactions', 'batch_id', 'INT NULL');
    await addColIfMissing('transactions', 'idempotency_key', 'VARCHAR(120) NULL');
    await addIndexIfMissing('transactions', 'uq_transactions_user_idem', 'UNIQUE KEY `uq_transactions_user_idem` (`user_id`, `idempotency_key`)');
    await addIndexIfMissing('transactions', 'idx_transactions_order_id', 'KEY `idx_transactions_order_id` (`user_id`, `order_id`)');
    await addIndexIfMissing('transactions', 'idx_transactions_batch_id', 'KEY `idx_transactions_batch_id` (`user_id`, `batch_id`)');

    // 2. Colunas em stock_movements
    await addColIfMissing('stock_movements', 'order_id', 'INT NULL');
    await addColIfMissing('stock_movements', 'batch_id', 'INT NULL');
    await addColIfMissing('stock_movements', 'reversed_at', 'DATETIME NULL');
    await addIndexIfMissing('stock_movements', 'idx_stock_movements_order_id', 'KEY `idx_stock_movements_order_id` (`user_id`, `order_id`, `reversed_at`)');
    await addIndexIfMissing('stock_movements', 'idx_stock_movements_batch_id', 'KEY `idx_stock_movements_batch_id` (`user_id`, `batch_id`, `reversed_at`)');

    // 3. Migrar marcadores legados em transactions.notes
    const [txRows] = await conn.query<any[]>(
      "SELECT id, user_id, notes FROM transactions WHERE notes IS NOT NULL AND (notes LIKE '%[ORDER_PAYMENT:%' OR notes LIKE 'Pedido #% - conclusão sem lote%' OR notes LIKE 'Lote #% - %')"
    );
    for (const tx of txRows) {
      const notes = String(tx.notes || '');
      const payMatch = notes.match(/\[ORDER_PAYMENT:(\d+):(deposit|balance|full)\]/);
      if (payMatch) {
        const orderId = Number(payMatch[1]);
        const mode = payMatch[2];
        const idemKey = `order_payment:${orderId}:${mode}`;
        const cleanedNotes = notes.replace(/\s*\[ORDER_PAYMENT:[^\]]+\]\s*/g, ' ').trim() || null;
        try {
          await conn.query(
            'UPDATE transactions SET order_id = COALESCE(order_id, ?), idempotency_key = COALESCE(idempotency_key, ?), notes = ? WHERE id = ?',
            [orderId, idemKey, cleanedNotes, tx.id]
          );
        } catch (err: any) {
          if (err?.code !== 'ER_DUP_ENTRY') throw err;
        }
        continue;
      }

      const directMatch = notes.match(/^Pedido #(\d+) - conclusão sem lote/);
      if (directMatch) {
        await conn.query('UPDATE transactions SET order_id = COALESCE(order_id, ?) WHERE id = ?', [Number(directMatch[1]), tx.id]);
        continue;
      }

      const batchMatch = notes.match(/^Lote #(\d+) - /);
      if (batchMatch) {
        await conn.query('UPDATE transactions SET batch_id = COALESCE(batch_id, ?) WHERE id = ?', [Number(batchMatch[1]), tx.id]);
      }
    }

    // 4. Migrar marcadores legados em stock_movements.notes
    const [mvRows] = await conn.query<any[]>(
      "SELECT id, notes FROM stock_movements WHERE notes IS NOT NULL AND (notes LIKE 'Pedido #%' OR notes LIKE '%(Lote #%' OR notes LIKE '%[estornado]%')"
    );
    for (const mv of mvRows) {
      const notes = String(mv.notes || '');
      const isReversed = notes.includes('[estornado]');
      const orderMatch = notes.match(/^Pedido #(\d+)\b/);
      const batchMatch = notes.match(/\(Lote #(\d+)\)/);
      const orderId = orderMatch ? Number(orderMatch[1]) : null;
      const batchId = batchMatch ? Number(batchMatch[1]) : null;
      if (orderId || batchId || isReversed) {
        await conn.query(
          'UPDATE stock_movements SET order_id = COALESCE(order_id, ?), batch_id = COALESCE(batch_id, ?), reversed_at = IF(?, COALESCE(reversed_at, NOW()), reversed_at) WHERE id = ?',
          [orderId, batchId, isReversed ? 1 : 0, mv.id]
        );
      }
    }

    console.log('Migration 002 concluída.');
  } finally {
    conn.release();
    await pool.end();
  }
}

up().catch((err) => {
  console.error('Erro na migration 002:', err.message);
  process.exitCode = 1;
});
