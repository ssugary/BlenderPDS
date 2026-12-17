import { defineConfig } from 'vitest/config';

/**
 * Unit and integration tests: pure TypeScript, so no DOM is involved. The Vite build
 * config stays for the app; this one only needs the same framework source aliases.
 */
export default defineConfig({
    resolve: {
        alias: {
            '@collab3d/core': new URL('../../../framework/core/src/index.ts', import.meta.url).pathname,
            '@collab3d/react-kit': new URL('../../../framework/react-kit/src/index.ts', import.meta.url).pathname
        }
    },
    test: {
        environment: 'node',
        include: ['src/**/*.test.ts']
    }
});
