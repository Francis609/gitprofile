import { expect, test } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const redactor = fileURLToPath(
  new URL('../scripts/redact-logs.mjs', import.meta.url),
);

test('redacts E2B credentials, bearer tokens, URLs, JWTs, and common service tokens', () => {
  const secrets = [
    'e2b-secret-key',
    'client-bearer-secret',
    'redis-password',
    'abc.def.ghi',
    'ghp_abcdefghijklmnopqrstuvwxyz123456',
    'github_pat_abcdefghijklmnopqrstuvwxyz123456',
    'sk-abcdefghijklmnopqrstuvwxyz123456',
    'AKIA1234567890ABCDEF',
  ];
  const input = [
    `E2B_API_KEY=${secrets[0]}`,
    `Authorization: Bearer ${secrets[1]}`,
    `REDIS_URL=redis://user:${secrets[2]}@cache:6379`,
    `token=${secrets[3]}`,
    ...secrets.slice(4),
  ].join('\n');
  const result = spawnSync(process.execPath, [redactor], {
    input,
    encoding: 'utf8',
  });

  expect(result.status).toBe(0);
  for (const secret of secrets) expect(result.stdout).not.toContain(secret);
  expect(result.stdout).toContain('[REDACTED]');
  expect(result.stdout).toContain('[REDACTED_TOKEN]');
});
