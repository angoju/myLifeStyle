import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react()],
      build: {
        rollupOptions: {
          output: {
            // Libraries change rarely: keep them in their own files so an app update only
            // re-downloads the app's own code (the service worker keeps the rest).
            manualChunks: (id: string) => {
              if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
              if (/node_modules\/(@supabase|iceberg-js|tslib)\//.test(id)) return 'supabase';
              if (/node_modules\/lucide-react\//.test(id)) return 'icons';
            },
          },
        },
      },
      define: {
        __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)),
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
