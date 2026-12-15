import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import pool from '../db';
import { schemaGuard } from './services/schemaGuard';

const directory = path.dirname(fileURLToPath(import.meta.url));
async function runMigrations() {
  const conn = await pool.getConnection();
  let locked = false;
  try {
    const [rows] = await conn.query<any[]>("SELECT GET_LOCK(CONCAT(DATABASE(), ':migrate'), 60) AS acquired");
    if (Number(rows[0].acquired) !== 1) throw new Error('Outro deploy está executando migrations.');
    locked = true;
    await conn.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(255) PRIMARY KEY, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB');
    const [applied] = await conn.query<any[]>('SELECT name FROM schema_migrations');
    const names = new Set(applied.map(row => row.name));
    for (const file of fs.readdirSync(path.join(directory, 'migrations')).filter(f => /\.(ts|js)$/.test(f)).sort()) {
      if (names.has(file)) { console.log(`Já aplicada: ${file}`); continue; }
      console.log(`Executando: ${file}`);
      await new Promise<void>((resolve, reject) => {
        const child = spawn(process.execPath, [path.join(directory, '../node_modules/tsx/dist/cli.mjs'), path.join(directory, 'migrations', file)], { stdio: 'inherit' });
        child.once('error', reject);
        child.once('close', code => code === 0 ? resolve() : reject(new Error(`Migration ${file} falhou (${code})`)));
      });
      await conn.execute('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
    }
    await schemaGuard(conn);
    console.log('Migrations concluídas.');
  } finally {
    try { if (locked) await conn.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':migrate'))"); }
    finally { conn.release(); await pool.end(); }
  }
}
runMigrations().catch(error => { console.error('Falha na migration:', error.message); process.exitCode = 1; });
