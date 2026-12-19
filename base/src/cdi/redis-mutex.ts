import crypto from "node:crypto";
import type { RedisClientType } from "redis";

const UNLOCK_LUA = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  else
    return 0
  end
`;

export type LockResult<T> =
  | { acquired: true; value: T }
  | { acquired: false };

/**
 * Runs `fn` exclusively under `lockKey`.
 * If another caller already holds the lock, returns `{ acquired: false }` immediately.
 */
export async function withRedisLock<T>(
  redis: RedisClientType,
  lockKey: string,
  ttlSeconds: number,
  fn: () => Promise<T>
): Promise<LockResult<T>> {
  const token = crypto.randomUUID();
  const ok = await redis.set(lockKey, token, { NX: true, EX: ttlSeconds });

  if (ok !== "OK") {
    return { acquired: false };
  }

  try {
    const value = await fn();
    return { acquired: true, value };
  } finally {
    await redis.eval(UNLOCK_LUA, { keys: [lockKey], arguments: [token] }).catch((err) => {
      console.error(`[redis-mutex] failed to release ${lockKey}:`, err);
    });
  }
}
