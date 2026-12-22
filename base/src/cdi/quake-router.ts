import { Router } from "express";
import crypto from "node:crypto";
import { Request, Response } from "express";

import { runComfyText } from "./comfy-text.ts";
import { quakePrompt } from "./quake-prompt.ts";
import { quake_llama32, quake_gemma4 } from "./quake-flow.ts";
import { withLock } from "./redis-mutex.ts";
import { redisClient } from "../express_app.ts";
import { gamble } from "../util_dump.ts";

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

      const whichWorkflow = gamble(2) ? quake_llama32 : quake_gemma4;

      const text = await runComfyText(promptHeader, {
        releaseAfter: isLast,
        workflow: whichWorkflow,
        GENERATE_NODE_ID: "7",
        OUTPUT_NODE_ID: "8",
      });
      if (!text) continue;

      const post: QuakePost = {
        id: crypto.randomUUID(),
        promptHeader,
        text: trimIncompleteEnding(text),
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

/** Fire-and-forget background refresh if cooldown has expired */
async function maybeTrickleGenerate() {
  const onCooldown = await redisClient.exists(COOLDOWN_KEY);
  if (!onCooldown) {
    void withLock(generateIntoBuffer, LOCK_KEY, LOCK_TTL_SEC, [1]);
  }
}

/**
 * GET /api/cdi/quake?offset=0&limit=10
 */
async function quakeMain(req: Request, res: Response) {
  try {
    const limit = Math.min(25, Math.max(1, Number.parseInt(String(req.query.limit ?? "10"), 10) || 10));
    const before = typeof req.query.before === "string" ? req.query.before : "";
    const after = typeof req.query.after === "string" ? req.query.after : "";

    let total = await redisClient.lLen(FEED_KEY);

    if (total === 0) {
      // cold start, if redis has no posts
      await withLock(generateIntoBuffer, LOCK_KEY, LOCK_TTL_SEC, [1]);
      total = await redisClient.lLen(FEED_KEY);
      if (total > 0) {
        // generate some extras in the background
        void withLock(generateIntoBuffer, LOCK_KEY, LOCK_TTL_SEC, [2]);
      }
    } else {
      // generate another one for future use
      void maybeTrickleGenerate();
    }

    if (total === 0) {
      // You have read everything there is to read
      res.status(202).json({ posts: [], total, retryAfterMs: 3000 });
      return;
    }

    // Mode 1: User already reached the bottom and is waiting for newly generated posts
    if (after) {
      const raw = await redisClient.lRange(FEED_KEY, 0, -1);
      const idx = raw.findIndex((s) => s.includes(after));

      // Still at index 0 -> nothing new has finished generating yet
      if (idx === 0) {
        res.status(202).json({ posts: [], total, retryAfterMs: 4000 });
        return;
      }

      // Grab up to `limit` posts newer than `after` (or newest `limit` if `after` was trimmed)
      const slice = idx === -1 ? raw.slice(0, limit) : raw.slice(Math.max(0, idx - limit), idx);
      // Reverse so newly generated posts append in generation order
      const posts = slice.reverse().map((s) => JSON.parse(s) as QuakePost);
      res.json({ posts, total, hasMoreOlder: false });
      return;
    }

    // Mode 2: Initial load or scrolling backward through existing posts
    const raw = await redisClient.lRange(FEED_KEY, 0, -1);
    let start = 0;

    if (before) {
      const idx = raw.findIndex((s) => s.includes(before));
      if (idx === -1 || idx + 1 >= raw.length) {
        // No older posts left—tell the client to switch to `after` mode
        res.json({ posts: [], total, hasMoreOlder: false });
        return;
      }
      start = idx + 1;
    }

    const slice = raw.slice(start, start + limit);
    const posts = slice.map((s) => JSON.parse(s) as QuakePost);
    const hasMoreOlder = start + slice.length < raw.length;

    res.json({ posts, total, hasMoreOlder });
  } catch (err) {
    console.error("[quake] error:", err);
    res.status(500).json({ message: "quake problem", err });
  }
}
router.get("/", quakeMain);

export {
  router as rt_quake,
};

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

function trimIncompleteEnding(text: string): string {
  const trimmed = text.trim();
  if (/[.!?)"'™]$/.test(trimmed)) return trimmed;
  const lastEnd = Math.max(trimmed.lastIndexOf("."), trimmed.lastIndexOf("!"), trimmed.lastIndexOf("?"));
  return lastEnd > trimmed.length * 0.5 ? trimmed.slice(0, lastEnd + 1) : trimmed;
}
