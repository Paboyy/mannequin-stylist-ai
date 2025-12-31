import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 5173,
        host: '127.0.0.1',
      },
      plugins: [react()],
      define: {
        'import.meta.env.GEMINI_KEY': JSON.stringify(env.GEMINI_KEY),
        'import.meta.env.OPENAI_KEY': JSON.stringify(env.OPENAI_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
