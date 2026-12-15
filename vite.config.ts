import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import fs from 'fs';
const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss()],
    define: {
      '__APP_VERSION__': JSON.stringify(pkg.version),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        'react': path.resolve(__dirname, 'node_modules/react'),
        'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-router-dom',
        'axios',
        '@phosphor-icons/react',
        'lucide-react',
        'framer-motion',
        'clsx',
        'tailwind-merge',
        'recharts',
        'date-fns',
        'date-fns-tz'
      ],
    },
    server: {
      watch: {
        ignored: ['**/dist/**', '**/backups/**', '**/uploads/**', '**/whatsapp/**', '**/.git/**']
      },
      hmr: process.env.DISABLE_HMR === 'true' ? false : (process.env.CODESPACES ? { protocol: 'wss', clientPort: 443 } : true),
      host: true,
      allowedHosts: [
        'localhost',
        '.ngrok-free.app',
        '.ngrok-free.dev'
      ],
    },
  };
});
