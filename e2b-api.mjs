import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import * as Sentry from '@sentry/node';
import { createClient } from 'redis';
import { Sandbox } from '@e2b/code-interpreter';
import { createSharedQuotaStore } from './e2b-quota.mjs';

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
    sendDefaultPii: false,
  });
}

const port = Number(process.env.E2B_API_PORT || 3001);
const maxCodeLength = Number(process.env.E2B_MAX_CODE_LENGTH || 20_000);
const maxRequestBytes = Number(process.env.E2B_MAX_REQUEST_BYTES || 21_024);
const sandboxTimeoutMs = 60_000;
const rateLimitWindowMs = Number(
  process.env.E2B_RATE_LIMIT_WINDOW_MS || 60_000,
);
const rateLimitMax = Number(process.env.E2B_RATE_LIMIT_MAX || 10);
const maxConcurrentSandboxes = Number(process.env.E2B_MAX_CONCURRENT || 2);
const maxDailyRequests = Number(process.env.E2B_MAX_DAILY_REQUESTS || 100);
const maxDailyClientRequests = Number(
  process.env.E2B_MAX_DAILY_CLIENT_REQUESTS || 20,
);
const redisUrl = process.env.REDIS_URL;
const testMemoryQuota =
  process.env.NODE_ENV === 'test' && process.env.E2B_QUOTA_STORE === 'memory';
const allowedOrigins = new Set(
  (process.env.E2B_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);
let quotaStore;
let redisClient;
let activeSandboxes = 0;

const positiveInteger = (value) => Number.isSafeInteger(value) && value > 0;

for (const [name, value] of Object.entries({
  E2B_API_PORT: port,
  E2B_MAX_CODE_LENGTH: maxCodeLength,
  E2B_MAX_REQUEST_BYTES: maxRequestBytes,
  E2B_RATE_LIMIT_WINDOW_MS: rateLimitWindowMs,
  E2B_RATE_LIMIT_MAX: rateLimitMax,
  E2B_MAX_CONCURRENT: maxConcurrentSandboxes,
  E2B_MAX_DAILY_REQUESTS: maxDailyRequests,
  E2B_MAX_DAILY_CLIENT_REQUESTS: maxDailyClientRequests,
})) {
  if (!positiveInteger(value)) {
    throw new Error(`${name} must be a positive integer`);
  }
}

if (process.env.E2B_API_KEY && !redisUrl && !testMemoryQuota) {
  throw new Error(
    'REDIS_URL is required whenever E2B_API_KEY enables code execution',
  );
}
if (process.env.E2B_API_KEY && !process.env.E2B_API_ACCESS_TOKEN) {
  throw new Error(
    'E2B_API_ACCESS_TOKEN must be set whenever E2B_API_KEY enables code execution',
  );
}
if (
  process.env.E2B_API_KEY &&
  Buffer.byteLength(process.env.E2B_API_ACCESS_TOKEN || '') < 32
) {
  throw new Error('E2B_API_ACCESS_TOKEN must contain at least 32 bytes');
}
if (process.env.E2B_API_KEY && allowedOrigins.size === 0) {
  throw new Error(
    'E2B_ALLOWED_ORIGINS must list trusted local app origins whenever E2B_API_KEY enables code execution',
  );
}

const configuredAccessToken = process.env.E2B_API_ACCESS_TOKEN;
const tokenMatches = (authorization) => {
  if (!configuredAccessToken || !authorization?.startsWith('Bearer ')) {
    return false;
  }

  const provided = Buffer.from(authorization.slice('Bearer '.length));
  const expected = Buffer.from(configuredAccessToken);
  return (
    provided.length === expected.length && timingSafeEqual(provided, expected)
  );
};

const sendJson = (response, status, body, headers = {}) => {
  response.writeHead(status, headers).end(JSON.stringify(body));
};

if (process.env.E2B_API_KEY && testMemoryQuota) {
  const counters = new Map();
  quotaStore = {
    async consume(address, now = new Date()) {
      const secondsUntilReset = Math.max(
        1,
        Math.ceil(
          (Date.parse(`${now.toISOString().slice(0, 10)}T23:59:59.999Z`) +
            1 -
            now.getTime()) /
            1000,
        ),
      );
      const window = Math.floor(now.getTime() / rateLimitWindowMs);
      const keys = [
        `rate:${address}:${window}`,
        `daily:${now.toISOString().slice(0, 10)}`,
        `daily-client:${address}:${now.toISOString().slice(0, 10)}`,
      ];
      const limits = [rateLimitMax, maxDailyRequests, maxDailyClientRequests];
      for (let index = 0; index < keys.length; index += 1) {
        const count = (counters.get(keys[index]) ?? 0) + 1;
        counters.set(keys[index], count);
        if (count > limits[index]) {
          return {
            error: [
              'Rate limit exceeded',
              'Daily request budget reached',
              'Daily client quota reached',
            ][index],
            retryAfter:
              index === 0
                ? Math.ceil(rateLimitWindowMs / 1000)
                : secondsUntilReset,
          };
        }
      }
      return null;
    },
  };
}

const server = createServer(async (request, response) => {
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cache-Control', 'no-store');

  if (request.method === 'GET' && request.url === '/healthz') {
    sendJson(response, 200, { status: 'ok' });
    return;
  }

  if (request.method !== 'POST' || request.url !== '/api/e2b/run') {
    sendJson(response, 404, { error: 'Not found' });
    return;
  }

  if (!process.env.E2B_API_KEY) {
    sendJson(response, 503, { error: 'E2B_API_KEY is not configured' });
    return;
  }

  if (!tokenMatches(request.headers.authorization)) {
    sendJson(response, 401, { error: 'Unauthorized' });
    return;
  }

  const origin = request.headers.origin;
  if (!origin || !allowedOrigins.has(origin)) {
    sendJson(response, 403, { error: 'Origin is not allowed' });
    request.resume();
    return;
  }

  const clientAddress = request.headers['x-e2b-client-ip'];
  if (typeof clientAddress !== 'string' || clientAddress.length > 128) {
    sendJson(response, 403, {
      error: 'Trusted proxy client address is required',
    });
    request.resume();
    return;
  }
  try {
    const quota = await quotaStore.consume(clientAddress);
    if (quota) {
      sendJson(
        response,
        429,
        { error: quota.error },
        { 'Retry-After': String(quota.retryAfter) },
      );
      request.resume();
      return;
    }
  } catch {
    sendJson(response, 503, { error: 'Quota service unavailable' });
    request.resume();
    return;
  }

  if (
    request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !==
    'application/json'
  ) {
    sendJson(response, 415, { error: 'Content-Type must be application/json' });
    request.resume();
    return;
  }

  const declaredLength = Number(request.headers['content-length'] || 0);
  if (declaredLength > maxRequestBytes) {
    sendJson(response, 413, { error: 'Request body is too large' });
    request.resume();
    return;
  }

  const chunks = [];
  let bodyBytes = 0;
  for await (const chunk of request) {
    bodyBytes += chunk.length;
    if (bodyBytes > maxRequestBytes) {
      sendJson(response, 413, { error: 'Request body is too large' });
      return;
    }
    chunks.push(chunk);
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    sendJson(response, 400, { error: 'Expected a JSON body' });
    return;
  }

  const { code } = payload ?? {};
  if (
    typeof code !== 'string' ||
    code.trim().length === 0 ||
    code.length > maxCodeLength
  ) {
    sendJson(response, 400, {
      error: `code must be a non-empty string of at most ${maxCodeLength} characters`,
    });
    return;
  }

  if (activeSandboxes >= maxConcurrentSandboxes) {
    sendJson(
      response,
      429,
      { error: 'Sandbox capacity reached' },
      { 'Retry-After': '5' },
    );
    return;
  }

  activeSandboxes += 1;
  let sandbox;
  try {
    sandbox = await Sandbox.create({ timeoutMs: sandboxTimeoutMs });
    const execution = await sandbox.runCode(code);
    sendJson(response, 200, {
      stdout: execution.logs.stdout,
      stderr: execution.logs.stderr,
      results: execution.results.map((result) => result.text ?? null),
    });
  } catch {
    console.error('E2B execution failed');
    Sentry.captureMessage('E2B execution failed');
    if (!response.headersSent) {
      sendJson(response, 502, { error: 'E2B execution failed' });
    }
  } finally {
    if (sandbox) {
      await sandbox.kill().catch(() => {
        console.error('Failed to stop E2B sandbox');
        Sentry.captureMessage('Failed to stop E2B sandbox');
      });
    }
    activeSandboxes -= 1;
  }
});

server.requestTimeout = 15_000;
server.headersTimeout = 20_000;

if (process.env.E2B_API_KEY && redisUrl) {
  redisClient = createClient({ url: redisUrl });
  redisClient.on('error', () => {
    console.error('Redis quota store connection error');
  });
  await redisClient.connect();
  quotaStore = createSharedQuotaStore(redisClient, {
    rateLimitWindowMs,
    rateLimitMax,
    maxDailyRequests,
    maxDailyClientRequests,
  });
}

server.listen(port, '0.0.0.0', () => {
  console.log(`E2B API listening on port ${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    server.close();
    if (redisClient?.isOpen) await redisClient.quit();
    process.exit(0);
  });
}
