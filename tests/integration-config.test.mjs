import { expect, test } from 'vitest';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const viteConfigPath = fileURLToPath(
  new URL('../vite.config.ts', import.meta.url),
);
const composePath = fileURLToPath(
  new URL('../docker-compose.yml', import.meta.url),
);
const dockerfilePath = fileURLToPath(new URL('../Dockerfile', import.meta.url));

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

test('quota Redis retains only the UID-switch capabilities required by its image entrypoint', async () => {
  const compose = await readFile(composePath, 'utf8');
  const redisStart = compose.indexOf('\n  quota-redis:\n');
  const redisService =
    redisStart < 0 ? '' : compose.slice(redisStart).split('\n  dev:\n')[0];

  expect(redisService).toMatch(/cap_drop:\s*- ALL/);
  expect(redisService).toMatch(/cap_add:\s*- SETUID\s*- SETGID/);
});
test('E2B API image packages its shared quota module', async () => {
  const dockerfile = await readFile(dockerfilePath, 'utf8');
  const e2bApiStage =
    dockerfile.split('AS e2b-api')[1]?.split('# Compile')[0] ?? '';

  expect(e2bApiStage).toContain('COPY e2b-api.mjs e2b-quota.mjs ./');
});
