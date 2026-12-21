import fs from "node:fs";
import path from "node:path";

const NOISE_TOPICS = new Set([
  "lard", "lube", "sef", "big section", "lube list", "lube li",
  "html", "page", "index", "div", "span", "container",
]);

export interface CorpusPools {
  prefixes: string[];
  topics: string[];
}

export async function loadPoolsFromJsonl(jsonlPath: string): Promise<CorpusPools> {
  const raw = await fs.promises.readFile(jsonlPath, "utf8");
  const prefixes = new Set<string>();
  const topics = new Set<string>();

  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const entry = JSON.parse(line) as { text?: string };
      const firstLine = entry.text?.split("\n", 1)[0] ?? "";
      const match = firstLine.match(/^Page:\s*(\S+)\s*\|\s*Topics:\s*(.+)$/);
      if (!match) continue;

      const [, pagePath, rawTopics] = match;

      // Turn "/food-time/lawsuit.html" -> "/food-time"
      const dir = path.posix.dirname(pagePath!);
      if (dir && dir !== "." && dir !== "/") {
        const basedir = dir.replace(/(\/.*?)(\/.*?)*$/, "$1");
        prefixes.add(basedir);
      }

      // Only take the first 2-3 topics per entry to avoid scraped CSS class noise at the tail
      const entryTopics = rawTopics!
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length >= 3 && t.length <= 32 && !NOISE_TOPICS.has(t))
        .slice(0, 3);

      for (const t of entryTopics) topics.add(t);
    } catch {
      // skip malformed line
    }
  }

  return {
    prefixes: [...prefixes],
    topics: [...topics],
  };
}
