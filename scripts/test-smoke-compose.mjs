#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const projectName = `gitprofile-smoke-${process.pid}`;
const composeArgs = [
  'compose',
  '--project-name',
  projectName,
  '-f',
  'docker-compose.yml',
  '--profile',
  'staging',
  '--profile',
  'prod',
];
const tlsComposeArgs = [
  'compose',
  '--project-name',
  projectName,
  '-f',
  'docker-compose.tls.yml',
];

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, {
    cwd: root,
    env,
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(result.error.message);
    return 1;
  }
  return result.status ?? 1;
}

function publishedDockerPorts() {
  const result = spawnSync('docker', ['ps', '--format', '{{.Ports}}'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(
      result.stderr || 'Unable to inspect published Docker ports',
    );
  }
  return new Set(
    Array.from(result.stdout.matchAll(/127\.0\.0\.1:(\d+)->/g), (match) =>
      Number(match[1]),
    ),
  );
}

function choosePorts(usedPorts) {
  const selected = [];
  let candidate = 20000 + (process.pid % 20000);
  while (selected.length < portNames.length) {
    if (!usedPorts.has(candidate)) selected.push(candidate);
    candidate += 1;
    if (candidate > 60000) candidate = 20000;
  }
  return selected;
}

const portNames = [
  'DEV_HOST_PORT',
  'STAGING_HTTP_HOST_PORT',
  'STAGING_HTTPS_HOST_PORT',
  'PROD_HTTP_HOST_PORT',
  'PROD_HTTPS_HOST_PORT',
];

let exitCode = 1;
let composeStarted = false;

try {
  const ports = choosePorts(publishedDockerPorts());
  const env = {
    ...process.env,
    DEV_HOST_PORT: String(ports[0]),
    STAGING_HTTP_HOST_PORT: String(ports[1]),
    STAGING_HTTPS_HOST_PORT: String(ports[2]),
    PROD_HTTP_HOST_PORT: String(ports[3]),
    PROD_HTTPS_HOST_PORT: String(ports[4]),
  };

  const startDevCode = run(
    'docker',
    [
      ...composeArgs,
      'up',
      '--pull',
      'always',
      '--detach',
      '--build',
      '--wait',
      '--wait-timeout',
      '180',
      'dev',
    ],
    env,
  );
  composeStarted = true;

  const startTlsCode =
    startDevCode === 0
      ? run(
          'docker',
          [
            ...tlsComposeArgs,
            'up',
            '--pull',
            'always',
            '--detach',
            '--build',
            '--wait',
            '--wait-timeout',
            '180',
            'staging',
            'prod',
          ],
          env,
        )
      : startDevCode;

  if (startTlsCode === 0) {
    env.DEV_URL = `http://127.0.0.1:${ports[0]}/`;
    env.STAGING_URL = `https://127.0.0.1:${ports[2]}/`;
    env.PROD_URL = `https://127.0.0.1:${ports[4]}/`;
    exitCode = run(
      process.execPath,
      [
        'node_modules/vitest/vitest.mjs',
        'run',
        '--config',
        'vitest.external.config.ts',
        'tests/smoke.test.mjs',
      ],
      env,
    );
  } else {
    exitCode = startTlsCode;
  }
} catch (error) {
  console.error(error.message);
  exitCode = 1;
} finally {
  if (composeStarted) {
    const cleanupTlsCode = run('docker', [
      ...tlsComposeArgs,
      'down',
      '--volumes',
      '--remove-orphans',
    ]);
    const cleanupCode = run('docker', [
      ...composeArgs,
      'down',
      '--volumes',
      '--remove-orphans',
    ]);
    if (cleanupTlsCode !== 0 && exitCode === 0) exitCode = cleanupTlsCode;
    if (cleanupCode !== 0 && exitCode === 0) exitCode = cleanupCode;
  }
}

process.exitCode = exitCode;
