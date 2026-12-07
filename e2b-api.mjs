import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import * as Sentry from '@sentry/node';
import { Sandbox } from '@e2b/code-interpreter';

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
const rateLimitWindowMs = Number(process.env.E2B_RATE_LIMIT_WINDOW_MS || 60_000);
const rateLimitMax = Number(process.env.E2B_RATE_LIMIT_MAX || 10);
const maxConcurrentSandboxes = Number(process.env.E2B_MAX_CONCURRENT || 2);
const maxRateLimitClients = 10_000;
const rateLimitClients = new Map();
let activeSandboxes = 0;

const positiveInteger = (value) => Number.isSafeInteger(value) && value > 0;

for (const [name, value] of Object.entries({
  E2B_API_PORT: port,
  E2B_MAX_CODE_LENGTH: maxCodeLength,
  E2B_MAX_REQUEST_BYTES: maxRequestBytes,
  E2B_RATE_LIMIT_WINDOW_MS: rateLimitWindowMs,
  E2B_RATE_LIMIT_MAX: rateLimitMax,
  E2B_MAX_CONCURRENT: maxConcurrentSandboxes,
})) {
  if (!positiveInteger(value)) {
    throw new Error(`${name} must be a positive integer`);
  }
}

if (process.env.E2B_API_KEY && !process.env.E2B_API_ACCESS_TOKEN) {
  throw new Error(
    'E2B_API_ACCESS_TOKEN must be set whenever E2B_API_KEY enables code execution',
  );
}

const configuredAccessToken = process.env.E2B_API_ACCESS_TOKEN;
const tokenMatches = (authorization) => {
  if (!configuredAccessToken || !authorization?.startsWith('Bearer ')) {
    return false;
  }

  const provided = Buffer.from(authorization.slice('Bearer '.length));
  const expected = Buffer.from(configuredAccessToken);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
};

const sendJson = (response, status, body, headers = {}) => {
  response.writeHead(status, headers).end(JSON.stringify(body));
};

const isRateLimited = (clientAddress, now = Date.now()) => {
  const current = rateLimitClients.get(clientAddress);
  if (!current || now - current.startedAt >= rateLimitWindowMs) {
    if (!current && rateLimitClients.size >= maxRateLimitClients) {
      for (const [address, entry] of rateLimitClients) {
        if (now - entry.startedAt >= rateLimitWindowMs) {
          rateLimitClients.delete(address);
        }
      }
      if (rateLimitClients.size >= maxRateLimitClients) return true;
    }
    rateLimitClients.set(clientAddress, { startedAt: now, count: 1 });
    return false;
  }

  if (current.count >= rateLimitMax) return true;
  current.count += 1;
  return false;
};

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

  const clientAddress = request.socket.remoteAddress || 'unknown';
  if (isRateLimited(clientAddress)) {
    sendJson(
      response,
      429,
      { error: 'Rate limit exceeded' },
      { 'Retry-After': String(Math.ceil(rateLimitWindowMs / 1000)) },
    );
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
    sendJson(response, 429, { error: 'Sandbox capacity reached' }, { 'Retry-After': '5' });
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
  } catch (error) {
    console.error('E2B execution failed:', error);
    Sentry.captureException(error);
    if (!response.headersSent) {
      sendJson(response, 502, { error: 'E2B execution failed' });
    }
  } finally {
    if (sandbox) {
      await sandbox.kill().catch((error) => {
        console.error('Failed to stop E2B sandbox:', error);
        Sentry.captureException(error);
      });
    }
    activeSandboxes -= 1;
  }
});

server.requestTimeout = 15_000;
server.headersTimeout = 20_000;
server.listen(port, '0.0.0.0', () => {
  console.log(`E2B API listening on port ${port}`);
});
