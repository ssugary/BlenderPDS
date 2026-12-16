import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** The interior-design backend (Spring Boot) runs on 8082; override with INTERIOR_BACKEND_URL. */
const backendUrl = process.env.INTERIOR_BACKEND_URL ?? 'http://localhost:8082';

export default defineConfig({
    plugins: [react()],
    resolve: {
        dedupe: ['react', 'react-dom', 'three'],
        alias: {
            // Source aliases: the app always compiles the framework source it imports.
            '@collab3d/core': new URL('../../../framework/core/src/index.ts', import.meta.url).pathname,
            '@collab3d/react-kit': new URL('../../../framework/react-kit/src/index.ts', import.meta.url).pathname
        }
    },
    optimizeDeps: {
        include: ['react', 'react-dom', 'react-router-dom', 'three']
    },
    server: {
        host: true,
        port: 5174,
        proxy: {
            // Same single-origin trick as the other apps: /api/<path> -> backend /<path>
            // so the session cookie also authorises the WebSocket upgrade below.
            '/api': {
                target: backendUrl,
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/api/, '')
            },
            '/ws': {
                target: backendUrl,
                changeOrigin: true,
                ws: true
            }
        }
    }
});
