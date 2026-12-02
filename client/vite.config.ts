import '../runtime-guard.mjs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import { parseClientEnv } from './src/lib/env.ts';

/**
 * S4-1: the browser calls `/api` on the client origin and this proxy forwards it, so the
 * refresh cookie stays same-origin and the server sees the client's `Origin`. Not a
 * `VITE_` name: it never reaches the browser. Only a local API is accepted, because
 * credentials pass through.
 */
function apiProxyTarget(): string {
  const value = process.env['API_PROXY_TARGET'] ?? 'http://127.0.0.1:3000';
  const url = URL.canParse(value) ? new URL(value) : null;
  const isLocal = url !== null && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (!isLocal || url.protocol !== 'http:') {
    throw new Error('Invalid API_PROXY_TARGET: it must be an http URL of a loopback host.');
  }
  return url.origin;
}

/** Also used by `vite preview`. `changeOrigin` stays off. */
const proxy = { '^/api/': { target: apiProxyTarget(), changeOrigin: false } };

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
  build: {
    rolldownOptions: {
      output: {
        // The framework and the router are needed by every page and change far less
        // often than application code, so each is a file of its own that most new
        // builds leave unchanged. Both are still downloaded before the first page:
        // this does not make the first download smaller. Name packages exactly: a
        // catch-all vendor group would pull libraries that only some pages need into
        // the first download.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 2,
            },
            { name: 'router', test: /[\\/]node_modules[\\/]react-router[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy,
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
  preview: { proxy },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    // The token test reads the stylesheets as text; without this they are empty.
    css: { include: [/src\/styles\//, /design-tokens\.css/] },
    restoreMocks: true,
    // On the 8 GB development computer more workers made tests exceed their timeouts.
    maxWorkers: 2,
  },
});
