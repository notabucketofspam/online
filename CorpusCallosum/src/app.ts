import fs from "node:fs/promises";
import path from "node:path";

import {
  Deduplicator,
} from "./dedupe.js";

import {
  extractFromHtml,
  extractFromCss,
  extractFromJsTs,
  extractFromPerl,
  extractPathTags,
  extractFromMarkdown,
} from "./extraction.js";

import {
  chunkProse,
  shuffler,
} from "./helpers.js";

import {
  TEXT_EXTS,
  IGNORE_GLOBS,
  DATA_DIR,
  PRINT_OUTPUT,
} from "./LISTS.js";

async function main(SITE_ROOT: string) {
  const records: { text: string }[] = [];
  await fs.mkdir(DATA_DIR, { recursive: true });
  const deduper = new Deduplicator(0.8, 12);
  for await (const entry of fs.glob("**/*", {
    cwd: SITE_ROOT,
    exclude: IGNORE_GLOBS,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const relPath = path.relative(SITE_ROOT, path.join(entry.parentPath, entry.name));
    const ext = path.extname(entry.name).toLowerCase();
    if (!TEXT_EXTS.has(ext)) continue;

    const raw = await fs.readFile(path.join(entry.parentPath, entry.name), "utf8");
    let extracted = { prose: [] as string[], tags: [] as string[] };

    if (ext === ".html" || ext === ".htm")
      extracted = extractFromHtml(raw);
    else if (ext === ".css")
      extracted = extractFromCss(raw);
    else if (ext === ".js" || ext === ".ts")
      extracted = extractFromJsTs(raw, entry.name);
    else if (ext === ".pl" || ext === ".cgi")
      extracted = extractFromPerl(raw);
    else if (ext === ".md")
      extracted = extractFromMarkdown(raw);
    else
      extracted = {
        prose: raw.split(/\r?\n\r?\n+/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 25 && s.includes(" ")),
        tags: []
      };

    extracted.prose = deduper.filter(extracted.prose);
    if (extracted.prose.length === 0) continue;

    const abridgedPath = relPath
      .replace(/\\/g, "/")
      .replace(/^html\//g, '')
      .replace(/^page\//g, '');

    const allTags = [...new Set([...extractPathTags(relPath), ...extracted.tags])].slice(0, 4);
    const header = `Page: /${abridgedPath}${allTags.length ? ` | Topics: ${allTags.join(", ")}` : ""}`;

    for (const chunk of chunkProse(extracted.prose)) {
      records.push({ text: `${header}\n\n${chunk}` });
    }
  }
  const siteRootBasename = path.basename(path.resolve(SITE_ROOT));
  await fs.mkdir(`${DATA_DIR}/${siteRootBasename}`, { recursive: true });
  await fs.writeFile(
    `${DATA_DIR}/${siteRootBasename}/dataset.jsonl`,
    records.map((r) => JSON.stringify(r)).join("\n"),
    "utf8");
  await fs.writeFile(
    `${DATA_DIR}/${siteRootBasename}/preview.txt`,
    records.map((r) => r.text).join("\n\n---\n\n"),
    "utf8");
  if (PRINT_OUTPUT)
    console.log(`${siteRootBasename}:
  Wrote ${records.length} chunks
  dropped ${deduper.droppedExact} exact duplicate blocks
  dropped ${deduper.droppedNear} near-duplicate blocks`);
}

async function main_II() {
  await fs.rm(`${DATA_DIR}`, { recursive: true, force: true });
  for (let i = 2; i < process.argv.length; ++i) {
    let some_root = process.argv[i];
    if (typeof some_root === 'string' && some_root.length > 1) {
      const SITE_ROOT = path.normalize(some_root);
      await main(SITE_ROOT);
    }
  }
  await shuffler();
}

main_II();
