import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pool from '../../db';

/**
 * Baseline migration faithful to the current production database structure (schema.sql).
 * - On an existing database (where core tables like `users` already exist), this is a safe no-op.
 * - On a fresh/empty database (e.g., clean deploy from GitHub), it applies `schema.sql`
 *   with `CREATE TABLE IF NOT EXISTS` semantics (stripping destructive DROP TABLE statements).
 */
async function runBaseline() {
  const conn = await pool.getConnection();
  try {
    const [tables] = await conn.query<any[]>(
      "SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema = DATABASE() AND TABLE_NAME = 'users'"
    );

    if (tables.length > 0) {
      console.log('Baseline: tabelas já existem neste banco. Nenhuma alteração necessária.');
      return;
    }

    const dir = path.dirname(fileURLToPath(import.meta.url));
    const schemaPath = path.resolve(dir, '../../schema.sql');
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`schema.sql não encontrado em ${schemaPath}`);
    }

    const rawSql = fs.readFileSync(schemaPath, 'utf-8');
    // Strip DROP TABLE statements so baseline is strictly non-destructive,
    // and split statements cleanly for mysql2 execution.
    const safeSql = rawSql
      .replace(/^\uFEFF/, '')
      .replace(/^DROP TABLE IF EXISTS .*?;\s*$/gim, '')
      .replace(/CREATE TABLE `/g, 'CREATE TABLE IF NOT EXISTS `');

    const statements = safeSql
      .split(/;\s*\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--'));

    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    try {
      for (const stmt of statements) {
        if (/^\/\*!\d+.*\*\/$/s.test(stmt)) continue;
        await conn.query(stmt);
      }
    } finally {
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    }

    console.log(`Baseline aplicada com sucesso (${statements.length} instruções executadas).`);
  } finally {
    conn.release();
    await pool.end();
  }
}

runBaseline().catch((err) => {
  console.error('Erro na baseline migration:', err.message);
  process.exitCode = 1;
});
