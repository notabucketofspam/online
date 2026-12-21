import crypto from "node:crypto";
import { redisClient } from "../express_app.ts";

const UNLOCK_LUA = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  else
    return 0
  end
`;

export type ContentFn<T> = (...x: any[]) => Promise<T | null>;

/**
 * Create a lock before running content_fn, release once we have content.
 * @param content_fn a function that takes a long time to run
 * @param lockname the name of the lock
 * @param ttl how many seconds until this guy dies
 * @param cfn_args arguments to pass to the content function
 * @returns the content, or maybe null
 */
export async function withLock<T>(content_fn: ContentFn<T>, lockname: string, ttl: number = 200, cfn_args: any[] = []): Promise<T | null> {
  let content: T | null = null;
  const token = crypto.randomUUID();
  const ok = await redisClient.set(lockname, token, {
    condition: 'NX',
    expiration: { type: 'EX', value: ttl }
  });

  if (ok === "OK") try {
    content = await content_fn(...cfn_args);
  } finally {
    await redisClient.eval(UNLOCK_LUA, { keys: [lockname], arguments: [token] })
      .catch((err) => {
        console.error(`[redis-mutex] failed to release ${lockname}:`, err);
      });
  }
  return content;
}
