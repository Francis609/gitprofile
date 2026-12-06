import { expect, test } from 'vitest';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const viteConfigPath = fileURLToPath(
  new URL('../vite.config.ts', import.meta.url),
);
const composePath = fileURLToPath(
  new URL('../docker-compose.yml', import.meta.url),
);

test('offline fixtures are opt-in and do not replace cloud integrations by mode', async () => {
  const config = await readFile(viteConfigPath, 'utf8');

  expect(config).toMatch(
    /const offlineMock = env\.VITE_OFFLINE_MOCK === 'true';/,
  );
  expect(config).not.toContain(
    "env.VITE_OFFLINE_MOCK === 'true' ||\n    mode === 'staging'",
  );
});

test('plain HTTP staging healthcheck targets the runtime HTTP listener', async () => {
  const compose = await readFile(composePath, 'utf8');
  const stagingService =
    compose.split('  staging:')[1]?.split('  prod:')[0] ?? '';

  expect(stagingService).toContain('http://127.0.0.1:8080/healthz');
  expect(stagingService).not.toContain('https://127.0.0.1:8443/healthz');
});
