import { afterAll, beforeAll, expect, test } from 'vitest';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const apiPath = fileURLToPath(new URL('../e2b-api.mjs', import.meta.url));
let child;
let baseUrl;
let childOutput = '';
const accessToken = 'test-client-access-token-with-at-least-32-bytes';

async function getFreePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

beforeAll(async () => {
  const port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env,
    E2B_API_PORT: String(port),
    E2B_RATE_LIMIT_MAX: '2',
    E2B_RATE_LIMIT_WINDOW_MS: '60000',
    NODE_ENV: 'test',
    E2B_QUOTA_STORE: 'memory',
  };
  delete env.E2B_API_KEY;
  delete env.E2B_API_ACCESS_TOKEN;
  delete env.SENTRY_DSN;
  child = spawn(process.execPath, [apiPath], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.setEncoding('utf8').on('data', (data) => {
    childOutput += data;
  });
  child.stderr.setEncoding('utf8').on('data', (data) => {
    childOutput += data;
  });

  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`E2B API exited before listening:\n${childOutput}`);
    }
    try {
      const response = await fetch(`${baseUrl}/healthz`);
      if (response.ok) return;
    } catch {
      // The child may need a moment to initialize its HTTP listener.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`E2B API did not become ready:\n${childOutput}`);
}, 15_000);

afterAll(() => {
  if (child && child.exitCode === null) child.kill();
});

test('health endpoint returns JSON status', async () => {
  const response = await fetch(`${baseUrl}/healthz`);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toContain('application/json');
  expect(await response.json()).toEqual({ status: 'ok' });
});

test('unknown routes return JSON 404', async () => {
  const response = await fetch(`${baseUrl}/not-a-route`);
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: 'Not found' });
});

test('execution endpoint reports missing server key as 503', async () => {
  const response = await fetch(`${baseUrl}/api/e2b/run`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: '1 + 1' }),
  });
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    error: 'E2B_API_KEY is not configured',
  });
});

test('enabled execution refuses to start without a shared persistent quota store', async () => {
  const port = await getFreePort();
  const env = {
    ...process.env,
    E2B_API_PORT: String(port),
    E2B_API_KEY: 'server-key-for-quota-store-test',
  };
  delete env.REDIS_URL;
  delete env.E2B_API_ACCESS_TOKEN;
  const result = await new Promise((resolve) => {
    const failedChild = spawn(process.execPath, [apiPath], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    failedChild.stderr.setEncoding('utf8').on('data', (data) => {
      output += data;
    });
    failedChild.on('close', (code) => resolve({ code, output }));
  });
  expect(result.code).not.toBe(0);
  expect(result.output).toContain('REDIS_URL is required');
});

test('execution refuses to start without a client token when server key exists', async () => {
  const port = await getFreePort();
  const env = {
    ...process.env,
    E2B_API_PORT: String(port),
    E2B_API_KEY: 'server-key-for-startup-test',
    REDIS_URL: 'redis://127.0.0.1:6379',
  };
  delete env.E2B_API_ACCESS_TOKEN;
  delete env.E2B_ALLOWED_ORIGINS;
  const result = await new Promise((resolve) => {
    const failedChild = spawn(process.execPath, [apiPath], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    failedChild.stderr.setEncoding('utf8').on('data', (data) => {
      output += data;
    });
    failedChild.on('close', (code) => resolve({ code, output }));
  });
  expect(result.code).not.toBe(0);
  expect(result.output).toContain('E2B_API_ACCESS_TOKEN must be set');
});

test('execution refuses to start without an allowed origin when enabled', async () => {
  const port = await getFreePort();
  const env = {
    ...process.env,
    E2B_API_PORT: String(port),
    E2B_API_KEY: 'server-key-for-origin-startup-test',
    REDIS_URL: 'redis://127.0.0.1:6379',
    E2B_API_ACCESS_TOKEN: accessToken,
  };
  delete env.E2B_ALLOWED_ORIGINS;
  const result = await new Promise((resolve) => {
    const failedChild = spawn(process.execPath, [apiPath], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    failedChild.stderr.setEncoding('utf8').on('data', (data) => {
      output += data;
    });
    failedChild.on('close', (code) => resolve({ code, output }));
  });
  expect(result.code).not.toBe(0);
  expect(result.output).toContain(
    'E2B_ALLOWED_ORIGINS must list trusted local app origins',
  );
});

test('configured execution requires bearer authentication and JSON', async () => {
  const port = await getFreePort();
  const env = {
    ...process.env,
    E2B_API_PORT: String(port),
    E2B_API_KEY: 'server-key-for-auth-test',
    E2B_API_ACCESS_TOKEN: accessToken,
    E2B_ALLOWED_ORIGINS: 'http://localhost:5173',
    E2B_MAX_REQUEST_BYTES: '1024',
    NODE_ENV: 'test',
    E2B_QUOTA_STORE: 'memory',
  };
  delete env.SENTRY_DSN;
  const authenticatedChild = spawn(process.execPath, [apiPath], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  authenticatedChild.stdout.setEncoding('utf8').on('data', (data) => {
    output += data;
  });
  authenticatedChild.stderr.setEncoding('utf8').on('data', (data) => {
    output += data;
  });

  try {
    const authenticatedUrl = `http://127.0.0.1:${port}`;
    const deadline = Date.now() + 10_000;
    let ready = false;
    while (Date.now() < deadline) {
      if (authenticatedChild.exitCode !== null) {
        throw new Error(`Authenticated API exited early:\n${output}`);
      }
      try {
        const health = await fetch(`${authenticatedUrl}/healthz`);
        if (health.ok) {
          ready = true;
          break;
        }
      } catch {
        // Wait for the temporary test server to bind.
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(ready).toBe(true);

    const unauthorized = await fetch(`${authenticatedUrl}/api/e2b/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: '1 + 1' }),
    });
    expect(unauthorized.status).toBe(401);

    const forbiddenOrigin = await fetch(`${authenticatedUrl}/api/e2b/run`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${accessToken}`,
        origin: 'https://attacker.example',
        'x-e2b-client-ip': '127.0.0.1',
      },
      body: JSON.stringify({ code: '1 + 1' }),
    });
    expect(forbiddenOrigin.status).toBe(403);

    const wrongToken = await fetch(`${authenticatedUrl}/api/e2b/run`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer incorrect-token',
      },
      body: JSON.stringify({ code: '1 + 1' }),
    });
    expect(wrongToken.status).toBe(401);

    const unsupportedType = await fetch(`${authenticatedUrl}/api/e2b/run`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        origin: 'http://localhost:5173',
        'x-e2b-client-ip': '127.0.0.1',
        'content-type': 'text/plain',
      },
      body: 'code',
    });
    expect(unsupportedType.status).toBe(415);

    const tooLarge = await fetch(`${authenticatedUrl}/api/e2b/run`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        origin: 'http://localhost:5173',
        'x-e2b-client-ip': '127.0.0.1',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ code: 'x'.repeat(2_000) }),
    });
    expect(tooLarge.status).toBe(413);
  } finally {
    authenticatedChild.kill();
  }
});

test('execution enforces the daily request budget', async () => {
  const port = await getFreePort();
  const env = {
    ...process.env,
    E2B_API_PORT: String(port),
    E2B_API_KEY: 'server-key-for-daily-budget-test',
    E2B_API_ACCESS_TOKEN: accessToken,
    E2B_ALLOWED_ORIGINS: 'http://localhost:5173',
    E2B_MAX_DAILY_REQUESTS: '1',
    E2B_RATE_LIMIT_MAX: '10',
    NODE_ENV: 'test',
    E2B_QUOTA_STORE: 'memory',
  };
  delete env.SENTRY_DSN;
  const budgetChild = spawn(process.execPath, [apiPath], {
    env,
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const budgetUrl = `http://127.0.0.1:${port}`;

  try {
    const deadline = Date.now() + 10_000;
    let ready = false;
    while (Date.now() < deadline) {
      if (budgetChild.exitCode !== null)
        throw new Error('Budget API exited early');
      try {
        const health = await fetch(`${budgetUrl}/healthz`);
        if (health.ok) {
          ready = true;
          break;
        }
      } catch {
        // Wait for the temporary test server to bind.
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(ready).toBe(true);

    const request = () =>
      fetch(`${budgetUrl}/api/e2b/run`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          origin: 'http://localhost:5173',
          'x-e2b-client-ip': '127.0.0.1',
          'content-type': 'application/json',
        },
        body: 'not-json',
      });
    const first = await request();
    expect(first.status).toBe(400);
    const second = await request();
    expect(second.status).toBe(429);
    expect(await second.json()).toEqual({
      error: 'Daily request budget reached',
    });
  } finally {
    budgetChild.kill();
  }
});

test('shared quotas enforce per-client daily limits', async () => {
  const port = await getFreePort();
  const env = {
    ...process.env,
    E2B_API_PORT: String(port),
    E2B_API_KEY: 'server-key-for-client-quota-test',
    E2B_API_ACCESS_TOKEN: accessToken,
    E2B_ALLOWED_ORIGINS: 'http://localhost:5173',
    E2B_MAX_DAILY_CLIENT_REQUESTS: '1',
    E2B_MAX_DAILY_REQUESTS: '10',
    NODE_ENV: 'test',
    E2B_QUOTA_STORE: 'memory',
  };
  delete env.SENTRY_DSN;
  const quotaChild = spawn(process.execPath, [apiPath], {
    env,
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const quotaUrl = `http://127.0.0.1:${port}`;

  try {
    const deadline = Date.now() + 10_000;
    let ready = false;
    while (Date.now() < deadline) {
      if (quotaChild.exitCode !== null)
        throw new Error('Client quota API exited early');
      try {
        const health = await fetch(`${quotaUrl}/healthz`);
        if (health.ok) {
          ready = true;
          break;
        }
      } catch {
        // Wait for the temporary test server to bind.
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(ready).toBe(true);
    const request = () =>
      fetch(`${quotaUrl}/api/e2b/run`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          origin: 'http://localhost:5173',
          'x-e2b-client-ip': '127.0.0.1',
          'content-type': 'application/json',
        },
        body: 'not-json',
      });
    expect((await request()).status).toBe(400);
    const second = await request();
    expect(second.status).toBe(429);
    expect(await second.json()).toEqual({
      error: 'Daily client quota reached',
    });
  } finally {
    quotaChild.kill();
  }
});

test('execution rate-limits authenticated requests before launching sandboxes', async () => {
  const port = await getFreePort();
  const env = {
    ...process.env,
    E2B_API_PORT: String(port),
    E2B_API_KEY: 'server-key-for-rate-limit-test',
    E2B_API_ACCESS_TOKEN: accessToken,
    E2B_ALLOWED_ORIGINS: 'http://localhost:5173',
    E2B_RATE_LIMIT_MAX: '1',
    E2B_RATE_LIMIT_WINDOW_MS: '60000',
    NODE_ENV: 'test',
    E2B_QUOTA_STORE: 'memory',
  };
  delete env.SENTRY_DSN;
  const limitedChild = spawn(process.execPath, [apiPath], {
    env,
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const limitedUrl = `http://127.0.0.1:${port}`;

  try {
    const deadline = Date.now() + 10_000;
    let ready = false;
    while (Date.now() < deadline) {
      if (limitedChild.exitCode !== null)
        throw new Error('Rate-limit API exited early');
      try {
        const health = await fetch(`${limitedUrl}/healthz`);
        if (health.ok) {
          ready = true;
          break;
        }
      } catch {
        // Wait for the temporary test server to bind.
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(ready).toBe(true);

    const request = () =>
      fetch(`${limitedUrl}/api/e2b/run`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          origin: 'http://localhost:5173',
          'x-e2b-client-ip': '127.0.0.1',
          'content-type': 'application/json',
        },
        body: 'not-json',
      });
    const first = await request();
    expect(first.status).toBe(400);
    const second = await request();
    expect(second.status).toBe(429);
    expect(second.headers.get('retry-after')).toBe('60');
  } finally {
    limitedChild.kill();
  }
});
