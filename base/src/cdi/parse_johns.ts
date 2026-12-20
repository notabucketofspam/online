import url from "node:url";

const SKIP_NOUNS = new Set(["i", "you", "everyone", "someone", "place", "man"]);
const LEADING_DET_RE = /^(?:my|the|this|your|his|her)\s+/i;

function decodeEntities(s: string): string {
  return s
    .replaceAll("&amp;", "&")
    .replaceAll("&eacute;", "é")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");
}

export async function loadTopicsFromModule(
  jsPath: string,
  exportName: string,
  /** Tuple index to read (default 0), or a custom extractor for multi-column rows. Plain string[] works automatically. */
  extract: number | ((row: any) => string) = 0
): Promise<string[]> {
  try {
    const mod = await import(url.pathToFileURL(jsPath).href);
    const list = mod[exportName];
    if (!Array.isArray(list)) return [];

    const topics = new Set<string>();
    for (const row of list) {
      let raw = "";
      if (typeof extract === "function") {
        raw = extract(row);
      } else if (typeof row === "string") {
        raw = row;
      } else if (Array.isArray(row) && typeof row[extract] === "string") {
        raw = row[extract];
      }

      const cleaned = decodeEntities(raw.trim()).replace(LEADING_DET_RE, "").trim();
      if (!cleaned || SKIP_NOUNS.has(cleaned.toLowerCase())) continue;
      topics.add(cleaned.toLowerCase());
    }
    return [...topics];
  } catch (err) {
    console.warn(`[prompt-forge] couldn't load ${jsPath}:`, (err as Error).message);
    return [];
  }
}
