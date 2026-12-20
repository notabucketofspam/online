import { Router } from "express";
import crypto from "node:crypto";
import type { RedisClientType } from "redis";

import { runComfyText } from "./comfy-text.ts";
import { quakePrompt } from "./quake-prompt.ts";
import { quakeflow } from "./quake-flow.ts";

const FEED_KEY = "quake:feed";
const LOCK_KEY = "quake:lock";
const COOLDOWN_KEY = "quake:cooldown";

const MAX_POSTS = 1000;
const LOCK_TTL_SEC = 180;
const COOLDOWN_SEC = 5;

// Atomic unlock: only delete the lock if we still own the token
const UNLOCK_LUA = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  else
    return 0
  end
`;

export interface QuakePost {
  id: string;
  promptHeader: string;
  text: string;
  createdAt: number;
}

export function createQuakeRouter(redis: RedisClientType) {
  const router = Router();

  async function generateIntoBuffer(count = 1): Promise<QuakePost | null> {
    const token = crypto.randomUUID();
    const acquired = await redis.set(LOCK_KEY, token, { NX: true, EX: LOCK_TTL_SEC });
    if (!acquired) return null; // another job is already running

    let lastPost: QuakePost | null = null;
    try {
      for (let i = 0; i < count; i++) {
        const promptHeader = quakePrompt();
        const isLast = i === count - 1;

        const text = await runComfyText(promptHeader, {
          releaseAfter: isLast,
          workflow: quakeflow,
          GENERATE_NODE_ID: "7",
          "OUTPUT_NODE_ID": "8",
        });
        if (!text) continue;

        const post: QuakePost = {
          id: crypto.randomUUID(),
          promptHeader,
          text,
          createdAt: Date.now(),
        };

        await redis
          .multi()
          .lPush(FEED_KEY, JSON.stringify(post))
          .lTrim(FEED_KEY, 0, MAX_POSTS - 1)
          .exec();

        lastPost = post;
      }

      await redis.set(COOLDOWN_KEY, "1", { EX: COOLDOWN_SEC });
      return lastPost;
    } catch (err) {
      console.error("[quake] generation failed:", err);
      return lastPost;
    } finally {
      await redis.eval(UNLOCK_LUA, { keys: [LOCK_KEY], arguments: [token] });
    }
  }

  /** Fire-and-forget background refresh if cooldown has expired */
  async function maybeTrickleGenerate() {
    const onCooldown = await redis.exists(COOLDOWN_KEY);
    if (!onCooldown) {
      void generateIntoBuffer(1);
    }
  }

  // GET /api/cdi/quake?offset=0&limit=10
  router.get("/", async (req, res) => {
    const offset = Math.max(0, Number.parseInt(String(req.query.offset ?? "0"), 10) || 0);
    const limit = Math.min(25, Math.max(1, Number.parseInt(String(req.query.limit ?? "10"), 10) || 10));

    let total = await redis.lLen(FEED_KEY);

    // Cold start: if Redis is completely empty, generate 1 post synchronously
    // so the first visitor gets content, then seed a few more in the background
    if (total === 0) {
      await generateIntoBuffer(1);
      total = await redis.lLen(FEED_KEY);
      if (total > 0) void generateIntoBuffer(4);
    } else {
      void maybeTrickleGenerate();
    }

    if (total === 0) {
      // Another request holds the cold-start lock; tell the client to retry shortly
      res.status(202).json({ posts: [], total: 0, retryAfterMs: 3000 });
      return;
    }

    // Wrap around the ring buffer if the user scrolls past the end
    const start = offset % total;
    const end = start + limit - 1;
    let raw = await redis.lRange(FEED_KEY, start, end);

    if (raw.length < limit && total > raw.length) {
      const remainder = await redis.lRange(FEED_KEY, 0, limit - raw.length - 1);
      raw = [...raw, ...remainder];
    }

    const posts = raw.map((item) => JSON.parse(item) as QuakePost);
    res.json({ posts, total, nextOffset: offset + posts.length });
  });

  return router;
}
