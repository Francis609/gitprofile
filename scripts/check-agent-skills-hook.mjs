#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const checkScript = fileURLToPath(
  new URL('./sync-agent-skills.mjs', import.meta.url),
);
const result = spawnSync(process.execPath, [checkScript, '--check'], {
  encoding: 'utf8',
});

if (result.error) {
  process.stderr.write(`${result.error.message}\n`);
  process.exit(1);
}

if (result.status !== 0) {
  process.stderr.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  process.exit(result.status ?? 1);
}
