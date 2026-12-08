#!/usr/bin/env node
/** Collect and summarize recent logs from this Compose project locally.
 * Usage: npm run logs:collect [-- --since 24h --tail 500]
 * Logs are kept under the git-ignored ./logs directory and never uploaded.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
};
const since = option('--since', '24h');
const tail = Number(option('--tail', '500'));

const trustedCollection =
  process.env.TRUSTED_LOG_COLLECTION === 'true' &&
  (process.env.CI === 'true' || process.env.LOG_COLLECTION_TRUSTED === 'true');
if (!trustedCollection) {
  console.error(
    'Log collection is disabled outside explicitly trusted CI/operator environments. Set TRUSTED_LOG_COLLECTION=true and CI=true or LOG_COLLECTION_TRUSTED=true.',
  );
  process.exit(2);
}

if (
  !/^\d+(?:s|m|h|d)$/.test(since) ||
  !Number.isInteger(tail) ||
  tail < 1 ||
  tail > 10000
) {
  console.error('Usage: npm run logs:collect -- [--since 24h] [--tail 500]');
  process.exit(2);
}

let output;
try {
  output = execFileSync(
    'docker',
    [
      'compose',
      '--profile',
      'e2b',
      '--profile',
      'staging',
      '--profile',
      'prod',
      'logs',
      '--no-color',
      '--timestamps',
      '--since',
      since,
      '--tail',
      String(tail),
      'dev',
      'staging',
      'prod',
      'e2b-api',
    ],
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
} catch (error) {
  const dockerError = [error.stderr, error.stdout]
    .filter(Boolean)
    .map((value) => (Buffer.isBuffer(value) ? value.toString('utf8') : value))
    .join('\n');
  const redaction = spawnSync(
    process.execPath,
    [join(root, 'scripts', 'redact-logs.mjs')],
    {
      input: dockerError,
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024,
    },
  );
  console.error('Could not collect Compose logs. Docker reported:');
  if (redaction.status === 0 && redaction.stdout.trim()) {
    console.error(redaction.stdout.trimEnd());
  } else {
    console.error('Docker output could not be safely redacted and was omitted.');
  }
  process.exit(error.status || 1);
}

// Redaction is applied before any logs are persisted or printed.
const redaction = spawnSync(
  process.execPath,
  [join(root, 'scripts', 'redact-logs.mjs')],
  {
    input: output,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  },
);
if (redaction.status !== 0) {
  console.error('Could not redact collected logs; refusing to persist them.');
  process.exit(redaction.status || 1);
}
const redacted = redaction.stdout;
const logsDir = join(root, 'logs');
mkdirSync(logsDir, { recursive: true });
const file = join(
  logsDir,
  `compose-${new Date().toISOString().replace(/[:.]/g, '-')}.log`,
);
writeFileSync(file, redacted, { encoding: 'utf8', mode: 0o600 });

const lines = redacted.split(/\r?\n/).filter(Boolean);
const httpCounts = new Map();
const serverErrors = [];
const errorLines = [];
for (const line of lines) {
  const statusMatch = line.match(/"[A-Z]+\s+\S+\s+HTTP\/[^" ]+"\s+(\d{3})\b/);
  if (statusMatch) {
    const status = Number(statusMatch[1]);
    httpCounts.set(status, (httpCounts.get(status) ?? 0) + 1);
    if (status >= 500) serverErrors.push(line);
  }
  if (/\b(error|fatal|panic|exception|failed)\b/i.test(line)) {
    errorLines.push(line);
  }
}

console.log(`Saved local Compose logs: ${file}`);
console.log(
  `Services queried: dev, staging, prod, e2b-api; window: ${since}; lines: ${lines.length}`,
);
console.log('HTTP response counts:');
console.log(
  httpCounts.size
    ? [...httpCounts]
        .sort(([a], [b]) => a - b)
        .map(([code, count]) => `  ${code}: ${count}`)
        .join('\n')
    : '  No access-log status codes found.',
);
console.log(`HTTP 5xx server errors: ${serverErrors.length}`);
for (const line of serverErrors.slice(-30)) console.log(line);
console.log(
  `Runtime/error-marker lines (may include expected security denials): ${errorLines.length}`,
);
for (const line of errorLines.slice(-30)) console.log(line);
if (errorLines.length > 30)
  console.log(
    `  ... ${errorLines.length - 30} earlier marked lines are in the saved local log.`,
  );
