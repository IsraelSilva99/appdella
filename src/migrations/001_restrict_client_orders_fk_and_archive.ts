import pool from '../../db';

/**
 * Migration 001:
 * 1. Troca ON DELETE CASCADE por ON DELETE RESTRICT em:
 *    - orders.client_id -> clients(id) (orders_ibfk_2)
 *    - order_items.recipe_id -> recipes(id) (order_items_ibfk_2)
 *    - production_batches.recipe_id -> recipes(id) (production_batches_ibfk_2)
 *    impedindo que excluir cliente ou receita apague histórico de encomendas/produção silenciosamente.
 * 2. Adiciona coluna `is_archived` em `clients` para arquivar/desativar clientes com histórico.
 */
async function up() {
  const conn = await pool.getConnection();
  try {
    // 1. Adicionar is_archived em clients (idempotente)
    const [archCol] = await conn.query<any[]>(
      "SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'clients' AND column_name = 'is_archived'"
    );
    if (archCol.length === 0) {
      await conn.query('ALTER TABLE clients ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0');
      console.log('Coluna clients.is_archived criada.');
    }

    // Helper para trocar DELETE_RULE de uma FK para RESTRICT de forma idempotente
    const restrictFk = async (table: string, constraint: string, column: string, refTable: string) => {
      const [rows] = await conn.query<any[]>(
        `SELECT DELETE_RULE FROM information_schema.REFERENTIAL_CONSTRAINTS
         WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?`,
        [table, constraint]
      );
      if (rows.length > 0 && rows[0].DELETE_RULE !== 'RESTRICT') {
        await conn.query(`ALTER TABLE \`${table}\` DROP FOREIGN KEY \`${constraint}\``);
        await conn.query(
          `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${constraint}\` FOREIGN KEY (\`${column}\`) REFERENCES \`${refTable}\` (\`id\`) ON DELETE RESTRICT`
        );
        console.log(`FK ${table}.${constraint} alterada para ON DELETE RESTRICT.`);
      }
    };

    await restrictFk('orders', 'orders_ibfk_2', 'client_id', 'clients');
    await restrictFk('order_items', 'order_items_ibfk_2', 'recipe_id', 'recipes');
    await restrictFk('production_batches', 'production_batches_ibfk_2', 'recipe_id', 'recipes');
  } finally {
    conn.release();
    await pool.end();
  }
}

up().catch((err) => {
  console.error('Erro na migration 001:', err.message);
  process.exitCode = 1;
});
