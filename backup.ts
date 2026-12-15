import { spawn, execFileSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { pipeline } from 'stream/promises';
import archiver from 'archiver';
import encryptedZip from 'archiver-zip-encrypted';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

const projectDir = path.dirname(fileURLToPath(import.meta.url));
process.chdir(projectDir);
dotenv.config({ path: path.join(projectDir, '.env') });
dotenv.config({ path: path.join(projectDir, '.env.local'), override: true });
archiver.registerFormat('zip-encrypted', encryptedZip);

// An allowlist avoids including credentials, database dumps or diagnostic folders.
const roots = ['src', 'tests', 'public', 'font'];
const files = ['server.ts', 'db.ts', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'index.html', 'README.md', 'backup.ts', '.gitignore'];
function addSource(archive: any, directory = '') {
  const entries = directory ? fs.readdirSync(directory) : [...roots, ...files];
  for (const entry of entries) {
    if (/^(\.env(?:\..*)?|uploads|logs?|\.codex-work|strix_runs|node_modules|\.git)$/i.test(entry) || /\.(sql|db|sqlite3?|log|zip|bak)$/i.test(entry)) continue;
    const relative = path.join(directory, entry);
    if (!fs.existsSync(relative)) continue;
    const stat = fs.lstatSync(relative);
    if (stat.isSymbolicLink()) continue;
    if (stat.isDirectory()) addSource(archive, relative);
    else archive.file(relative, { name: relative.split(path.sep).join('/') });
  }
}
function restrict(directory: string) {
  if (process.platform === 'win32') {
    const identity = execFileSync('whoami', [], { encoding: 'utf8' }).trim();
    execFileSync('icacls', [directory, '/inheritance:r', '/grant:r', `${identity}:(OI)(CI)F`], { stdio: 'pipe' });
  } else fs.chmodSync(directory, 0o700);
}
const mysqlValue = (value: string) => '"' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r') + '"';

function resolveBackupDirectory() {
  const configured = process.env.BACKUP_DIR?.trim();
  const candidates = configured ? [path.resolve(configured)] : [
    'G:\\Meu Drive\\AppDella',
    'C:\\Users\\Israel Silva\\Meu Drive (israelsilvacontato@gmail.com)\\AppDella'
  ];
  for (const directory of candidates) {
    try {
      // Do not create a disconnected Drive root as an ordinary local folder.
      if (!configured && !fs.existsSync(path.dirname(directory))) continue;
      fs.mkdirSync(directory, { recursive: true });
      fs.accessSync(directory, fs.constants.W_OK);
      return directory;
    } catch {
      console.warn(`Destino de backup indisponível: ${directory}`);
    }
  }
  throw new Error('Não foi possível acessar o destino do backup. Conecte o Google Drive ou configure BACKUP_DIR no .env.local.');
}

async function runBackup() {
  const audit = process.argv.includes('--audit');
  const password = process.env.BACKUP_PASSWORD || '';
  if (!audit && (password.length < 16 || new Set(password).size < 8)) throw new Error('Configure BACKUP_PASSWORD no .env.local com pelo menos 16 caracteres e 8 distintos para criptografar o ZIP. A conexão MySQL usa DB_PASSWORD do mesmo arquivo.');
  const backupDir = resolveBackupDirectory();
  const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
  const outputFile = path.join(backupDir, `${audit ? 'audit' : 'backup'}_appdella_v${version}_${Date.now()}.zip`);
  let temp: string | undefined;
  let complete = false;
  try {
    if (!audit) {
      temp = fs.mkdtempSync(path.join(os.tmpdir(), 'appdella-backup-'));
      restrict(temp);
      const config = path.join(temp, 'mysql.cnf');
      fs.writeFileSync(config, '[client]\n' + Object.entries({ host: process.env.DB_HOST || 'localhost', port: process.env.DB_PORT || '3306', user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '' }).map(([key, value]) => `${key}=${mysqlValue(value)}`).join('\n'), { mode: 0o600 });
      const dumpFile = path.join(temp, 'database.sql');
      const child = spawn('mysqldump', [`--defaults-extra-file=${config}`, '--single-transaction', '--skip-lock-tables', '--', process.env.DB_NAME || 'appdella'], { stdio: ['ignore', 'pipe', 'ignore'] });
      const exited = new Promise<void>((resolve, reject) => {
        child.once('error', reject);
        child.once('close', code => code === 0 ? resolve() : reject(new Error(`mysqldump falhou (${code}).`)));
      });
      const copied = pipeline(child.stdout!, fs.createWriteStream(dumpFile, { mode: 0o600 }));
      try { await Promise.all([exited, copied]); }
      catch (error) { child.kill(); await Promise.allSettled([exited, copied]); throw error; }
    }
    const archive = audit ? archiver('zip', { zlib: { level: 9 } }) : archiver.create('zip-encrypted', { zlib: { level: 9 }, encryptionMethod: 'aes256', password });
    const output = fs.createWriteStream(outputFile, { flags: 'wx', mode: 0o600 });
    const finished = pipeline(archive, output);
    // Attach immediately so stream errors never become unhandled rejections.
    void finished.catch(() => {});
    archive.on('warning', error => archive.destroy(error));
    try {
      addSource(archive);
      if (!audit) {
        archive.file(path.join(temp!, 'database.sql'), { name: 'database.sql' });
        if (fs.existsSync('uploads')) archive.directory('uploads', 'uploads');
      }
      await archive.finalize();
      await finished;
    } catch (error) { archive.destroy(); output.destroy(); await finished.catch(() => {}); throw error; }
    complete = true;
    console.log(`Backup concluído: ${outputFile}`);
  } finally {
    // temp is always an absolute directory created by mkdtemp in os.tmpdir().
    try { if (temp) fs.rmSync(temp, { recursive: true, force: true }); }
    finally { if (!complete && fs.existsSync(outputFile)) fs.unlinkSync(outputFile); }
  }
}
runBackup().catch(error => { console.error('Erro no backup:', error.message); process.exitCode = 1; });
