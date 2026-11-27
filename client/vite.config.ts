import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import { parseClientEnv } from './src/lib/env.ts';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      // Fail the development server and the build, not only the page in the browser.
      name: 'validate-client-env',
      configResolved: (config) => void parseClientEnv(config.env),
    },
  ],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  server: {
    port: 5173,
    strictPort: true,
    fs: {
      // By default the whole workspace root is readable through /@fs/. Narrow it.
      allow: [import.meta.dirname, path.resolve(import.meta.dirname, '../node_modules')],
      // Setting `deny` replaces Vite's defaults, so they are repeated here.
      // `.local/` will hold the development mail outbox and local security notes.
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '**/.local/**',
        // npm links the workspaces into node_modules, which would bypass `allow`
        // and expose server files.
        '**/node_modules/@bankmanager/**',
      ],
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    restoreMocks: true,
  },
});
