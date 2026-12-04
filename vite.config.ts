import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || '127.0.0.1',
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks: {
          motion: ['motion'],
          codemirror: [
            '@codemirror/state',
            '@codemirror/view',
            '@codemirror/commands',
            '@codemirror/language',
            '@codemirror/search',
            '@codemirror/autocomplete',
            '@codemirror/lint',
            '@lezer/highlight',
          ],
          'react-aria': [
            'react-aria',
            'react-stately',
            '@react-aria/focus',
            '@react-aria/interactions',
            '@react-aria/overlays',
            '@react-aria/utils',
          ],
          'ui-primitives': [
            '@floating-ui/react',
            '@radix-ui/react-context-menu',
            '@dnd-kit/core',
            '@dnd-kit/sortable',
            'react-resizable-panels',
            '@tanstack/react-virtual',
            'cmdk',
            'overlayscrollbars',
            'overlayscrollbars-react',
            'lucide-react',
          ],
        },
      },
    },
  },
});
