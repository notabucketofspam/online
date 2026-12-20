import fs from "node:fs/promises";

import {
  Deduplicator,
} from "./dedupe.js";
import {
  JSDOC_TAG_RE,
  DATA_DIR,
  PRINT_OUTPUT,
} from "./LISTS.js";

/** Filters out import paths, URLs, CSS selectors, and code-like strings */
export function looksLikeProse(s: string): boolean {
  const clean = s.replace(/\s+/g, " ").trim();
  if (clean.length < 20) return false;

  const words = clean.split(" ");
  if (words.length < 4) return false; // needs at least 4 words

  // Reject URLs, file paths, template expressions, or obvious code syntax
  if (/^(https?:\/\/|\.{0,2}\/|SELECT |INSERT |UPDATE |DELETE )/i.test(clean)) return false;
  if (/[{}<>]|=>|\$\{/.test(clean)) return false;

  // Must be mostly letters and spaces (filters out regexes, hashes, selectors)
  const letters = (clean.match(/[a-zA-Z]/g) ?? []).length;
  return letters / clean.length >= 0.65;
}

/** Groups short snippets into ~150-350 word training chunks */
export function chunkProse(blocks: string[], maxWords = 280): string[] {
  const chunks: string[] = [];
  let current: string[] = [];
  let wordCount = 0;

  for (const block of blocks) {
    const words = block.split(/\s+/).length;
    if (wordCount + words > maxWords && current.length > 0) {
      chunks.push(current.join("\n\n"));
      current = [];
      wordCount = 0;
    }
    current.push(block);
    wordCount += words;
  }
  if (current.length > 0) chunks.push(current.join("\n\n"));
  return chunks;
}

export function cleanComment(raw: string): string | null {
  // Strip decorative ===, ---, ~~~ borders so funny section headers survive
  const clean = raw
    .replace(JSDOC_TAG_RE, "")   // strip JSDoc tags and everything after them
    .replace(/[=~-]{3,}/g, " ")  // strip decorative === / --- borders
    .replace(/\s+/g, " ")
    .trim();

  if (clean.length < 15) return null;

  // Drop standalone URLs and commented-out JS/TS/CSS/HTML
  if (/^https?:\/\/\S+$/.test(clean)) return null;
  if (/^(?:const|let|var|function|return|import|export|if|else|for|while|console\.\w+|await)\b/.test(clean)) return null;
  if (/^<[a-z!/]/i.test(clean)) return null;
  if (/[;{}]\s*$/.test(clean)) return null;
  if (/\w+\.\w+\s*\(/.test(clean)) return null;
  if (/^[a-z-]+\s*:\s*[^ ]+;?$/i.test(clean)) return null;

  const words = clean.split(" ");
  if (words.length < 3) return null;
  const letters = (clean.match(/[a-zA-Z]/g) ?? []).length;
  if (letters / clean.length < 0.6) return null;

  return clean;
}

/** Splits camelCase, kebab-case, and snake_case into readable words */
export function humanizeIdentifier(raw: string): string {
  return raw
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_/.]+/g, " ")
    .toLowerCase()
    .trim();
}

export async function shuffler() {
  const deduper = new Deduplicator(0.8, 12);
  const dedupedLines: string[] = [];

  for await (const file of fs.glob("**/dataset.jsonl", { cwd: DATA_DIR })) {
    const raw = await fs.readFile(`${DATA_DIR}/${file}`, "utf8");

    for (const line of raw.split("\n")) {
      if (!line.trim()) continue;

      const { text } = JSON.parse(line) as { text: string };
      const [header, ...paragraphs] = text.split(/\r?\n\r?\n/);

      const kept = deduper.filter(paragraphs);
      if (kept.length === 0) continue;

      dedupedLines.push(JSON.stringify({ text: `${header}\n\n${kept.join("\n\n")}` }));
    }
  }

  // Fisher-Yates shuffle
  for (let i = dedupedLines.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [dedupedLines[i], dedupedLines[j]] = [dedupedLines[j]!, dedupedLines[i]!];
  }

  await fs.writeFile(`${DATA_DIR}/combined.jsonl`, dedupedLines.join("\n"), "utf8");
  if (PRINT_OUTPUT)
  console.log(
    `Wrote ${dedupedLines.length} chunks (dropped ${deduper.droppedExact} exact, ${deduper.droppedNear} near-duplicate blocks)`
  );
}
