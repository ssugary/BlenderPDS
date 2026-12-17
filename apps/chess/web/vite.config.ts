import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** The chess backend (Spring Boot) runs on 8081; override with CHESS_BACKEND_URL. */
const backendUrl = process.env.CHESS_BACKEND_URL ?? 'http://localhost:8081';

export default defineConfig({
    plugins: [react()],
    resolve: {
        dedupe: ['react', 'react-dom', 'three'],
        alias: {
            // Source aliases: the app always compiles the framework source it imports.
            '@collab3d/core': new URL('../../../framework/core/src/index.ts', import.meta.url).pathname
        }
    },
    server: {
        host: true,
        port: 5174,
        proxy: {
            // Same single-origin trick as the editor: /api/<path> -> backend /<path>, so the
            // session cookie also authorises the WebSocket upgrade below.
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
