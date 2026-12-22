import crypto from "node:crypto";
import { genseed } from "../util_dump.ts";
import { getGarbageEndpoint } from "./garbage_island.ts";

/** Drops an incomplete final paragraph if generation hit max_tokens mid-sentence */
export function cleanGeneratedPost(raw: string): string | null {
  const raw_II = raw.replace(/^\s*,[^\n]*\n+/, "");
  const paragraphs = raw_II.trim().split(/\n{2,}/);

  // Drop incomplete trailing paragraph if it hit max_tokens mid-sentence
  if (paragraphs.length > 1 && !/[.!?)"']$/.test(paragraphs.at(-1)!)) {
    paragraphs.pop();
  }

  // Drop dangling lead-in lines like "It includes:" or "Follow these steps:"
  while (paragraphs.length > 0 && /:$/.test(paragraphs.at(-1)!)) {
    paragraphs.pop();
  }

  const cleaned = paragraphs.join("\n\n").trim();

  // Reject 1-line stubs (tweak up/down to taste)
  if (cleaned.length < 0x40) return null;
  return cleaned;
}

interface ComfyTextOptions {
  releaseAfter?: boolean;
  timeoutMs?: number;
  workflow: Record<string, any>;
  GENERATE_NODE_ID: string;
  OUTPUT_NODE_ID: string;
}

let GARBAGE_ISLAND: string | null = null;

export async function runComfyText(
  prompt: string,
  options: ComfyTextOptions
): Promise<string | null> {
  const { releaseAfter = true, timeoutMs = 120_000 } = options;
  const workflow = options.workflow;
  const GENERATE_NODE_ID = options.GENERATE_NODE_ID;
  const OUTPUT_NODE_ID = options.OUTPUT_NODE_ID;
  const COMFY_HOST = GARBAGE_ISLAND || (GARBAGE_ISLAND = await getGarbageEndpoint());

  workflow[GENERATE_NODE_ID].inputs.prompt = prompt;
  workflow[GENERATE_NODE_ID].inputs.seed = crypto.randomInt(1, 2_147_483_647);
  workflow[GENERATE_NODE_ID].inputs.release_after_generation = releaseAfter;

  const clientId = crypto.randomUUID();
  const ws = new WebSocket(`ws://${COMFY_HOST}/ws?clientId=${clientId}`);

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("ComfyUI WS open timeout")), 10_000);
    ws.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
    ws.addEventListener("error", (err) => { clearTimeout(timer); reject(err); }, { once: true });
  });

  try {
    // Queue the workflow after the WS is listening
    const res = await fetch(`http://${COMFY_HOST}/prompt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: workflow, client_id: clientId }),
    });
    if (!res.ok) {
      throw new Error(`ComfyUI /prompt failed (${res.status}): ${await res.text()}`);
    }
    const { prompt_id: promptId } = (await res.json()) as { prompt_id: string };

    // Wait for Node 8's executed output or completion signal
    const textFromWs = await new Promise<string | null>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("ComfyUI generation timed out")), timeoutMs);

      const finish = (val: string | null, err?: Error) => {
        clearTimeout(timer);
        err ? reject(err) : resolve(val);
      };

      ws.addEventListener("message", (ev) => {
        if (typeof ev.data !== "string") return; // ignore binary frames
        const msg = JSON.parse(ev.data);
        const data = msg.data ?? {};
        if (data.prompt_id !== promptId) return;

        if (msg.type === "executed" && data.node === OUTPUT_NODE_ID) {
          const text = data.output?.text?.[0];
          if (typeof text === "string") finish(text);
        } else if (msg.type === "execution_error") {
          finish(null, new Error(data.exception_message ?? "ComfyUI execution_error"));
        } else if (msg.type === "execution_interrupted") {
          finish(null, new Error("ComfyUI execution_interrupted"));
        } else if (
          msg.type === "execution_success" ||
          (msg.type === "executing" && data.node === null)
        ) {
          finish(null); // done, fall back to /history
        }
      });

      ws.addEventListener("close", () => finish(null, new Error("ComfyUI WS closed early")), { once: true });
    });

    if (textFromWs !== null) return cleanGeneratedPost(textFromWs);

    // Fallback: fetch output from /history/{prompt_id}
    const histRes = await fetch(`http://${COMFY_HOST}/history/${promptId}`);
    const hist = (await histRes.json()) as Record<string, any>;
    const fallbackText = hist[promptId]?.outputs?.[OUTPUT_NODE_ID]?.text?.[0];
    if (typeof fallbackText !== "string") {
      throw new Error(`No text output found for prompt ${promptId}`);
    }
    return cleanGeneratedPost(fallbackText);
  } finally {
    ws.close();
  }
}
