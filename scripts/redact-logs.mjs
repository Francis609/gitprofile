#!/usr/bin/env node
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);

const output = Buffer.concat(chunks)
  .toString('utf8')
  .replace(
    /((?:E2B_API_KEY|E2B_API_ACCESS_TOKEN|REDIS_URL|SENTRY_DSN|VITE_SENTRY_DSN|(?:api[_-]?key|access[_-]?token|authorization|password|secret|token))\s*[=:]\s*)(?:Bearer\s+)?[^\s,;"']+/gi,
    '$1[REDACTED]',
  )
  .replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]+=*/gi, '$1[REDACTED]')
  .replace(/(https?:\/\/)[^\s/@:]+:[^\s/@]+@/gi, '$1[REDACTED]@')
  .replace(
    /([?&](?:access_token|api_key|key|token|secret|password)=)[^&#\s]+/gi,
    '$1[REDACTED]',
  )
  .replace(
    /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16})\b/g,
    '[REDACTED_TOKEN]',
  )
  .replace(
    /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    '[REDACTED_JWT]',
  );

process.stdout.write(output);
