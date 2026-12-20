import { Router } from "express";
import crypto from "node:crypto";
import { Request, Response } from "express";

import { runComfyText } from "./comfy-text.ts";
import { quakePrompt } from "./quake-prompt.ts";
import { quakeflow } from "./quake-flow.ts";
import { withLock } from "./redis-mutex.ts";
import { redisClient } from "../express_app.ts";

const FEED_KEY = "quake:feed";
const LOCK_KEY = "quake:lock";
const COOLDOWN_KEY = "quake:cooldown";

const MAX_POSTS = 1000;
const LOCK_TTL_SEC = 180;
const COOLDOWN_SEC = 5;

export interface QuakePost {
  id: string;
  promptHeader: string;
  text: string;
  createdAt: number;
}

const router = Router();

async function generateIntoBuffer(count = 1): Promise<QuakePost | null> {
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

      await redisClient
        .multi()
        .lPush(FEED_KEY, JSON.stringify(post))
        .lTrim(FEED_KEY, 0, MAX_POSTS - 1)
        .exec();

      lastPost = post;
    }

    await redisClient.set(COOLDOWN_KEY, "1", { EX: COOLDOWN_SEC });
    return lastPost;
  } catch (err) {
    console.error("[quake] generation failed:", err);
    return lastPost;
  }
}

/** Fire-and-forget background refresh if cooldown has expired */
async function maybeTrickleGenerate() {
  const onCooldown = await redisClient.exists(COOLDOWN_KEY);
  if (!onCooldown) {
    void withLock(generateIntoBuffer, LOCK_KEY, LOCK_TTL_SEC, [5]);
  }
}

/**
 * GET /api/cdi/quake?offset=0&limit=10
 */
async function quakeMain(req: Request, res: Response) {
  try {
    const offset = Math.max(0, Number.parseInt(String(req.query.offset ?? "0"), 10) || 0);
    const limit = Math.min(25, Math.max(1, Number.parseInt(String(req.query.limit ?? "10"), 10) || 10));

    let total = await redisClient.lLen(FEED_KEY);

    if (total === 0) {
      // cold start, if redis has no posts
      await withLock(generateIntoBuffer, LOCK_KEY, LOCK_TTL_SEC, [1]);
      total = await redisClient.lLen(FEED_KEY);
      if (total > 0) {
        // generate some extras in the background
        void withLock(generateIntoBuffer, LOCK_KEY, LOCK_TTL_SEC, [10]);
      }
    } else {
      // generate another one for future use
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
    let raw = await redisClient.lRange(FEED_KEY, start, end);

    if (raw.length < limit && total > raw.length) {
      const remainder = await redisClient.lRange(FEED_KEY, 0, limit - raw.length - 1);
      raw = [...raw, ...remainder];
    }

    const posts = raw.map((item) => JSON.parse(item) as QuakePost);
    res.json({ posts, total, nextOffset: offset + posts.length });
  } catch (err) {
    console.error("[quake] error:", err);
    res.status(500).json({ message: "quake problem", err });
  }
}
router.get("/", quakeMain);

export {
  router as rt_quake,
};
