import { createHash } from 'node:crypto';

const consumeScript = `
local rateCount = redis.call('INCR', KEYS[1])
if rateCount == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
if rateCount > tonumber(ARGV[2]) then
  return {1, redis.call('TTL', KEYS[1])}
end
local globalCount = redis.call('INCR', KEYS[2])
if globalCount == 1 then redis.call('EXPIRE', KEYS[2], ARGV[3]) end
if globalCount > tonumber(ARGV[4]) then return {2, redis.call('TTL', KEYS[2])} end
local clientCount = redis.call('INCR', KEYS[3])
if clientCount == 1 then redis.call('EXPIRE', KEYS[3], ARGV[3]) end
if clientCount > tonumber(ARGV[5]) then return {3, redis.call('TTL', KEYS[3])} end
return {0, 0}
`;

export function createSharedQuotaStore(
  client,
  {
    rateLimitWindowMs,
    rateLimitMax,
    maxDailyRequests,
    maxDailyClientRequests,
    namespace = 'e2b',
  },
) {
  return {
    async consume(clientAddress, now = new Date()) {
      const day = now.toISOString().slice(0, 10);
      const secondsUntilUtcReset = Math.max(
        1,
        Math.ceil(
          (Date.parse(`${day}T23:59:59.999Z`) + 1 - now.getTime()) / 1000,
        ),
      );
      const addressHash = createHash('sha256')
        .update(clientAddress)
        .digest('hex');
      const result = await client.eval(consumeScript, {
        keys: [
          `${namespace}:rate:${addressHash}`,
          `${namespace}:daily:${day}`,
          `${namespace}:daily-client:${day}:${addressHash}`,
        ],
        arguments: [
          String(Math.ceil(rateLimitWindowMs / 1000)),
          String(rateLimitMax),
          String(secondsUntilUtcReset),
          String(maxDailyRequests),
          String(maxDailyClientRequests),
        ],
      });
      const [code, ttl] = result.map(Number);
      if (code === 0) return null;
      if (code === 1)
        return { error: 'Rate limit exceeded', retryAfter: Math.max(1, ttl) };
      if (code === 2)
        return {
          error: 'Daily request budget reached',
          retryAfter: Math.max(1, ttl),
        };
      if (code === 3)
        return {
          error: 'Daily client quota reached',
          retryAfter: Math.max(1, ttl),
        };
      throw new Error('Unexpected shared quota response');
    },
  };
}
