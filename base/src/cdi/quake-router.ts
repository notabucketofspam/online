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
const LOCK_TTL_SEC = 60;
const COOLDOWN_SEC = 1;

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

      if (looksLikeCodeComments(text)) {
        // try again, loser
        --i;
        continue;
      } else {
        // high-quality content
        await redisClient
          .multi()
          .lPush(FEED_KEY, JSON.stringify(post))
          .lTrim(FEED_KEY, 0, MAX_POSTS - 1)
          .exec();

        lastPost = post;
      }
    }

    await redisClient.set(COOLDOWN_KEY, "1", {
      expiration: { type: 'EX', value: COOLDOWN_SEC }
    });
    return lastPost;
  } catch (err) {
    console.error("[quake] generation failed:", err);
    return lastPost;
  }
}

const CODE_COMMENT_RE =
  /\b(event listener|the dom|innerhtml|empty array|document\.|queryselector|onload|console\.log|add all events|page is fully loaded|before the page|button event|prevent the browser)\b/gi;

/**this is how we filter out the code comments from our messages*/
function looksLikeCodeComments(text: string): boolean {
  const hits = new Set(
    [...text.matchAll(CODE_COMMENT_RE)].map((m) => m[0].toLowerCase())
  );
  // 2+ distinct DOM/JS plumbing phrases is almost always a comment dump
  if (hits.size >= 2) return true;

  // Fallback: 1 hit + mostly short, uncapitalized lines
  if (hits.size === 1) {
    const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const lowercaseStarts = lines.filter((l) => /^[a-z]/.test(l)).length;
    if (lines.length >= 4 && lowercaseStarts / lines.length >= 0.7) {
      return true;
    }
  }

  return false;
}

/** Fire-and-forget background refresh if cooldown has expired */
async function maybeTrickleGenerate() {
  const onCooldown = await redisClient.exists(COOLDOWN_KEY);
  if (!onCooldown) {
    void withLock(generateIntoBuffer, LOCK_KEY, LOCK_TTL_SEC, [3]);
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

    if (offset >= total) {
      // You have read everything there is to read
      res.status(202).json({ posts: [], total, retryAfterMs: 3000 });
      return;
    }

    const raw = await redisClient.lRange(FEED_KEY, offset, offset + limit - 1);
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
