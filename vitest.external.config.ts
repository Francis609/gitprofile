import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/smoke.test.mjs', 'tests/live-github-api.test.mjs'],
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 15_000,
    restoreMocks: true,
    clearMocks: true,
  },
});
