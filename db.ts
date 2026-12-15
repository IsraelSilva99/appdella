import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: '.env' });
  dotenv.config({ path: '.env.local', override: true });
} else if (!process.env.DB_NAME?.endsWith('_test')) {
  throw new Error('Testes exigem DB_NAME com sufixo _test.');
}

// Configuração da conexão MySQL
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'appdella',
  waitForConnections: true,
  connectionLimit: 30,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  timezone: '-03:00',
  connectTimeout: 10000 // 10 segundos
});

// Função para executar uma query
export async function query(sql: string, params?: any[]) {
  // Usamos query no lugar de execute para melhor compatibilidade com LIMIT em prepared statements
  const [results] = await pool.query(sql, params || []);
  return results;
}

// Função para obter uma conexão (para transações)
export async function getConnection() {
  return await pool.getConnection();
}

// Testa a conexão ao iniciar com retry
async function testConnection(retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      console.log(`🔄 Tentando conectar ao MySQL (tentativa ${i + 1}/${retries})...`);
      const conn = await pool.getConnection();
      console.log('✅ MySQL conectado com sucesso!');
      conn.release();
      return;
    } catch (err: any) {
      console.error(`❌ Erro na tentativa ${i + 1}:`, err.message);
      if (i < retries - 1) {
        console.log('⏳ Aguardando 3 segundos antes de tentar novamente...');
        await new Promise(resolve => setTimeout(resolve, 3000));
      } else {
        console.error('\n❌ Não foi possível conectar ao MySQL após', retries, 'tentativas');
        console.log('\n⚠️  Verifique:');
        console.log('1. MySQL está rodando na VPS?');
        console.log('2. Firewall permite conexões na porta 3306?');
        console.log('3. Credenciais estão corretas?');
        console.log('4. VPS está acessível?');
        process.exit(1);
      }
    }
  }
}

if (process.env.NODE_ENV !== 'test') testConnection();

export default pool;
