import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.mjs'],
    exclude: [
      'tests/browser/**',
      'tests/smoke.test.mjs',
      'tests/live-github-api.test.mjs',
      'node_modules/**',
      'dist/**',
    ],
    environment: 'node',
    testTimeout: 10_000,
    hookTimeout: 15_000,
    restoreMocks: true,
    clearMocks: true,
  },
});
