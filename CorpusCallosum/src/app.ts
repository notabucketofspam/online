import fs from "node:fs/promises";
import path from "node:path";

import { Deduplicator } from "./dedupe.js";

import {
  extractFromHtml,
  extractFromCss,
  extractFromJsTs,
  extractFromPerl,
  extractPathTags,
  chunkProse
} from "./extraction.js";

let SITE_ROOT = "./";

const IGNORE_GLOBS = [
  "**/node_modules/**",
  "**/.git/**",
  "**/.vs/**",
  "**/assets/**",
  "**/dist/**",
  "**/distsc/**",
  "**/build/**",
  "**/obj/**",
  "**/CorpusCallosum/**",
  "**/opm-data/**",
  "**/x64/**",
  "**/rsync-include.txt",
  "**/preview.txt",
  "**/dataset.jsonl",
  "**/*.min.js",
  "**/*.min.css",
  "**/*.json",
  "**/preview.txt",
  "**/dataset.jsonl",
  "**/data/**",
  "**/keys/**",
  "**/notkeys/**",
  "**/transcripts/**",
  "**/parakeet_model/**",
  "**/.vscode/**",
  "**/opodes/**",
  "**/LICENSE.txt",
  "**/CMakeLists.txt",
  "**/zapper/src/all-in-one.ts",
  "**/bank*.txt",
  "**/junk/eprom/**",
  "**/junk/wiring/**",
  "**/*firmware/lib/**",
  "**/extern/**",
];

const TEXT_EXTS = new Set([
  ".html",
  ".htm",
  ".css",
  ".js",
  ".ts",
  ".pl",
  ".cgi",
  ".txt",
  ".md",
  // ".sh",
]);

async function main() {
  const records: { text: string }[] = [];
  await fs.mkdir("./data", { recursive: true });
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
    else
      extracted = {
        prose: raw.split(/\n{2,}/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 25 && s.includes(" ")),
        tags: []
      };

    extracted.prose = deduper.filter(extracted.prose);
    if (extracted.prose.length === 0) continue;

    const allTags = [...new Set([...extractPathTags(relPath), ...extracted.tags])].slice(0, 12);
    const header = `Page: /${relPath.replace(/\\/g, "/")}${allTags.length ? ` | Topics: ${allTags.join(", ")}` : ""}`;

    for (const chunk of chunkProse(extracted.prose)) {
      records.push({ text: `${header}\n\n${chunk}` });
    }
  }
  const siteRootBasename = path.basename(path.resolve(SITE_ROOT));
  await fs.mkdir(`./data/${siteRootBasename}`, { recursive: true });
  await fs.writeFile(
    `./data/${siteRootBasename}/dataset.jsonl`,
    records.map((r) => JSON.stringify(r)).join("\n"),
    "utf8");
  await fs.writeFile(
    `./data/${siteRootBasename}/preview.txt`,
    records.map((r) => r.text).join("\n\n---\n\n"),
    "utf8");
  console.log(`${siteRootBasename}:
  Wrote ${records.length} chunks
  dropped ${deduper.droppedExact} exact duplicate blocks
  dropped ${deduper.droppedNear} near-duplicate blocks`);
}
async function main_II() {
  for (let i = 2; i < process.argv.length; ++i) {
    let some_root = process.argv[i];
    if (typeof some_root === 'string' && some_root.length > 1) {
      SITE_ROOT = path.normalize(some_root);
      await main();
    }
  }
}
main_II();

