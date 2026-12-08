// `defineConfig` sale de `vitest/config` y no de `vite`: la clave `test` de abajo no pertenece
// al esquema de Vite, y así queda tipada sin depender de que Vite tolere una clave desconocida.

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

function backendProxy(rewrite) {
    return {
        target: 'http://backend:9000',
        changeOrigin: true,
        ...(rewrite ? { rewrite } : {}),
        configure(proxy) {
            proxy.on('proxyReq', (proxyReq, req) => {
                // Evita confiar en un X-Forwarded-For enviado por el cliente.
                const remoteAddress = req.socket.remoteAddress ?? '';
                const clientIp = remoteAddress.startsWith('::ffff:')
                    ? remoteAddress.slice(7)
                    : remoteAddress;

                proxyReq.setHeader('X-Forwarded-For', clientIp);
                proxyReq.setHeader('X-Real-IP', clientIp);
                proxyReq.setHeader('X-Forwarded-Proto', 'http');

                if (req.headers.host) {
                    proxyReq.setHeader('Host', req.headers.host);
                }
            });
        },
    };
}

export default defineConfig({
    plugins: [react()],

    resolve: {
        alias: {
            '@': path.resolve(import.meta.dirname, 'src'),
            '@features': path.resolve(import.meta.dirname, 'src/features'),
            '@app': path.resolve(import.meta.dirname, 'src/app'),
        },
    },

    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: './src/test/setup.js',
        testTimeout: 15000,
        include: ['src/**/*.test.{js,jsx}'],
    },

    server: {
        host: '0.0.0.0',
        port: 3000,
        strictPort: true,

        watch: {
            usePolling: true,
            interval: 500,
        },

        proxy: {
            '/.well-known/': backendProxy(),
            '^/userinfo(?:/|$)': backendProxy(),
            '/auth/': backendProxy(),
            '/delegated/': backendProxy(),
            '/api/v1/': backendProxy(),
            '/api/': backendProxy((path) => path.replace(/^\/api/, '')),
        },
    },
});
